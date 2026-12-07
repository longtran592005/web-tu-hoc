import { env } from '@/lib/env';
import { normalizeError } from '@/lib/errors';
import { http, type RequestOptions } from './http-client';
import { mockAiService } from './mock/ai.mock';
import type {
  AiCacheEntry,
  AiConfig,
  AiConversation,
  AiConversationDetail,
  AiFeedbackPayload,
  AiForumThread,
  AiMessage,
  AiQuota,
  AiAnswerOrigin,
  AiStreamCallbacks,
  AiStreamHandle,
  AiSuggestion,
  AiUsageLog,
  AnswerInboxPayload,
  EscalateToTeacherPayload,
  EscalationTicket,
  FaqEntry,
  ID,
  QuotaState,
  ReportAnswerPayload,
  SendAiMessagePayload,
  SimilarQuestion,
  TeacherInboxItem,
  UpdateAiConfigPayload,
  UserRole,
} from '@/types';

/** Tải lên payload trả lời hộp thư giảng viên (mốc 7b) */
export { type AnswerInboxPayload };

/**
 * Nhắc nhở tiết kiệm AI hiển thị trên dashboard.
 * Số liệu tổng hợp từ FAQ/cache/diễn đàn nên KHÔNG tốn lượt AI để xem.
 */
export interface AiSavingTip {
  savedTokensThisWeek: number;
  savedUsdThisWeek: number;
  cacheHitRate: number;
  message: string;
}

export interface FaqQuery {
  courseId?: ID;
  search?: string;
}

/** Yêu cầu sinh nội dung từ học liệu (mốc 2 dùng cho trình xem PDF) */
export interface AiGenerationRequest {
  documentId: ID;
  kind: 'chapter-summary' | 'page-flashcards';
  chapterId?: ID;
  pageNumber?: number;
}

/** Kết quả sinh nội dung — luôn nói rõ có tốn lượt AI hay không */
export interface AiGenerationResult {
  billed: boolean;
  origin: AiAnswerOrigin;
  /** Số lượt AI còn lại sau khi sinh */
  quotaRemaining: number;
  cached: boolean;
  summary?: {
    chapterId?: ID;
    title: string;
    content: string;
    keyPoints: string[];
  };
  flashcards?: Array<{ id: ID; front: string; back: string }>;
}

/* ============================ MỐC 3 — CHAT CỐ VẤN ============================ */

export interface ConversationQuery {
  search?: string;
  courseId?: ID;
  mode?: AiConversation['mode'];
  pinnedFirst?: boolean;
}

export interface CreateConversationPayload {
  title?: string;
  mode: AiConversation['mode'];
  scope: AiConversation['scope'];
  courseId?: ID;
  courseName?: string;
  documentId?: ID;
  documentTitle?: string;
}

export interface UpdateConversationPayload {
  title?: string;
  mode?: AiConversation['mode'];
  scope?: AiConversation['scope'];
  pinned?: boolean;
}

export interface SimilarQuestionOptions {
  mode?: AiConversation['mode'];
  scope?: AiConversation['scope'];
  courseId?: ID;
  /** Giới hạn số gợi ý (mặc định 3) */
  limit?: number;
}

export interface AiUsageLogQuery {
  userId?: ID;
  role?: UserRole;
  origin?: AiAnswerOrigin;
  courseId?: ID;
  limit?: number;
}

/** Gợi ý tức thời cho ô nhập (mốc 3, mục 7): FAQ/cache/diễn đàn, xem miễn phí */
export interface AdvisorQuickSuggestion {
  id: ID;
  kind: 'faq' | 'cache' | 'forum';
  question: string;
  preview: string;
  free: true;
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
}

/**
 * Hợp đồng REST của module AI cố vấn.
 *
 * Mốc 1: quota, gợi ý theo luật, FAQ, câu hỏi tương tự.
 * Mốc 2: sinh nội dung từ học liệu.
 * Mốc 3: hội thoại, streaming, phân luồng tiết kiệm AI, trích dẫn, quota theo ngày,
 *        phiếu chuyển giảng viên và nhật ký sử dụng.
 */
