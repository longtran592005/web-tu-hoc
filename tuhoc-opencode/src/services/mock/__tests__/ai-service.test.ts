import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests, mockAiService, resetAiDemoData } from '../ai.mock';
import type { SendAiMessagePayload } from '@/types';

/**
 * Kiểm thử MOCK SERVICE của AI cố vấn (mốc 3).
 *
 * Trọng tâm là phần "tiết kiệm quota": chỉ câu trả lời do model sinh mới trừ 1
 * lượt; khi hết lượt thì hệ thống chuyển sang đường miễn phí (liệt kê đoạn tài
 * liệu liên quan) và vẫn dùng được FAQ/cache/diễn đàn.
 */

function payload(question: string, extra: Partial<SendAiMessagePayload> = {}): SendAiMessagePayload {
  return {
    content: question,
    mode: 'rag',
    scope: { scope: 'all', semanticEnabled: true },
    ...extra,
  };
}

const FAQ_QUESTION = 'Vì sao effect trong useEffect chạy hai lần?';
const DOCUMENT_QUESTION = 'Cây nhị phân tìm kiếm là gì?';
const OUT_OF_SCOPE_QUESTION = 'Thời tiết Hà Nội hôm nay thế nào?';

describe('ai.mock · quota chỉ bị trừ khi gọi model', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('câu hỏi khớp FAQ trả lời miễn phí và không trừ lượt', async () => {
    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(payload(FAQ_QUESTION));
    expect(message.origin).toBe('faq');
    expect(message.billed).toBe(false);
    expect(message.tokensUsed).toBe(0);
    expect(message.estimatedCostUsd).toBe(0);
    expect(db.aiCreditUsage).toBe(before);
  });

  it('câu hỏi dựa trên tài liệu tốn đúng 1 lượt và có trích dẫn', async () => {
    const before = db.aiCreditUsage;
    const message = await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    expect(message.origin).toBe('document-small-model');
    expect(message.billed).toBe(true);
    expect(message.modelUsed).not.toBe('n/a');
    expect(message.citations?.length ?? 0).toBeGreaterThan(0);
    expect(db.aiCreditUsage).toBe(before + 1);
  });

  it('ghi nhật ký sử dụng cho mỗi lượt xử lý (dashboard mốc 7)', async () => {
    await mockAiService.sendMessage(payload(FAQ_QUESTION));
    const logs = await mockAiService.listUsageLogs({});
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0]!.userId).toBe(db.currentUserId);
  });
});

describe('ai.mock · khi hết lượt AI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
    // Sinh viên có 30 lượt/ngày và đã dùng sẵn 12 lượt ⇒ dùng thêm 20 là cạn.
    db.aiCreditUsage = 20;
  });

  it('chuyển sang liệt kê đoạn tài liệu liên quan, không gọi model', async () => {
    const state = await mockAiService.getQuotaState();
    expect(state.remaining).toBe(0);
    expect(state.exhausted).toBe(true);

    const message = await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    expect(message.origin).toBe('document-retrieval');
    expect(message.billed).toBe(false);
    expect(message.modelUsed).toBe('n/a');
    expect(message.citations?.length ?? 0).toBeGreaterThan(0);
    expect(db.aiCreditUsage).toBe(20);
  });

  it('vẫn dùng được FAQ miễn phí', async () => {
    const message = await mockAiService.sendMessage(payload(FAQ_QUESTION));
    expect(message.origin).toBe('faq');
    expect(message.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(20);
  });

  it('câu hỏi ngoài phạm vi vẫn từ chối lịch sự và miễn phí', async () => {
    const message = await mockAiService.sendMessage(payload(OUT_OF_SCOPE_QUESTION));
    expect(message.origin).toBe('no-context');
    expect(message.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(20);
  });
});

