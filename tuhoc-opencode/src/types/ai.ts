import type { DateString, ID, ISODateString } from './common';
import type { UserRole } from './user';

/**
 * Nhãn minh bạch nguồn trả lời (tiết kiệm AI).
 * Hiển thị trên mọi tin nhắn của AI để người học biết "câu trả lời này đến từ đâu".
 */
export type AiAnswerOrigin =
  | 'faq'
  | 'cache'
  | 'forum'
  | 'document-small-model'
  | 'strong-model'
  | 'no-context'
  | 'refused'
  /** Chỉ trả về các đoạn tài liệu liên quan, CHƯA gọi model (khi hết lượt AI) */
  | 'document-retrieval';

export type AiExtendedOrigin = AiAnswerOrigin | (string & {});

export interface AiActionCard {
  type: 'roadmap_proposal' | 'navigate' | 'action_confirm' | string;
  label: string;
  href: string;
  title?: string;
  description?: string;
  trackId?: string;
  trackCode?: string;
  standardWeeks?: number;
  moduleCount?: number | null;
  requiresConfirmation?: boolean;
}

export interface AiCostBadgeMeta {
  label: string;
  billed: boolean;
  tier: string;
}

/** Chế độ hội thoại của AI cố vấn */
export type AiChatMode = 'rag' | 'socratic' | 'code-explain' | 'career-advice';

/** Phạm vi tìm kiếm của AI */
export type AiSearchScope = 'all' | 'school-only' | 'personal-only' | 'course' | 'document';

export interface AiScopeConfig {
  scope: AiSearchScope;
  courseId?: ID;
  documentId?: ID;
  semanticEnabled: boolean;
}

export type AiMessageRole = 'user' | 'assistant' | 'system';

export type AiMessageStatus = 'pending' | 'streaming' | 'done' | 'stopped' | 'error';

export interface AiCitation {
  id: ID;
  /** Loại nguồn để chọn icon và hành vi khi bấm */
  kind: 'document' | 'video' | 'forum' | 'faq' | 'web';
  title: string;
  subtitle?: string;
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  timeLabel?: string;
  chunkId?: ID;
  /** Mốc 6.1: id câu hỏi diễn đàn khi `kind === 'forum'` — dùng tạo liên kết tới bài gốc */
  threadId?: ID;
  snippet: string;
  relevance: number;
  /** Đã có trong kho dùng chung (không tốn thêm lượt) */
  fromSharedCache: boolean;
}

export interface AiMessage {
  id: ID;
  conversationId: ID;
  role: AiMessageRole;
  content: string;
  createdAt: ISODateString;
  status: AiMessageStatus;
  origin?: AiAnswerOrigin;
  /** Nhãn nhỏ hiển thị cạnh tin nhắn AI */
  originDetail?: string;
  name?: string;
  citations?: AiCitation[];
  tokensUsed?: number;
  latencyMs?: number;
  estimatedCostUsd?: number;
  modelUsed?: string;
  /** Câu trả lời lấy từ cache thì không trừ quota */
  billed: boolean;
  feedback?: 'like' | 'dislike' | null;
  reported?: boolean;
  followUpQuestions?: string[];
  /** Thẻ hành động có cấu trúc từ AI (ví dụ: mở lộ trình, mở bài học, Pomodoro) */
  actionCards?: AiActionCard[];
  /** Nút chọn nhanh khi câu hỏi mơ hồ / xã giao */
  quickReplies?: string[];
  /** Nhãn chi phí do máy chủ trả về */
  costBadge?: AiCostBadgeMeta;
  /** Với chế độ Socratic: các câu hỏi gợi mở */
  socraticHints?: string[];
  codeBlock?: { language: string; code: string };
  attachments?: AiAttachment[];
  /**
   * Mốc 5 (mục 6): bài luyện code liên quan tới các nguồn vừa trích dẫn.
   * Chỉ là đường dẫn gợi ý — mở bài KHÔNG tốn lượt AI.
   */
  practiceLinks?: Array<{ problemId: ID; title: string; courseShortName: string }>;
}

export interface AiAttachment {
  id: ID;
  kind: 'document' | 'code' | 'image' | 'text';
  label: string;
  documentId?: ID;
  code?: string;
  language?: string;
  content?: string;
}

