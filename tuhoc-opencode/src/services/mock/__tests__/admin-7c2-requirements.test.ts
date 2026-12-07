/**
 * KIỂM THỬ MỐC 7c.2 – Bằng chứng cho 10 yêu cầu
 *
 * REQ-1: Công thức tiết kiệm tính từ AiUsageLog (không hằng số gõ cứng)
 * REQ-2: 100 log → khớp số tính tay; thay đổi cơ cấu → % tiết kiệm thay đổi
 * REQ-3: costByCohort chỉ có DH\d{2}-CNTT, không có K2x/K6x
 * REQ-5: adminService.saveAiConfig → ai-router phản ứng thật
 * REQ-6: searchStudents tự suy phạm vi lớp từ db.currentUserId
 * REQ-8: Tất cả phương thức adminService không rò nội dung prompt/hội thoại
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminService } from '@/services/admin.service';
import { db } from '@/services/mock/db';
import { estimateSavings, AI_SAVINGS_PRICING } from '@/lib/ai-savings';
import { buildAiCostAnalytics } from '@/lib/ai-cost-analytics';
import { mockAiService, __resetHydrationForTests } from '@/services/mock/ai.mock';
import { mockCodeService } from '@/services/mock/code.mock';
import { AI_MOCK_PRICING } from '@/lib/constants';
import type { AiUsageLog, SendAiMessagePayload } from '@/types';

/* =========================================================
   Tiện ích tạo log test
   ========================================================= */

const PRICE_STRONG = AI_MOCK_PRICING['strong-v3'];   // 0.009
const PRICE_SMALL  = AI_MOCK_PRICING['small-rag-v2']; // 0.0012

function makeLog(
  idx: number,
  origin: AiUsageLog['origin'],
  costUsd: number,
  tokens = 1_000,
  userId = 'usr_student_01',
): AiUsageLog {
  return {
    id: `log_${idx}`,
    userId,
    userName: 'Test User',
    role: 'student',
    origin,
    model: origin === 'strong-model' ? 'strong-v3' : origin === 'document-small-model' ? 'small-rag-v2' : 'n/a',
    promptTokens: Math.floor(tokens * 0.6),
    completionTokens: Math.floor(tokens * 0.4),
    totalTokens: tokens,
    costUsd,
    latencyMs: 400,
    cacheHit: costUsd === 0 && origin !== 'refused',
    createdAt: new Date().toISOString(),
    feature: 'chat',
  };
}

/* =========================================================
   REQ-2: Chứng minh bằng test – 100 log cơ cấu A vs B
   ========================================================= */