describe('ai.mock · cache dùng chung', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('câu trả lời mới được ghi lại và lần hỏi sau lấy từ cache, miễn phí', async () => {
    const cacheBefore = db.aiCache.length;
    const first = await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    expect(first.billed).toBe(true);
    expect(db.aiCache.length).toBe(cacheBefore + 1);

    const creditsAfterFirst = db.aiCreditUsage;
    const second = await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    expect(second.origin).toBe('cache');
    expect(second.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(creditsAfterFirst);
  });

  it('cùng câu hỏi ở chế độ khác vẫn dùng được cache dùng chung, miễn phí', async () => {
    await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    const creditsAfterFirst = db.aiCreditUsage;
    const other = await mockAiService.sendMessage(payload(DOCUMENT_QUESTION, { mode: 'career-advice' }));
    expect(other.origin).toBe('cache');
    expect(other.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(creditsAfterFirst);
  });
});

describe('ai.mock · quản lý hội thoại', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('tạo, đổi tên, ghim và xoá hội thoại', async () => {
    const created = await mockAiService.createConversation({
      title: 'Hội thoại kiểm thử',
      mode: 'rag',
      scope: { scope: 'all', semanticEnabled: true },
    });
    expect(created.userId).toBe(db.currentUserId);

    let list = await mockAiService.listConversations();
    expect(list.some((item) => item.id === created.id)).toBe(true);

    const renamed = await mockAiService.renameConversation(created.id, 'Tên mới');
    expect(renamed.title).toBe('Tên mới');

    const pinned = await mockAiService.togglePinConversation(created.id);
    expect(pinned.pinned).toBe(true);

    list = await mockAiService.listConversations({ pinnedFirst: true });
    expect(list[0]!.id).toBe(created.id);

    await mockAiService.deleteConversation(created.id);
    list = await mockAiService.listConversations();
    expect(list.some((item) => item.id === created.id)).toBe(false);
    // Tin nhắn của hội thoại đã xoá cũng bị xoá theo.
    expect(db.messages.some((message) => message.conversationId === created.id)).toBe(false);
  });

  it('lưu tin nhắn vào hội thoại và đọc lại được chi tiết', async () => {
    const created = await mockAiService.createConversation({
      mode: 'rag',
      scope: { scope: 'all', semanticEnabled: true },
    });
    await mockAiService.sendMessage(payload(FAQ_QUESTION, { conversationId: created.id }));
    const detail = await mockAiService.getConversation(created.id);
    expect(detail.messages.length).toBe(2);
    expect(detail.messages[0]!.role).toBe('user');
    expect(detail.messages[1]!.role).toBe('assistant');
  });
});

describe('ai.mock · phản hồi, báo lỗi và chuyển giảng viên', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('ghi nhận like và dislike cho câu trả lời', async () => {
    const message = await mockAiService.sendMessage(payload(FAQ_QUESTION));
    const liked = await mockAiService.sendFeedback({ messageId: message.id, feedback: 'like' });
    expect(liked.feedback).toBe('like');
  });

  it('báo câu trả lời sai và ghi lý do', async () => {
    const message = await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    const reported = await mockAiService.reportAnswer({
      messageId: message.id,
      reason: 'wrong-answer',
      comment: 'Công thức sai',
    });
    expect(reported.reported).toBe(true);
    expect(reported.feedback).toBe('dislike');
    expect(db.messages.find((item) => item.id === message.id)?.reported).toBe(true);
  });

  it('chuyển câu hỏi cho giảng viên thì thư đến xuất hiện trong hộp thư giảng viên', async () => {
    const inboxBefore = db.teacherInbox.length;
    const ticket = await mockAiService.escalateToTeacher({
      question: OUT_OF_SCOPE_QUESTION,
      courseId: 'crs_dsa',
      aiAttempt: 'Mình không tìm thấy nội dung này trong tài liệu.',
    });
    expect(ticket.studentId).toBe(db.currentUserId);
    expect(db.teacherInbox.length).toBe(inboxBefore + 1);
    expect(db.teacherInbox.some((item) => item.question === OUT_OF_SCOPE_QUESTION)).toBe(true);
  });
});

describe('ai.mock · gợi ý trước khi gửi và đặt lại dữ liệu demo', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('gợi ý câu hỏi tương tự không tốn lượt AI', async () => {
    const before = db.aiCreditUsage;
    const suggestions = await mockAiService.findQuickSuggestions('effect chạy hai lần trong useEffect');
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]!.free).toBe(true);
    expect(db.aiCreditUsage).toBe(before);
  });

  it('đặt lại dữ liệu demo xoá hội thoại và quota về mặc định', async () => {
    await mockAiService.sendMessage(payload(DOCUMENT_QUESTION));
    expect(db.aiCreditUsage).toBeGreaterThan(0);

    resetAiDemoData();
    __resetHydrationForTests();

    expect(db.aiCreditUsage).toBe(0);
    expect(db.aiSavedToday).toBe(0);
    const list = await mockAiService.listConversations();
    expect(list.every((item) => item.title !== DOCUMENT_QUESTION)).toBe(true);
  });
});