export interface AiConversation {
  id: ID;
  userId: ID;
  title: string;
  mode: AiChatMode;
  scope: AiScopeConfig;
  courseId?: ID;
  courseName?: string;
  documentId?: ID;
  documentTitle?: string;
  messageCount: number;
  pinned: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  lastMessagePreview: string;
  /** Số lượt AI đã dùng trong hội thoại này */
  quotaUsed: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  tags: string[];
}

export interface AiConversationDetail extends AiConversation {
  messages: AiMessage[];
}

/** Quota AI của người dùng */
export interface AiQuota {
  userId: ID;
  role: UserRole;
  dailyLimit: number;
  usedToday: number;
  remaining: number;
  resetsAt: ISODateString;
  bonusFromBadges: number;
  /** Số lượt tiết kiệm được hôm nay nhờ FAQ/cache/diễn đàn */
  savedToday: number;
  monthlyCostUsd: number;
  monthlyCostLimitUsd: number;
  /** Nguồn có thể dùng miễn phí khi hết quota */
  freeChannelsAvailable: {
    faq: number;
    cache: number;
    forum: number;
  };
}

export interface SendAiMessagePayload {
  conversationId?: ID;
  content: string;
  mode: AiChatMode;
  scope: AiScopeConfig;
  /** Tài liệu đang xem (nếu hỏi trong ngữ cảnh trình xem) */
  contextDocumentId?: ID;
  contextPage?: number;
  contextTimeSeconds?: number;
  /** Đoạn văn bản người dùng bôi đen trong PDF/transcript (mốc 3) */
  contextSelectedText?: string;
  /** Đoạn code dán vào ở chế độ "Giải thích code" (mốc 3) */
  codeBlock?: { language: string; code: string };
  /** Khoá cache phía client: hash(câu hỏi + phạm vi + chế độ) để tránh gọi lại */
  clientCacheKey?: string;
  /** Tắt streaming khi người dùng bật "giảm chuyển động" (mặc định bật) */
  stream?: boolean;
  attachmentDocumentIds?: ID[];
  /** Cho phép AI dùng kiến thức chung khi thiếu ngữ cảnh (tốn lượt) */
  allowGeneralKnowledge?: boolean;
  /** Cho phép xử lý, người dùng đã xác nhận tốn 1 lượt */
  confirmCost?: boolean;
}

export type AiStreamEvent =
  | { type: 'meta'; messageId: ID; origin: AiAnswerOrigin; billed: boolean; cached: boolean; conversationId: ID }
  | { type: 'token'; token: string }
  | { type: 'citation'; citation: AiCitation }
  | { type: 'follow-up'; questions: string[] }
  | { type: 'done'; message: AiMessage }
  | { type: 'error'; message: string; code: string };

export interface AiStreamHandle {
  abort: () => void;
}

export interface AiStreamCallbacks {
  onMeta?: (event: Extract<AiStreamEvent, { type: 'meta' }>) => void;
  onToken?: (token: string) => void;
  onCitation?: (citation: AiCitation) => void;
  onFollowUp?: (questions: string[]) => void;
  onDone?: (message: AiMessage) => void;
  onError?: (error: { message: string; code: string }) => void;
}

/** Câu hỏi tương tự đã có (gợi ý TRƯỚC khi gọi AI, không tốn lượt) */
export interface SimilarQuestion {
  id: ID;
  question: string;
  answerPreview: string;
  source: 'faq' | 'cache' | 'forum' | 'faq-teacher';
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  similarity: number;
  answerCount?: number;
  verifiedByTeacher?: boolean;
  createdAt: ISODateString;
}