describe('REQ-2: estimateSavings – 100 log, số tính tay độc lập', () => {
  /**
   * Cơ cấu A: 46 cache/FAQ + 35 model nhỏ + 19 model mạnh, mỗi lượt 1.000 token
   *
   * Tính tay độc lập:
   *   - 46 cache: hypothetical = 46 × 0.009 = 0.4140; actual = 0
   *   - 35 nhỏ:  hypothetical = 35 × 0.009 = 0.3150; actual = 35 × 0.0012 = 0.0420
   *   - 19 mạnh: hypothetical = 19 × 0.009 = 0.1710; actual = 19 × 0.009 = 0.1710
   *
   * Tổng:
   *   hypotheticalCostUsd = 0.4140 + 0.3150 + 0.1710 = 0.9000
   *   actualCostUsd       = 0.0000 + 0.0420 + 0.1710 = 0.2130
   *   savingsUsd          = 0.9000 − 0.2130          = 0.6870
   *   savingsPercent      = 0.6870 / 0.9000           = 0.7633... (76.33%)
   */
  const EXPECTED_HYPOTHETICAL_A = 0.9;     // $0.9000
  const EXPECTED_ACTUAL_A       = 0.213;   // $0.2130
  const EXPECTED_SAVINGS_A      = 0.687;   // $0.6870
  const EXPECTED_PCT_A          = 0.6870 / 0.9000; // 76.333...%

  function makeLogs_A(): AiUsageLog[] {
    const logs: AiUsageLog[] = [];
    for (let i = 0; i < 46; i++) logs.push(makeLog(i, 'cache', 0));
    for (let i = 46; i < 81; i++) logs.push(makeLog(i, 'document-small-model', PRICE_SMALL));
    for (let i = 81; i < 100; i++) logs.push(makeLog(i, 'strong-model', PRICE_STRONG));
    return logs;
  }

  const resultA = estimateSavings(makeLogs_A());

  it('CƠ CẤU A: tổng chi phí giả định = $0.9000', () => {
    expect(resultA.hypotheticalCostUsd).toBeCloseTo(EXPECTED_HYPOTHETICAL_A, 4);
  });

  it('CƠ CẤU A: chi phí thực tế = $0.2130', () => {
    expect(resultA.actualCostUsd).toBeCloseTo(EXPECTED_ACTUAL_A, 4);
  });

  it('CƠ CẤU A: tiết kiệm = $0.6870', () => {
    expect(resultA.savingsUsd).toBeCloseTo(EXPECTED_SAVINGS_A, 4);
  });

  it('CƠ CẤU A: % tiết kiệm ≈ 76.33%', () => {
    expect(resultA.savingsPercent).toBeCloseTo(EXPECTED_PCT_A, 4);
  });

  it('CƠ CẤU A: đếm kênh = 46 free, 35 nhỏ, 19 mạnh', () => {
    expect(resultA.requestCount).toBe(100);
    expect(resultA.freeRequestCount).toBe(46);
    expect(resultA.smallModelRequestCount).toBe(35);
    expect(resultA.strongModelRequestCount).toBe(19);
  });

  /**
   * Cơ cấu B: 10 cache + 80 model nhỏ + 10 model mạnh, mỗi lượt 1.000 token
   *
   * Tính tay độc lập:
   *   - 10 cache: hypothetical = 10 × 0.009 = 0.0900; actual = 0
   *   - 80 nhỏ:  hypothetical = 80 × 0.009 = 0.7200; actual = 80 × 0.0012 = 0.0960
   *   - 10 mạnh: hypothetical = 10 × 0.009 = 0.0900; actual = 10 × 0.009 = 0.0900
   *
   * Tổng:
   *   hypotheticalCostUsd = 0.0900 + 0.7200 + 0.0900 = 0.9000
   *   actualCostUsd       = 0.0000 + 0.0960 + 0.0900 = 0.1860
   *   savingsUsd          = 0.9000 − 0.1860          = 0.7140
   *   savingsPercent      = 0.7140 / 0.9000           = 0.7933... (79.33%)
   */
  const EXPECTED_HYPOTHETICAL_B = 0.9;
  const EXPECTED_ACTUAL_B       = 0.186;
  const EXPECTED_SAVINGS_B      = 0.714;
  const EXPECTED_PCT_B          = 0.7140 / 0.9000; // 79.333...%

  function makeLogs_B(): AiUsageLog[] {
    const logs: AiUsageLog[] = [];
    for (let i = 0; i < 10; i++) logs.push(makeLog(i, 'cache', 0));
    for (let i = 10; i < 90; i++) logs.push(makeLog(i, 'document-small-model', PRICE_SMALL));
    for (let i = 90; i < 100; i++) logs.push(makeLog(i, 'strong-model', PRICE_STRONG));
    return logs;
  }

  const resultB = estimateSavings(makeLogs_B());

  it('CƠ CẤU B: chi phí giả định = $0.9000 (cùng tổng token nên bằng A)', () => {
    expect(resultB.hypotheticalCostUsd).toBeCloseTo(EXPECTED_HYPOTHETICAL_B, 4);
  });

  it('CƠ CẤU B: chi phí thực tế = $0.1860 (khác A: 80 nhỏ thay vì 35)', () => {
    expect(resultB.actualCostUsd).toBeCloseTo(EXPECTED_ACTUAL_B, 4);
  });

  it('CƠ CẤU B: tiết kiệm = $0.7140', () => {
    expect(resultB.savingsUsd).toBeCloseTo(EXPECTED_SAVINGS_B, 4);
  });

  it('CƠ CẤU B: % tiết kiệm ≈ 79.33%', () => {
    expect(resultB.savingsPercent).toBeCloseTo(EXPECTED_PCT_B, 4);
  });

  it('QUAN TRỌNG: % tiết kiệm cơ cấu B ≠ cơ cấu A (chứng minh không phải hằng số!)', () => {
    // Nếu là hằng số cứng, hai cơ cấu khác nhau sẽ cho cùng %
    expect(Math.abs(resultB.savingsPercent - resultA.savingsPercent)).toBeGreaterThan(0.01);
  });

  it('QUAN TRỌNG: giá trong constants khớp với AI_SAVINGS_PRICING (single source)', () => {
    expect(AI_SAVINGS_PRICING.strong).toBe(PRICE_STRONG);
    expect(AI_SAVINGS_PRICING.small).toBe(PRICE_SMALL);
  });

  it('dashboard /admin/ai dùng cùng công thức: 100 log → đúng $0.90 / $0.213 / 76.33%', () => {
    const analytics = buildAiCostAnalytics(makeLogs_A(), {
      budgetLimitUsd: 150,
      users: [
        {
          id: 'usr_student_01',
          code: '2300273',
          fullName: 'Trần Văn Long',
          email: 'sinhvien@alh.edu.vn',
          role: 'student',
          status: 'active',
          className: 'DH12-CNTT',
          createdAt: '2024-09-05T08:00:00Z',
        },
      ],
    });

    expect(analytics.costBaselineUsd).toBeCloseTo(EXPECTED_HYPOTHETICAL_A, 4);
    expect(analytics.costOptimizedUsd).toBeCloseTo(EXPECTED_ACTUAL_A, 4);
    expect(analytics.amountSavedUsd).toBeCloseTo(EXPECTED_SAVINGS_A, 4);
    expect(analytics.percentageSaved).toBeCloseTo(76.33, 2);
    expect(analytics.tokensSaved).toBe(46_000);
    expect(analytics.costByClass[0]?.className).toBe('DH12-CNTT');
    expect(analytics.costByCourse[0]?.baselineCostUsd).toBeCloseTo(0.9, 2);
    expect(analytics.formula.assumptions.some((line) => line.includes('strong-v3'))).toBe(true);
  });
});

