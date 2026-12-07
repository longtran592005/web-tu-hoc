import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests, mockAiService, resetAiDemoData } from '../ai.mock';
import type { AiCacheEntry, SendAiMessagePayload } from '@/types';
import { AI_MOCK_PRICING } from '@/lib/constants';

/**
 * **CẤU HÌNH AI ĐỘNG** (mốc 7a):
 * - Chỉ admin được sửa (`ai:configure`).
 * - Đổi NGƯỠNG CACHE / QUOTA / TẮT TÍNH NĂNG phải thay đổi hành vi THẬT của
 *   bộ phân luồng và quota (không phải chỉ đổi số hiển thị).
 */

function payload(question: string, extra: Partial<SendAiMessagePayload> = {}): SendAiMessagePayload {
  return {
    content: question,
    mode: 'rag',
    scope: { scope: 'all', semanticEnabled: true },
    allowGeneralKnowledge: true,
    ...extra,
  };
}

/** Câu hỏi "gần giống" entry cache mẫu nhưng KHÔNG trùng khít (~0,55 Jaccard) */
const NEAR_CACHE_QUESTION = 'Hàm cửa sổ trong SQL có điểm gì giống và khác biệt so với gom nhóm GROUP BY?';
const EXACT_FORUM_QUESTION = 'Em có nên bọc mọi giá trị tính toán bằng useMemo không?';

function cacheEntryFrom(questionId: string): AiCacheEntry | undefined {
  return db.aiCache.find((entry) => entry.cacheKey == null ? false : entry.id === questionId);
}

describe('ai-config · phân quyền', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('sinh viên KHÔNG được sửa cấu hình (forbidden)', async () => {
    await expect(mockAiService.updateConfig({ cacheSimilarityThreshold: 0.5 })).rejects.toThrow(/chỉ admin/i);
  });

  it('admin sửa được và getConfig trả lại cấu hình mới', async () => {
    db.currentUserId = 'usr_admin_01';
    const config = await mockAiService.updateConfig({ cacheSimilarityThreshold: 0.55 });
    expect(config.cacheSimilarityThreshold).toBe(0.55);
    const reread = await mockAiService.getConfig();
    expect(reread.cacheSimilarityThreshold).toBe(0.55);
  });

  it('cấu hình sai ngưỡng (ngoài 0–1) bị từ chối và KHÔNG ghi đè', async () => {
    db.currentUserId = 'usr_admin_01';
    await expect(mockAiService.updateConfig({ cacheSimilarityThreshold: 1.5 })).rejects.toThrow(/0–1/i);
    const reread = await mockAiService.getConfig();
    expect(reread.cacheSimilarityThreshold).not.toBe(1.5);
  });

  it('quota mỗi vai trò phải là số dương hợp lệ', async () => {
    db.currentUserId = 'usr_admin_01';
    await expect(
      mockAiService.updateConfig({ defaultQuotaByRole: { student: 0, teacher: 150, admin: 300 } }),
    ).rejects.toThrow(/student/);
  });
});

describe('ai-config · hạ ngưỡng cache làm router THẬT đổi kênh trả lời', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('với ngưỡng mặc định 0,86: câu gần-giống cache → rơi tiếp tới model (mất 1 lượt)', async () => {
    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(payload(NEAR_CACHE_QUESTION));
    expect(message.origin).not.toBe('cache');
    expect(message.billed).toBe(true);
    expect(db.aiCreditUsage).toBe(before + 1);
  });

  it('admin hạ ngưỡng cache xuống 0,3: đúng câu đó → TRẢ MIỄN PHÍ từ cache, không mất lượt', async () => {
    db.currentUserId = 'usr_admin_01';
    await mockAiService.updateConfig({ cacheSimilarityThreshold: 0.3 });
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();

    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(payload(NEAR_CACHE_QUESTION));
    expect(message.origin).toBe('cache');
    expect(message.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(before);
  });
});

describe('ai-config · tắt kênh diễn đàn làm router đổi hành vi', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('mặc định: câu khớp diễn đàn được trả miễn phí', async () => {
    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(payload(EXACT_FORUM_QUESTION));
    expect(message.origin).toBe('forum');
    expect(message.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(before);
  });

  it('admin tắt routing.forumFallback: cùng câu hỏi đó phải tốn lượt (không còn kênh diễn đàn)', async () => {
    db.currentUserId = 'usr_admin_01';
    await mockAiService.updateConfig({ routing: { forumFallback: false } });
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();

    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(payload(EXACT_FORUM_QUESTION));
    expect(message.origin).not.toBe('forum');
    expect(message.billed).toBe(true);
    expect(db.aiCreditUsage).toBe(before + 1);
  });
});

describe('ai-config · quota theo cấu hình', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('admin giảm quota sinh viên xuống 2 → getQuotaState trả dailyLimit 2', async () => {
    db.currentUserId = 'usr_admin_01';
    await mockAiService.updateConfig({ defaultQuotaByRole: { student: 2, teacher: 150, admin: 300 } });
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();

    const state = await mockAiService.getQuotaState();
    expect(state.dailyLimit).toBe(2);
  });

  it('reset demo đưa cấu hình về mặc định (quota 30)', async () => {
    db.currentUserId = 'usr_admin_01';
    await mockAiService.updateConfig({ defaultQuotaByRole: { student: 2, teacher: 150, admin: 300 } });
    resetAiDemoData();
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();
    const state = await mockAiService.getQuotaState();
    expect(state.dailyLimit).toBe(30);
  });
});

describe('ai-config · tắt tính năng/tắt AI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('features.summary = false → sinh tóm tắt chương bị chặn', async () => {
    db.currentUserId = 'usr_admin_01';
    await mockAiService.updateConfig({ features: { summary: false } });
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();

    const document = db.documents[0]!;
    await expect(
      mockAiService.generateDocumentContent({ documentId: document.id, kind: 'chapter-summary' }),
    ).rejects.toThrow(/bị tắt.*cấu hình AI/i);
  });

  it('features.codeExplain = false → chế độ "giải thích code" bị chặn ngay khi gửi', async () => {
    db.currentUserId = 'usr_admin_01';
    await mockAiService.updateConfig({ features: { codeExplain: false } });
    db.currentUserId = 'usr_student_01';
    __resetHydrationForTests();

    await expect(
      mockAiService.sendMessage(payload('Giải thích giúp em lỗi segmentation fault', { mode: 'code-explain' })),
    ).rejects.toThrow(/bị tắt.*cấu hình AI/i);
  });

  it('enabled = false (test gán trực tiếp db) → mọi luồng AI bị chặn', async () => {
    db.aiConfig.enabled = false;
    await expect(mockAiService.sendMessage(payload(NEAR_CACHE_QUESTION))).rejects.toThrow(/đã bị tắt/i);
    const document = db.documents[0]!;
    await expect(
      mockAiService.generateDocumentContent({ documentId: document.id, kind: 'chapter-summary' }),
    ).rejects.toThrow(/đã bị tắt/i);
  });
});

describe('ai-config · giá model chỉ dùng cho tính chi phí (tham chiếu)', () => {
  it('bảng giá cố định: small 0,0012 / strong 0,009 USD mỗi 1.000 token', () => {
    expect(AI_MOCK_PRICING['small-rag-v2']).toBe(0.0012);
    expect(AI_MOCK_PRICING['strong-v3']).toBe(0.009);
  });
});

/* Bỏ qua helper không dùng trong file (giữ để mở rộng test theo entry cụ thể) */
void cacheEntryFrom;
