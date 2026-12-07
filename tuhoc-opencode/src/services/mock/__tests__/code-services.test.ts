import { beforeEach, describe, expect, it } from 'vitest';
import { CODE_JUDGE } from '@/lib/constants';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests, currentAiQuotaRemaining } from '../ai.mock';
import { __resetLearningHydrationForTests } from '../learning-store';
import { mockCodeService, normalizeErrorForCache } from '../code.mock';
import { hintGateReason } from '@/lib/hints';

/**
 * Kiểm thử **tầng mock của mốc 5 – luyện code** (mục 1-4, 6).
 *
 * Trọng tâm là hành vi tích hợp với dữ liệu/quota thật:
 * - đúng/sai do test case quyết định (không AI);
 * - test ẩn và lời giải KHÔNG rò rỉ ra giao diện trước khi đủ điều kiện;
 * - gợi ý mở theo tầng + giới hạn chống nộp liên tục (cooldown);
 * - "AI giải thích lỗi" trừ lượt THẬT và dùng lại kho chung miễn phí.
 */

const STUDENT = 'usr_student_01';

/** Mã C hợp lệ cho bài cp_c_01 (chấm mô phỏng theo cấu trúc) */
const C_ACCEPTED = [
  'int tinhTong(int a[], int n) {',
  '    int tong = 0;',
  '    for (int i = 0; i < n; i++) tong += a[i];',
  '    return tong;',
  '}',
].join('\n');

beforeEach(() => {
  window.localStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
  db.currentUserId = STUDENT;
});

/** Đẩy mốc cooldown về quá khứ để nộp lần tiếp theo luôn được */
function rewindCooldown(problemId: string): void {
  const state = db.codeProblemStates[problemId];
  if (!state?.lastSubmittedAt) return;
  state.lastSubmittedAt = new Date(Date.now() - (CODE_JUDGE.submitCooldownSeconds + 5) * 1_000).toISOString();
}

/* ================================ DANH SÁCH ================================ */

describe('code.mock · danh sách bài', () => {
  it('có đủ bộ đề luyện code cho sinh viên CNTT', async () => {
    const problems = await mockCodeService.listProblems();
    expect(problems.length).toBeGreaterThanOrEqual(30);
  });

  it('lọc theo ngôn ngữ chỉ trả về bài có ngôn ngữ đó', async () => {
    const sqlProblems = await mockCodeService.listProblems({ language: 'sql' });
    expect(sqlProblems.length).toBeGreaterThan(0);
    expect(sqlProblems.every((problem) => problem.languages.includes('sql'))).toBe(true);
  });

  it('lọc theo độ khó và sắp xếp theo tỉ lệ đạt', async () => {
    const easy = await mockCodeService.listProblems({ difficulty: 'easy' });
    expect(easy.every((problem) => problem.difficulty === 'easy')).toBe(true);

    const byAcceptance = await mockCodeService.listProblems({ sortBy: 'acceptance' });
    for (let index = 1; index < byAcceptance.length; index += 1) {
      expect(byAcceptance[index - 1]!.acceptanceRate).toBeGreaterThanOrEqual(byAcceptance[index]!.acceptanceRate);
    }
  });

  it('tìm kiếm không phân biệt dấu tiếng Việt', async () => {
    const results = await mockCodeService.listProblems({ search: 'tong' });
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((problem) => /tổng/i.test(problem.title))).toBe(true);
  });

  it('lọc theo chương và khái niệm', async () => {
    const first = (await mockCodeService.listProblems())[0]!;
    const byChapter = await mockCodeService.listProblems({ chapterId: first.chapterId });
    expect(byChapter.length).toBeGreaterThan(0);
    expect(byChapter.every((problem) => problem.chapterId === first.chapterId)).toBe(true);

    const byConcept = await mockCodeService.listProblems({ conceptId: first.conceptId });
    expect(byConcept.every((problem) => problem.conceptId === first.conceptId)).toBe(true);
  });
});

describe('code.mock · đề bài không rò rỉ đáp án', () => {
  it('chỉ trả test công khai, KHÔNG trả lời giải tham khảo', async () => {
    const detail = await mockCodeService.getProblem('cp_c_01');
    expect(detail.testCases.length).toBeGreaterThan(0);
    expect(detail.testCases.every((testCase) => !testCase.isHidden)).toBe(true);
    expect(detail.solutionCode).toEqual([]);
    /* Gợi ý tầng 3 chính là lời giải nên cũng không được trả kèm */
    expect(detail.hints.map((hint) => hint.level)).toEqual([1, 2]);
  });

  it('chưa đủ điều kiện thì không xem được lời giải', async () => {
    const solution = await mockCodeService.getSolution('cp_c_01', 'c');
    expect(solution.allowed).toBe(false);
    expect(solution.reason).not.toBe('ok');
    expect(solution.code).toBeUndefined();
  });
});