export interface AiService {
  /** Quota theo vai trò (dạng hợp đồng đầy đủ của mốc 1) */
  getQuota(): Promise<AiQuota>;
  /** Quota đã chuẩn hoá theo ngày giờ Việt Nam (mốc 3) */
  getQuotaState(): Promise<QuotaState>;
  /** Cấu hình AI hiện hành (ngưỡng, model, giới hạn ký tự) */
  getConfig(): Promise<AiConfig>;
  /**
   * Mốc 7a: chỉnh cấu hình AI (chỉ admin có `ai:configure`).
   * Đổi cấu hình phải thay đổi hành vi thật của bộ phân luồng (ngưỡng, quota,
   * tính năng tắt/bật) — đã thêm test chứng minh trong mốc 7a.
   */
  updateConfig(payload: UpdateAiConfigPayload): Promise<AiConfig>;
  /** Gợi ý dựa trên dữ liệu có sẵn, miễn phí, không gọi model */
  getSuggestions(limit?: number): Promise<AiSuggestion[]>;
  /** Thống kê tiết kiệm token/chi phí tuần này */
  getSavingTip(): Promise<AiSavingTip>;
  /** Kho FAQ dùng chung (kênh miễn phí) */
  getFaqEntries(query?: FaqQuery): Promise<FaqEntry[]>;
  /** Cache ngữ nghĩa dùng chung (chỉ đọc, mốc 3 hiển thị trong thống kê) */
  listCacheEntries(courseId?: ID): Promise<AiCacheEntry[]>;
  /** Chủ đề diễn đàn mẫu dùng làm kênh miễn phí */
  listForumThreads(courseId?: ID): Promise<AiForumThread[]>;
  /** Kiểm tra câu hỏi đã có câu trả lời sẵn hay chưa, gợi ý TRƯỚC khi gọi AI */
  findSimilarQuestions(question: string, options?: SimilarQuestionOptions): Promise<SimilarQuestion[]>;
  /** Gợi ý chi tiết (kèm vị trí nguồn) cho ô nhập trong khung chat */
  findQuickSuggestions(question: string, options?: SimilarQuestionOptions): Promise<AdvisorQuickSuggestion[]>;

  /** Danh sách hội thoại của người dùng hiện tại */
  listConversations(query?: ConversationQuery): Promise<AiConversation[]>;
  /** Một hội thoại kèm toàn bộ tin nhắn */
  getConversation(conversationId: ID): Promise<AiConversationDetail>;
  /** Tạo hội thoại mới */
  createConversation(payload: CreateConversationPayload): Promise<AiConversation>;
  /** Đổi tiêu đề hội thoại */
  renameConversation(conversationId: ID, title: string): Promise<AiConversation>;
  /** Cập nhật chế độ/phạm vi/ghim */
  updateConversation(conversationId: ID, payload: UpdateConversationPayload): Promise<AiConversation>;
  /** Xoá hội thoại (kèm toàn bộ tin nhắn) */
  deleteConversation(conversationId: ID): Promise<void>;
  /** Ghim/bỏ ghim hội thoại */
  togglePinConversation(conversationId: ID): Promise<AiConversation>;

  /** Gửi tin nhắn và nhận phản hồi trọn vẹn (không streaming) */
  sendMessage(payload: SendAiMessagePayload): Promise<AiMessage>;
  /** Gửi tin nhắn và nhận phản hồi theo từng gói token */
  streamMessage(payload: SendAiMessagePayload, callbacks?: AiStreamCallbacks): AiStreamHandle;

  /** Đánh giá câu trả lời (like/dislike) */
  sendFeedback(payload: AiFeedbackPayload): Promise<AiMessage>;
  /** Báo câu trả lời sai (kèm lý do + ghi chú) */
  reportAnswer(payload: ReportAnswerPayload): Promise<AiMessage>;
  /** Chuyển câu hỏi cho giảng viên khi thiếu ngữ cảnh */
  escalateToTeacher(payload: EscalateToTeacherPayload): Promise<EscalationTicket>;

  /** Mốc 7b: danh sách hộp thư giảng viên (chỉ teacher/admin) */
  listTeacherInbox(query?: { status?: TeacherInboxItem['status']; courseId?: ID }): Promise<TeacherInboxItem[]>;
  /** Mốc 7b: giảng viên trả lời câu hỏi; saveToFaq=true → AI router dùng ngay */
  answerInboxItem(payload: AnswerInboxPayload): Promise<TeacherInboxItem>;
  /** Gán ticket cho giảng viên khác */
  assignInboxItem(payload: { itemId: string; targetTeacherId: string; targetTeacherName: string }): Promise<TeacherInboxItem>;
  /** Cập nhật trạng thái hộp thư (mới | đang xử lý | đã trả lời) */
  updateInboxItemStatus(payload: { itemId: string; status: TeacherInboxItem['status'] }): Promise<TeacherInboxItem>;

  /** Nhật ký sử dụng (mốc 7 dựng dashboard chi phí) */
  listUsageLogs(query?: AiUsageLogQuery): Promise<AiUsageLog[]>;

  /**
   * Sinh "Tóm tắt chương" hoặc "Flashcard từ trang" cho một tài liệu.
   * Nếu nội dung đã có sẵn (dùng chung) thì trả về miễn phí (`billed: false`).
   */
  generateDocumentContent(payload: AiGenerationRequest): Promise<AiGenerationResult>;
}