export interface FaqEntry {
  id: ID;
  question: string;
  answer: string;
  courseId: ID;
  courseName: string;
  chapterId?: ID;
  createdBy: { id: ID; fullName: string; role: UserRole };
  source: 'teacher' | 'ai-promoted' | 'community-promoted';
  hitCount: number;
  tokensSaved: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/** Ghi nhận mỗi lượt gọi AI để dựng báo cáo chi phí */
export interface AiUsageLog {
  id: ID;
  userId: ID;
  userName: string;
  role: UserRole;
  courseId?: ID;
  courseName?: string;
  conversationId?: ID;
  origin: AiAnswerOrigin;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
  cacheHit: boolean;
  createdAt: ISODateString;
  feature: 'chat' | 'summary' | 'flashcard' | 'quiz' | 'code-explain' | 'essay' | 'roadmap' | 'career' | 'forum';
  /**
   * Mốc 7a: cờ nhận biết NHẬT KÝ MÔ PHỎNG (dữ liệu dùng cho phân tích, sinh từ
   * seed cố định — xem `data/ai-logs-sim.ts`). UI bắt buộc hiển thị nhãn
   * "Mô phỏng — seed cố định" cho các bản ghi này.
   */
  simulated?: boolean;
  /** Seed LCG dùng để sinh bản ghi mô phỏng (đi kèm `simulated: true`) */
  simulatedSeed?: number;
  /** Trích đoạn câu hỏi / prompt của người dùng để phân tích cụm */
  promptPreview?: string;
  question?: string;
}

export interface AiRoutingBreakdown {
  origin: AiAnswerOrigin;
  label: string;
  count: number;
  percentage: number;
  tokensSaved: number;
  costSavedUsd: number;
}

export interface AiCostSummary {
  totalRequests: number;
  totalTokens: number;
  totalCostUsd: number;
  cacheHitRate: number;
  averageLatencyMs: number;
  strongModelShare: number;
  /** Tiền tiết kiệm so với phương án "luôn dùng model mạnh" */
  savedVsStrongModelUsd: number;
  routing: AiRoutingBreakdown[];
}

export interface AiCostDailyPoint {
  date: DateString;
  requests: number;
  tokens: number;
  costUsd: number;
  cacheHits: number;
  savedUsd: number;
}

export interface AiCostByCourse extends Omit<AiCostDailyPoint, 'date'> {
  courseId: ID;
  courseName: string;
}

export interface AiCostByUser extends Omit<AiCostDailyPoint, 'date'> {
  userId: ID;
  userName: string;
  role: UserRole;
  quotaUsed: number;
}

export interface AiConfig {
  enabled: boolean;
  defaultQuotaByRole: Record<UserRole, number>;
  cacheSimilarityThreshold: number;
  documentRetrievalThreshold: number;
  /** Ngưỡng khớp FAQ do giảng viên xác nhận (mốc 3) */
  faqSimilarityThreshold: number;
  /** Ngưỡng khớp chủ đề diễn đàn (mốc 3) */
  forumSimilarityThreshold: number;
  maxInputCharacters: number;
  monthlySpendLimitUsd: number;
  warnAtPercent: number;
  models: {
    small: string;
    strong: string;
    embedding: string;
  };
  routing: {
    faqFirst: boolean;
    cacheFirst: boolean;
    forumFallback: boolean;
    escalateToTeacher: boolean;
    allowGeneralKnowledge: boolean;
  };
  features: {
    summary: boolean;
    flashcard: boolean;
    quizGeneration: boolean;
    codeExplain: boolean;
    essayFeedback: boolean;
    roadmapTuning: boolean;
    careerAdvice: boolean;
  };
  updatedAt: ISODateString;
}

export type UpdateAiConfigPayload = Partial<Omit<AiConfig, 'routing' | 'features' | 'defaultQuotaByRole' | 'models'>> & {
  defaultQuotaByRole?: Partial<AiConfig['defaultQuotaByRole']>;
  models?: Partial<AiConfig['models']>;
  routing?: Partial<AiConfig['routing']>;
  features?: Partial<AiConfig['features']>;
};

export interface AiFeedbackPayload {
  messageId: ID;
  feedback: 'like' | 'dislike' | null;
  reason?: string;
  comment?: string;
}

export interface ReportAnswerPayload {
  messageId: ID;
  reason: 'wrong-answer' | 'unsafe' | 'irrelevant' | 'outdated' | 'other';
  comment?: string;
}

/** Câu hỏi chuyển cho giảng viên khi AI không đủ ngữ cảnh */
export interface TeacherInboxItem {
  id: ID;
  studentId: ID;
  studentName: string;
  studentAvatarUrl?: string;
  courseId: ID;
  courseName: string;
  question: string;
  aiAttempt?: string;
  contextDocumentId?: ID;
  contextDocumentTitle?: string;
  contextPage?: number;
  contextTimeSeconds?: number;
  conversationId?: ID;
  status: 'new' | 'in-progress' | 'answered' | 'promoted-to-faq' | 'closed';
  createdAt: ISODateString;
  answeredAt?: ISODateString;
  answer?: string;
  answeredByName?: string;
  priority: 'low' | 'normal' | 'high';
  /** Mốc 7b.1: giảng viên đang phụ trách mục này (từ khi gán lại) */
  assignedToTeacherId?: ID;
  assignedToTeacherName?: string;
  promoteToFaq?: boolean;
}

export interface EscalateToTeacherPayload {
  question: string;
  conversationId?: ID;
  courseId: ID;
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  aiAttempt?: string;
}

export interface AnswerInboxPayload {
  itemId: ID;
  answer: string;
  saveToFaq: boolean;
}

export interface AiSuggestion {
  id: ID;
  kind: 'review' | 'practice' | 'document' | 'streak' | 'career' | 'weakness';
  title: string;
  description: string;
  /** Lý do gợi ý - dựa trên dữ liệu có sẵn, KHÔNG tốn lượt AI */
  reason: string;
  actionLabel: string;
  actionHref: string;
  priority: number;
  icon: string;
  estimatedMinutes: number;
}

/* ============================================================================
 * MỐC 3 — AI CỐ VẤN HỌC TẬP
 * ==========================================================================*/

/* ------------------------------ Quota ------------------------------ */

/**
 * Trạng thái quota đã chuẩn hoá theo ngày (giờ Việt Nam, UTC+7).
 * Toàn bộ phép tính quota nằm ở `lib/ai-quota.ts` để tránh sai lệch giữa UI và mock.
 */
export interface QuotaState {
  userId: ID;
  role: UserRole;
  dailyLimit: number;
  usedToday: number;
  remaining: number;
  bonusFromBadges: number;
  savedToday: number;
  /** Ngày quota thuộc về, dạng yyyy-MM-dd theo giờ Việt Nam */
  quotaDate: DateString;
  /** Thời điểm làm mới (00:00 giờ Việt Nam của ngày kế tiếp) */
  resetsAt: ISODateString;
  exhausted: boolean;
}

/** Mức độ còn lại của quota, dùng để đổi màu chip/thông báo */
export type QuotaLevel = 'ok' | 'low' | 'critical' | 'exhausted';

/* --------------------------- Phân luồng tiết kiệm AI --------------------------- */

/** Bước trong đường ống phân luồng (dừng ở bước đầu tiên đủ tin cậy) */
export type AiRouteStep = 'faq' | 'cache' | 'forum' | 'retrieval' | 'model' | 'no-context';

/** Một đoạn ngữ cảnh được truy xuất kèm điểm tương đồng */
export interface AiRouteMatch {
  kind: 'document' | 'video' | 'forum' | 'faq' | 'lecture-note' | 'personal-note';
  documentId?: ID;
  documentTitle?: string;
  courseId?: ID;
  courseName?: string;
  pageNumber?: number;
  timeSeconds?: number;
  text: string;
  score: number;
  chunkId?: ID;
}

/** Kết quả phân luồng cho một câu hỏi (đơn vị kiểm thử của `services/mock/ai-router.ts`) */
export interface AiRouteDecision {
  step: AiRouteStep;
  origin: AiAnswerOrigin;
  /** Có gọi model và trừ 1 lượt quota hay không */
  billed: boolean;
  /** Model đã dùng (rỗng với kênh miễn phí) */
  model: string;
  confidence: number;
  threshold: number;
  matches: AiRouteMatch[];
  sourceId?: ID;
  /** Trả lời bằng kiến thức chung (không dựa trên tài liệu) — người dùng đã xác nhận tốn lượt */
  generalKnowledge: boolean;
  /** Câu trả lời Markdown do mock soạn theo nguồn đã chọn */
  answer: string;
  citations: AiCitation[];
  /** Câu hỏi gợi mở cho chế độ Socratic */
  socraticHints: string[];
  /** Câu hỏi tiếp nối gợi ý sau khi trả lời */
  followUpQuestions: string[];
  reason: string;
}

/** Mục cache ngữ nghĩa dùng chung — người sau dùng lại miễn phí */
export interface AiCacheEntry {
  id: ID;
  /** Khoá chuẩn hoá: hash(câu hỏi chuẩn hoá + phạm vi + chế độ) */
  cacheKey: string;
  question: string;
  answer: string;
  origin: AiAnswerOrigin;
  citations: AiCitation[];
  courseId?: ID;
  documentId?: ID;
  hitCount: number;
  tokensSaved: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/** Chủ đề diễn đàn dùng làm kênh trả lời miễn phí */
export interface AiForumThread {
  id: ID;
  title: string;
  question: string;
  answerPreview: string;
  courseId: ID;
  courseName: string;
  answerCount: number;
  hasAcceptedAnswer: boolean;
  verifiedByTeacher: boolean;
  votes: number;
  bestAnswerAuthor: string;
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  createdAt: ISODateString;
}

/** Đoạn văn bản trong kho truy xuất (giáo trình, video, nội dung bài giảng, ghi chú cá nhân) */
export interface AiCorpusChunk {
  id: ID;
  kind: AiRouteMatch['kind'];
  documentId: ID;
  documentTitle: string;
  courseId: ID;
  courseName: string;
  chapterId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  text: string;
  /** Từ khoá giúp điểm truy xuất ổn định trong bản mock */
  keywords: string[];
  fromSharedCache: boolean;
}

/* --------------------------- Phản hồi & chuyển giảng viên --------------------------- */

export type FeedbackReason = 'wrong' | 'incomplete' | 'unclear' | 'outdated' | 'other';

export interface AnswerFeedback {
  messageId: ID;
  feedback: 'like' | 'dislike' | null;
  reason?: FeedbackReason;
  comment?: string;
}

export type ReportReason = 'wrong-answer' | 'unsafe' | 'irrelevant' | 'outdated' | 'other';

export interface AnswerReport {
  messageId: ID;
  reason: ReportReason;
  comment?: string;
}

/** Phiếu chuyển câu hỏi cho giảng viên (hiển thị ở hộp thư GV, mốc 7) */
export interface EscalationTicket {
  id: ID;
  studentId: ID;
  studentName: string;
  courseId: ID;
  courseName: string;
  question: string;
  aiAttempt?: string;
  contextDocumentId?: ID;
  contextDocumentTitle?: string;
  contextPage?: number;
  contextTimeSeconds?: number;
  conversationId?: ID;
  status: 'new' | 'answered' | 'promoted-to-faq' | 'closed';
  priority: 'low' | 'normal' | 'high';
  createdAt: ISODateString;
}

export type EscalationReason = 'no-context' | 'unsure' | 'wrong-answer' | 'other';

export interface EscalatePayload {
  question: string;
  conversationId?: ID;
  messageId?: ID;
  courseId: ID;
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  reason: EscalationReason;
  note?: string;
}

/* --------------------------- Ngữ cảnh & đầu vào đặc biệt --------------------------- */

/** Ngữ cảnh trang hiện tại truyền cho AI (tài liệu/video + vị trí đang xem) */
export interface AdvisorContext {
  documentId?: ID;
  documentTitle?: string;
  documentKind?: 'document' | 'video';
  pageNumber?: number;
  timeSeconds?: number;
  selectedText?: string;
  courseId?: ID;
  courseName?: string;
}

/** Yêu cầu giải thích code (chế độ "Giải thích code") */
export interface CodeExplainInput {
  code: string;
  language: string;
  question?: string;
}

/** Hội thoại rút gọn dùng cho widget nổi (nhớ hội thoại đang dùng) */
export interface AdvisorWidgetState {
  open: boolean;
  expanded: boolean;
  conversationId?: ID;
}

/* --------------------------- Bí danh theo tên đặc tả --------------------------- */

/** Tên gọi trong đặc tả mốc 3 (cùng một kiểu dữ liệu với mốc 1) */
export type Conversation = AiConversation;
export type ConversationDetail = AiConversationDetail;
export type ChatMessage = AiMessage;
export type ChatMode = AiChatMode;
export type ChatScope = AiScopeConfig;
export type Citation = AiCitation;
export type AnswerSource = AiAnswerOrigin;
export type SimilarQuestionQuery = {
  question: string;
  mode?: AiChatMode;
  scope?: AiScopeConfig;
  courseId?: ID;
};