/* ================================ CHẠY & NỘP ================================ */

describe('code.mock · chạy thử và nộp bài', () => {
  it('chạy thử không tính điểm và không ghi lịch sử nộp', async () => {
    const result = await mockCodeService.runCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    expect(result.score).toBe(0);
    expect(result.maxScore).toBe(0);
    expect(await mockCodeService.listSubmissions('cp_c_01')).toHaveLength(0);
  });

  it('nộp đúng ⇒ accepted, cập nhật trạng thái và lịch sử', async () => {
    const submission = await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    expect(submission.result.status).toBe('accepted');
    expect(submission.submission.attemptNumber).toBe(1);
    expect(submission.problem.userStatus).toBe('solved');
    expect(submission.problem.userAttemptCount).toBe(1);
    expect(submission.problem.solutionCode).toEqual([]);

    const history = await mockCodeService.listSubmissions('cp_c_01');
    expect(history).toHaveLength(1);
  });

  it('nộp sai cấu trúc ⇒ wrong_answer và trạng thái "đã thử"', async () => {
    const submission = await mockCodeService.submitCode({
      problemId: 'cp_c_01',
      language: 'c',
      code: 'int khacHam(void) {\n    return 1;\n}',
    });
    expect(submission.result.status).toBe('wrong_answer');
    expect(submission.problem.userStatus).toBe('attempted');
  });

  it('chặn nộp liên tục trong thời gian cooldown', async () => {
    await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    await expect(
      mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED }),
    ).rejects.toThrow(/chờ/i);

    rewindCooldown('cp_c_01');
    const second = await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    expect(second.submission.attemptNumber).toBe(2);
  });

  it('từ chối mã vượt giới hạn kích thước', async () => {
    await expect(
      mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: 'x'.repeat(CODE_JUDGE.maxCodeChars + 1) }),
    ).rejects.toThrow(/quá dài/i);
  });

  it('test ẩn trong kết quả nộp bị che dữ liệu', async () => {
    const submission = await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    const hidden = submission.result.results.filter((item) => item.isHidden);
    expect(hidden.length).toBeGreaterThan(0);
    hidden.forEach((item) => {
      expect(item.input).toBeNull();
      expect(item.expectedOutput).toBeNull();
      expect(item.actualOutput).toBeNull();
    });
  });

  it('đạt bài code tự hoàn thành mục lộ trình cùng khái niệm (mốc 6)', async () => {
    const before = await mockCodeService.summary();
    await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    const after = await mockCodeService.summary();
    expect(after.solved).toBe(before.solved + 1);
    expect(after.solvedToday).toBeGreaterThanOrEqual(1);
    expect(after.submissionCount).toBe(before.submissionCount + 1);
  });
});

/* ============================ GỢI Ý THEO TẦNG ============================ */

describe('code.mock · gợi ý theo tầng', () => {
  it('mở gợi ý phải theo thứ tự 1 → 2 → 3', async () => {
    const wrongOrder = await mockCodeService.unlockHint('cp_c_02', 2);
    expect(wrongOrder.allowed).toBe(false);
    expect(wrongOrder.reason).toBe('out-of-order');

    const first = await mockCodeService.unlockHint('cp_c_02', 1);
    expect(first.allowed).toBe(true);
    expect(first.hint?.level).toBe(1);
    expect(first.problem.hintsUsed).toEqual([1]);
    expect(first.problem.nextHintLevel).toBe(2);
  });

  it('lời giải cần đã mở Gợi ý 2 và đủ số lần nộp', async () => {
    await mockCodeService.unlockHint('cp_c_01', 1);
    const tooEarly = await mockCodeService.unlockHint('cp_c_01', 3);
    expect(tooEarly.allowed).toBe(false);
    expect(tooEarly.reason).toBe('needs-hint-2');

    await mockCodeService.unlockHint('cp_c_01', 2);
    const missingAttempts = await mockCodeService.unlockHint('cp_c_01', 3);
    expect(missingAttempts.allowed).toBe(false);
    expect(missingAttempts.reason).toBe('needs-attempts');
  });

  it('đủ điều kiện thì xem được lời giải và bị đánh dấu solutionViewed', async () => {
    await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    rewindCooldown('cp_c_01');
    await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    await mockCodeService.unlockHint('cp_c_01', 1);
    await mockCodeService.unlockHint('cp_c_01', 2);

    const gate = hintGateReason(
      { hintsUsed: [1, 2], attemptCount: 2, minSubmissionsForSolution: 2 },
      3,
    );
    expect(gate).toBe('ok');

    const solution = await mockCodeService.getSolution('cp_c_01', 'c');
    expect(solution.allowed).toBe(true);
    expect(solution.code).toBeTruthy();
    expect(solution.approach).toBeTruthy();

    const unlocked = await mockCodeService.unlockHint('cp_c_01', 3);
    expect(unlocked.allowed).toBe(true);
    expect(unlocked.problem.solutionViewed).toBe(true);
  });

  it('bài đạt sau khi xem lời giải được ghi nhận là solutionViewed', async () => {
    const code = 'int timMax(int a[], int n) {\n    int m = a[0];\n    return m;\n}';
    await mockCodeService.submitCode({ problemId: 'cp_c_02', language: 'c', code });
    rewindCooldown('cp_c_02');
    await mockCodeService.submitCode({ problemId: 'cp_c_02', language: 'c', code });
    await mockCodeService.unlockHint('cp_c_02', 1);
    await mockCodeService.unlockHint('cp_c_02', 2);
    await mockCodeService.unlockHint('cp_c_02', 3);
    rewindCooldown('cp_c_02');
    const submission = await mockCodeService.submitCode({ problemId: 'cp_c_02', language: 'c', code });
    expect(submission.submission.solutionViewed).toBe(true);
  });
});