/* =========================================================
   REQ-3: costByCohort chỉ có nhãn DH\d{2}-CNTT
   ========================================================= */

describe('REQ-3: costByCohort – chỉ nhãn DH{2 chữ số}-CNTT', () => {
  const COHORT_RE = /^DH\d{2}-CNTT$/;

  it('getAiCostAnalytics().costByCohort tất cả cohort khớp DH\\d{2}-CNTT', async () => {
    const analytics = await adminService.getAiCostAnalytics();
    expect(analytics.costByCohort.length).toBeGreaterThan(0);
    for (const c of analytics.costByCohort) {
      expect(c.cohort).toMatch(COHORT_RE);
      expect(c.cohort).not.toMatch(/K2\d/);
      expect(c.cohort).not.toMatch(/K6\d/);
    }
  });

  it('costByClass tất cả className khớp DH\\d{2}-CNTT', async () => {
    const analytics = await adminService.getAiCostAnalytics();
    for (const c of analytics.costByClass) {
      expect(c.className).toMatch(COHORT_RE);
    }
  });

  it('suy lớp từ mã sinh viên: 23→DH12, 24→DH13, 25→DH14, 26→DH15', async () => {
    const original = db.currentUserId;
    db.currentUserId = 'usr_admin_01';
    const cases: Array<[string, string]> = [
      ['2300273', 'DH12-CNTT'],
      ['2400052', 'DH13-CNTT'],
      ['2500246', 'DH14-CNTT'],
      ['2600310', 'DH15-CNTT'],
    ];
    for (const [code, className] of cases) {
      const [student] = await adminService.searchStudents(code);
      expect(student?.className, `mã ${code}`).toBe(className);
    }
    db.currentUserId = original;
  });
});

/* =========================================================
   REQ-5: AI Config save flow → ai-router phản ứng thật
   ========================================================= */

describe('REQ-5: saveAiConfig → hành vi ai-router thật', () => {
  let savedConfig: Awaited<ReturnType<typeof adminService.getAiConfig>>;

  beforeEach(async () => {
    // Lưu config ban đầu để restore sau test
    savedConfig = await adminService.getAiConfig();
  });

  it('(b) tắt codeExplain → db.aiConfig phản ảnh ngay', async () => {
    await adminService.saveAiConfig({
      ...savedConfig,
      features: { ...savedConfig.features, codeExplain: false },
    });
    expect(db.aiConfig.features.codeExplain).toBe(false);
    // Restore
    await adminService.saveAiConfig(savedConfig);
    expect(db.aiConfig.features.codeExplain).toBe(true);
  });

  it('(c) hạ quota sinh viên → db.aiConfig.defaultQuotaByRole cập nhật', async () => {
    const newQuota = 15;
    await adminService.saveAiConfig({
      ...savedConfig,
      defaultQuotaByRole: { ...savedConfig.defaultQuotaByRole, student: newQuota },
    });
    expect(db.aiConfig.defaultQuotaByRole.student).toBe(newQuota);
    // Restore
    await adminService.saveAiConfig(savedConfig);
  });

  it('(a) hạ ngưỡng cache → db.aiConfig.cacheSimilarityThreshold cập nhật', async () => {
    await adminService.saveAiConfig({
      ...savedConfig,
      cacheSimilarityThreshold: 0.70,
    });
    expect(db.aiConfig.cacheSimilarityThreshold).toBe(0.70);
    // Restore
    await adminService.saveAiConfig(savedConfig);
  });

  it('saveAiConfig luôn ghi AuditLog với action=ai_config.update', async () => {
    const before = db.auditLogs.length;
    await adminService.saveAiConfig({ ...savedConfig });
    expect(db.auditLogs.length).toBe(before + 1);
    const log = db.auditLogs[db.auditLogs.length - 1];
    expect(log.action).toBe('ai_config.update');
    // Restore
    await adminService.saveAiConfig(savedConfig);
  });
});