export const httpAiService: AiService = {
  getQuota: () => http.get<AiQuota>('/ai/quota'),
  getQuotaState: () => http.get<QuotaState>('/ai/quota/state'),
  getConfig: () => http.get<AiConfig>('/ai/config'),
  updateConfig: (payload) => http.patch<AiConfig>('/ai/config', payload),
  getSuggestions: (limit) => http.get<AiSuggestion[]>('/ai/suggestions', { query: { limit: limit ?? 6 } }),
  getSavingTip: () => http.get<AiSavingTip>('/ai/saving-tip'),
  getFaqEntries: (query) => http.get<FaqEntry[]>('/ai/faq', { query: query as RequestOptions['query'] }),
  listCacheEntries: (courseId) => http.get<AiCacheEntry[]>('/ai/cache', { query: { courseId } }),
  listForumThreads: (courseId) => http.get<AiForumThread[]>('/ai/forum-threads', { query: { courseId } }),
  findSimilarQuestions: (question, options) =>
    http.post<SimilarQuestion[]>('/ai/similar-questions', { question, ...options }),
  findQuickSuggestions: (question, options) =>
    http.post<AdvisorQuickSuggestion[]>('/ai/quick-suggestions', { question, ...options }),
  listConversations: (query) => http.get<AiConversation[]>('/ai/conversations', { query: query as RequestOptions['query'] }),
  getConversation: (conversationId) => http.get<AiConversationDetail>(`/ai/conversations/${conversationId}`),
  createConversation: (payload) => http.post<AiConversation>('/ai/conversations', payload),
  renameConversation: (conversationId, title) =>
    http.patch<AiConversation>(`/ai/conversations/${conversationId}`, { title }),
  updateConversation: (conversationId, payload) =>
    http.patch<AiConversation>(`/ai/conversations/${conversationId}`, payload),
  deleteConversation: (conversationId) => http.delete<void>(`/ai/conversations/${conversationId}`),
  togglePinConversation: (conversationId) => http.post<AiConversation>(`/ai/conversations/${conversationId}/pin`, {}),
  sendMessage: (payload) => http.post<AiMessage>('/ai/messages', payload),
  streamMessage: (payload, callbacks = {}) => {
    /**
     * Backend hiện chưa mở SSE. Để UI không bị treo khi `NEXT_PUBLIC_USE_MOCK=false`,
     * dùng `POST /ai/messages` (không streaming) rồi phát đúng chuỗi callback:
     * meta → token → citation* → follow-up* → done. Khi backend mở
     * `POST /ai/messages/stream`, thay phần thân này bằng fetch + ReadableStream.
     */
    let aborted = false;
    const handle: AiStreamHandle = {
      abort: () => {
        aborted = true;
      },
    };

    void (async () => {
      try {
        const message = await http.post<AiMessage>('/ai/messages', { ...payload, stream: false });
        if (aborted) return;
        callbacks.onMeta?.({
          type: 'meta',
          messageId: message.id,
          origin: message.origin ?? 'strong-model',
          billed: message.billed,
          cached: message.origin === 'cache',
          conversationId: message.conversationId,
        });
        if (message.content) callbacks.onToken?.(message.content);
        message.citations?.forEach((citation) => callbacks.onCitation?.(citation));
        if (message.followUpQuestions?.length) callbacks.onFollowUp?.(message.followUpQuestions);
        callbacks.onDone?.(message);
      } catch (error) {
        if (aborted) return;
        const normalized = normalizeError(error);
        callbacks.onError?.({ message: normalized.message, code: normalized.code });
      }
    })();

    return handle;
  },
  sendFeedback: (payload) => http.post<AiMessage>(`/ai/messages/${payload.messageId}/feedback`, payload),
  reportAnswer: (payload) => http.post<AiMessage>(`/ai/messages/${payload.messageId}/report`, payload),
  escalateToTeacher: (payload) => http.post<EscalationTicket>('/ai/escalations', payload),
  listTeacherInbox: (query) => http.get<TeacherInboxItem[]>('/ai/teacher-inbox', { query: query as RequestOptions['query'] }),
  answerInboxItem: (payload) => http.post<TeacherInboxItem>(`/ai/teacher-inbox/${payload.itemId}/answer`, payload),
  assignInboxItem: (payload) => http.post<TeacherInboxItem>(`/ai/teacher-inbox/${payload.itemId}/assign`, payload),
  updateInboxItemStatus: (payload) => http.patch<TeacherInboxItem>(`/ai/teacher-inbox/${payload.itemId}/status`, payload),
  listUsageLogs: (query) => http.get<AiUsageLog[]>('/ai/usage-logs', { query: query as RequestOptions['query'] }),
  generateDocumentContent: (payload) => http.post<AiGenerationResult>('/ai/document-content', payload),
};

export const aiService: AiService = env.useMock ? mockAiService : httpAiService;

export { mockAiService };