/* ============================ AI GIẢI THÍCH LỖI ============================ */

describe('code.mock · AI giải thích lỗi', () => {
  const ERROR = "main.c:3:5: error: expected ';' before '}' token";

  it('lần đầu trừ đúng 1 lượt AI và chỉ ra loại lỗi', async () => {
    const before = currentAiQuotaRemaining();
    const explanation = await mockCodeService.explainError({
      problemId: 'cp_c_01',
      language: 'c',
      code: C_ACCEPTED,
      errorOutput: ERROR,
      confirmCost: true,
    });
    expect(explanation.billed).toBe(true);
    expect(explanation.fromCache).toBe(false);
    expect(explanation.errorType).toBe('syntax');
    expect(explanation.quotaRemaining).toBe(before - 1);
    expect(explanation.diagnosis).toContain('Chẩn đoán');
    expect(explanation.lineHints[0]?.line).toBe(3);
    expect(explanation.conceptsToReview.length).toBeGreaterThan(0);
  });

  it('lỗi y hệt được giải thích lại MIỄN PHÍ từ kho chung', async () => {
    await mockCodeService.explainError({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED, errorOutput: ERROR, confirmCost: true });
    const afterFirst = currentAiQuotaRemaining();
    const second = await mockCodeService.explainError({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED, errorOutput: ERROR, confirmCost: true });
    expect(second.fromCache).toBe(true);
    expect(second.billed).toBe(false);
    expect(currentAiQuotaRemaining()).toBe(afterFirst);
  });

  it('khoá cache bỏ qua số dòng/vị trí cụ thể trong thông báo lỗi', () => {
    expect(normalizeErrorForCache("main.c:3:5: error: expected ';'")).toBe(
      normalizeErrorForCache("main.c:99:7: error: expected ';'"),
    );
  });

  it('hết lượt ⇒ không trừ, trả về trạng thái hết lượt (outOfQuota)', async () => {
    db.aiCreditUsage = 999;
    expect(currentAiQuotaRemaining()).toBe(0);
    const explanation = await mockCodeService.explainError({
      problemId: 'cp_c_01',
      language: 'c',
      code: C_ACCEPTED,
      errorOutput: "main.c:9:1: error: expected ';' before 'return'",
      confirmCost: true,
    });
    expect(explanation.billed).toBe(false);
    expect(explanation.outOfQuota).toBe(true);
    expect(explanation.quotaRemaining).toBe(0);
    expect(db.aiCreditUsage).toBe(999);
  });

  it('đánh dấu bài đã dùng AI giải thích', async () => {
    await mockCodeService.explainError({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED, errorOutput: ERROR, confirmCost: true });
    expect(db.codeProblemStates['cp_c_01']?.aiExplainUsed).toBe(true);
  });
});

/* ============================== BẢN NHÁP & TÓM TẮT ============================== */

describe('code.mock · bản nháp và tóm tắt', () => {
  it('lưu và đọc lại bản nháp theo (bài, ngôn ngữ)', async () => {
    await mockCodeService.saveDraft('cp_c_01', 'c', 'int a;');
    const draft = await mockCodeService.getDraft('cp_c_01', 'c');
    expect(draft?.code).toBe('int a;');

    await mockCodeService.clearDraft('cp_c_01', 'c');
    expect(await mockCodeService.getDraft('cp_c_01', 'c')).toBeNull();
  });

  it('bản nháp sân chơi hoạt động độc lập', async () => {
    expect(await mockCodeService.getPlaygroundDraft()).toBeNull();
    await mockCodeService.savePlaygroundDraft('python', 'print(1)');
    const draft = await mockCodeService.getPlaygroundDraft();
    expect(draft).toMatchObject({ problemId: 'playground', language: 'python', code: 'print(1)' });
  });

  it('gợi ý bài tiếp theo là bài chưa đạt', async () => {
    const recommended = await mockCodeService.suggestNextProblem();
    expect(recommended).not.toBeNull();
    expect(recommended!.userStatus).not.toBe('solved');
  });
});