/* =========================================================
   REQ-5b: adminService.saveAiConfig → router/quota/code thật
   ========================================================= */

const NEAR_CACHE_QUESTION = 'Hàm cửa sổ trong SQL có điểm gì giống và khác biệt so với gom nhóm GROUP BY?';

function aiPayload(content: string): SendAiMessagePayload {
  return {
    content,
    mode: 'rag',
    scope: { scope: 'all', semanticEnabled: true },
    allowGeneralKnowledge: true,
  };
}

describe('REQ-5b: lưu cấu hình qua adminService tác động THẬT tới ai-router', () => {
  let originalConfig: Awaited<ReturnType<typeof adminService.getAiConfig>>;

  beforeEach(async () => {
    window.localStorage.clear();
    __resetHydrationForTests();
    db.currentUserId = 'usr_admin_01';
    originalConfig = await adminService.getAiConfig();
  });

  afterEach(async () => {
    await adminService.saveAiConfig(originalConfig);
    db.currentUserId = 'usr_student_01';
  });

  it('(a) hạ ngưỡng cache 0,3 → câu gần giống trả "Từ cache", billed=false', async () => {
    await adminService.saveAiConfig({ ...originalConfig, cacheSimilarityThreshold: 0.3 });
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();

    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(aiPayload(NEAR_CACHE_QUESTION));

    expect(message.origin).toBe('cache');
    expect(message.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(before);
  });

  it('(b) tắt codeExplain → service giải thích lỗi từ chối với trạng thái "tạm tắt"', async () => {
    await adminService.saveAiConfig({
      ...originalConfig,
      features: { ...originalConfig.features, codeExplain: false },
    });

    await expect(
      mockCodeService.explainError({
        problemId: 'cp_c_01',
        language: 'c',
        code: 'int tinhTong(int a[], int n) { return 0; }',
        errorOutput: 'wrong answer',
        confirmCost: true,
      }),
    ).rejects.toThrow(/tạm tắt/i);
  });

  it('(c) hạ quota sinh viên xuống 7 → getQuotaState đổi ngay', async () => {
    await adminService.saveAiConfig({
      ...originalConfig,
      defaultQuotaByRole: { ...originalConfig.defaultQuotaByRole, student: 7 },
    });
    db.currentUserId = 'usr_student_01';

    const quota = await mockAiService.getQuotaState();
    expect(quota.dailyLimit).toBe(7);
  });
});

/* =========================================================
   REQ-6: searchStudents – giảng viên tự suy phạm vi từ db.currentUserId
   ========================================================= */

describe('REQ-6: Ctrl+K – giảng viên không tìm được học sinh ngoài lớp mình', () => {
  const ORIGINAL_USER_ID = db.currentUserId;

  beforeEach(() => {
    // Reset sau mỗi test
    db.currentUserId = ORIGINAL_USER_ID;
  });

  it('khi db.currentUserId = usr_teacher_01 (DH12,DH13), tìm "2500246" (DH14) → []', async () => {
    db.currentUserId = 'usr_teacher_01'; // assignedClasses: ['DH12-CNTT', 'DH13-CNTT']
    // KHÔNG truyền currentTeacherId (param undefined)
    const result = await adminService.searchStudents('2500246');
    expect(result).toHaveLength(0);
  });

  it('khi db.currentUserId = admin, tìm "2400052" → tìm thấy (admin không bị giới hạn)', async () => {
    db.currentUserId = 'usr_admin_01';
    const result = await adminService.searchStudents('2400052');
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].code).toBe('2400052');
  });

  it('khi db.currentUserId = usr_teacher_01, tìm "DH14" (lớp khác) → []', async () => {
    db.currentUserId = 'usr_teacher_01';
    const result = await adminService.searchStudents('DH14');
    expect(result).toHaveLength(0);
  });

  it('khi db.currentUserId = usr_teacher_01, tìm "DH12" → chỉ thấy học sinh DH12/DH13', async () => {
    db.currentUserId = 'usr_teacher_01';
    const result = await adminService.searchStudents('DH12');
    for (const s of result) {
      expect(['DH12-CNTT', 'DH13-CNTT']).toContain(s.className);
    }
  });

  it('giảng viên đổi tài khoản đăng nhập → phạm vi đổi theo db.currentUserId, không có tham số teacherId', async () => {
    // teacher_01 (DH12, DH13) không thấy DH14
    db.currentUserId = 'usr_teacher_01';
    expect(await adminService.searchStudents('2500246')).toHaveLength(0);

    // teacher_02 (DH12, DH14) thấy đúng sinh viên DH14
    db.currentUserId = 'usr_teacher_02';
    const result = await adminService.searchStudents('2500246');
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].className).toBe('DH14-CNTT');

    // Hàm chỉ nhận đúng 1 tham số: không còn cửa hậu currentTeacherId
    expect(adminService.searchStudents.length).toBe(1);
  });
});

/* =========================================================
   REQ-8: Tất cả phương thức adminService không rò nội dung hội thoại/prompt
   ========================================================= */

describe('REQ-8: adminService – không rò nội dung hội thoại/prompt (quét đệ quy)', () => {
  /**
   * Các khóa bị cấm – dấu hiệu rò rỉ nội dung AI
   * Chú ý: 'message' cũng là trường của AuditLog (description message) nhưng
   *        chúng tôi kiểm tra giá trị STRING chứa nội dung AI thật, không phải
   *        sự tồn tại của khóa.
   */
  const FORBIDDEN_KEYS = new Set(['prompts', 'chatHistory', 'conversationContent', 'messages', 'promptHistory', 'conversation']);
  const FORBIDDEN_CONTENT_PATTERNS = [
    /\bprompt\s*:/i,
    /\bchatlog\s*:/i,
    /\bsystem_prompt\b/i,
  ];

  function assertNoLeak(data: unknown, path = 'root'): void {
    if (data === null || data === undefined) return;
    if (typeof data === 'string') {
      for (const pat of FORBIDDEN_CONTENT_PATTERNS) {
        expect(
          pat.test(data),
          `Path ${path}: chuỗi chứa nội dung bị cấm: "${data.slice(0, 80)}"`,
        ).toBe(false);
      }
      return;
    }
    if (Array.isArray(data)) {
      data.forEach((item, i) => assertNoLeak(item, `${path}[${i}]`));
      return;
    }
    if (typeof data === 'object') {
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (FORBIDDEN_KEYS.has(key)) {
          // Khóa bị cấm phải undefined (không tồn tại trong kết quả)
          expect(value, `Path ${path}.${key} phải undefined`).toBeUndefined();
        }
        assertNoLeak(value, `${path}.${key}`);
      }
    }
  }

  it('listUsers không chứa conversation/prompt', async () => {
    const users = await adminService.listUsers();
    assertNoLeak(users);
  });

  it('listCourses không chứa conversation/prompt', async () => {
    const courses = await adminService.listCourses();
    assertNoLeak(courses);
  });

  it('getAiCostAnalytics không chứa conversation/prompt', async () => {
    const analytics = await adminService.getAiCostAnalytics();
    assertNoLeak(analytics);
  });

  it('getAiConfig không chứa conversation/prompt', async () => {
    const config = await adminService.getAiConfig();
    assertNoLeak(config);
  });

  it('listJobs không chứa conversation/prompt', async () => {
    const jobs = await adminService.listJobs();
    assertNoLeak(jobs);
  });

  it('listAuditLogs không chứa conversation/prompt', async () => {
    const logs = await adminService.listAuditLogs();
    assertNoLeak(logs);
  });

  it('searchStudents không chứa conversation/prompt', async () => {
    const students = await adminService.searchStudents('CNTT');
    assertNoLeak(students);
  });

  it('listRagEvaluationRuns không chứa conversation/prompt', async () => {
    const runs = await adminService.listRagEvaluationRuns();
    assertNoLeak(runs);
  });

  it('getSusAnalytics không chứa conversation/prompt', async () => {
    const sus = await adminService.getSusAnalytics();
    assertNoLeak(sus);
  });
});
