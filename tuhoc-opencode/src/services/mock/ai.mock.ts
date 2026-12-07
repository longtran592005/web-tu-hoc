import { createId } from '@/lib/id';
import { AppError } from '@/lib/errors';
import {
  AI_INPUT_MAX_CHARS,
  AI_MOCK_PRICING,
  AI_STREAM,
  CODE_JUDGE,
  SIMILAR_QUESTIONS_LIMIT,
} from '@/lib/constants';
import { createQuotaState, quotaDateString } from '@/lib/ai-quota';
import { can } from '@/lib/permissions';
import { clampQuestion, normalizeQuestion, questionCacheKey } from '@/lib/ai-questions';
import { hasValidCitation, requiresCitation } from '@/lib/ai-citations';
import { guardExplanation } from '@/lib/explain-guard';
import { db, resetMockDb } from './db';
import { MOCK_LATENCY, matchKeyword, mockDelay } from './mock-utils';
import { mockChapterSummaries, mockDocumentChunks } from './data/documents';
import {
  mockAiConfig,
  mockAiQuota,
  mockAiSavingTip,
  mockAiSuggestions,
  mockFaqEntries,
  mockQuotaByRole,
  mockSimilarQuestions,
} from './data/ai';
import { mockCorpusChunks, courseNameOf } from './data/ai-corpus';
import { buildCareerAdvisorSummary } from './career.mock';
import { runRouter } from './ai-router';
import {
  clearAllAiSnapshots,
  clearAiRuntimeConfig,
  isAiPersistenceEnabled,
  loadAiRuntimeConfig,
  loadAiSharedSnapshot,
  loadAiSnapshot,
  saveAiRuntimeConfig,
  saveAiSharedSnapshot,
  saveAiSnapshot,
  type PersistedAiSnapshot,
} from './persistence';
import { appendAuditLog } from '@/lib/audit-log';
import type {
  AdvisorQuickSuggestion,
  AiGenerationRequest,
  AiGenerationResult,
  AiSavingTip,
  AiService,
  AnswerInboxPayload,
  ConversationQuery,
  CreateConversationPayload,
  FaqQuery,
  SimilarQuestionOptions,
  UpdateConversationPayload,
} from '../ai.service';
import type {
  AdvisorContext,
  AiCacheEntry,
  AiChatMode,
  AiCitation,
  AiConfig,
  AiConversation,
  AiConversationDetail,
  AiFeedbackPayload,
  AiMessage,
  AppNotification,
  AiQuota,
  AiRouteDecision,
  AiSuggestion,
  AiUsageLog,
  EscalateToTeacherPayload,
  EscalationTicket,
  FaqEntry,
  AiForumThread,
  ID,
  QuotaState,
  ReportAnswerPayload,
  SendAiMessagePayload,
  SimilarQuestion,
  TeacherInboxItem,
  UpdateAiConfigPayload,
  UserRole,
} from '@/types';

/* ============================ TIỆN ÍCH TƯƠNG ĐỒNG (mốc 1) ============================ */

/** Tách câu thành tập từ có nghĩa (bỏ từ dừng tiếng Việt phổ biến) */
const STOP_WORDS = new Set([
  'và', 'của', 'là', 'cho', 'có', 'thì', 'một', 'những', 'các', 'khi', 'nào', 'sao', 'vì', 'hay', 'thế', 'em',
  'ạ', 'được', 'trong', 'để', 'không', 'với', 'the', 'a', 'an', 'of', 'to', 'is', 'why', 'how', 'what',
]);

function tokenize(value: string): Set<string> {
  return new Set(
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word)),
  );
}

/** Độ tương đồng Jaccard giữa hai câu (0-1) */
function similarityScore(a: string, b: string): number {
  const left = tokenize(a);
  const right = tokenize(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  left.forEach((word) => {
    if (right.has(word)) shared += 1;
  });
  const union = left.size + right.size - shared;
  return union === 0 ? 0 : shared / union;
}

/* ============================ TRẠNG THÁI & LƯU BỀN (mốc 3, mục 0) ============================ */

/** Tài khoản đã nạp dữ liệu bền vào `db` (tránh nạp lại nhiều lần) */
let hydratedUserId: string | null = null;
/** Ngày quota đang áp dụng (yyyy-MM-dd giờ Việt Nam) */
let quotaDate = quotaDateString();
/** Cấu hình AI dùng chung đã nạp từ kho bền chưa (mốc 7a) */
let configHydrated = false;
/** FAQ + hộp thư giảng viên dùng chung đã nạp từ kho bền chưa (mốc 7b.1) */
let sharedAiHydrated = false;

/* ============================ CẤU HÌNH AI ĐỘNG (mốc 7a) ============================ */

/**
 * **Cấu hình AI hiện hành** — mock đọc từ `db.aiConfig` (được admin chỉnh động và
 * đồng bộ với kho bền dùng chung). Mọi ngưỡng phân luồng/quota/model đều đi qua
 * hàm này nên đổi cấu hình sẽ đổi hành vi router NGAY LẬP TỨC.
 */
function activeAiConfig(): AiConfig {
  return db.aiConfig ?? mockAiConfig;
}

/** Kiểm tra cấu trúc tối thiểu của cấu hình bền (phòng snapshot cũ/hỏng) */
function isAiConfigShape(value: unknown): value is AiConfig {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AiConfig>;
  return (
    typeof candidate.cacheSimilarityThreshold === 'number' &&
    typeof candidate.documentRetrievalThreshold === 'number' &&
    typeof candidate.enabled === 'boolean' &&
    typeof candidate.models === 'object'
  );
}

/** Nạp cấu hình bền vào db (gọi ở đầu mọi thao tác đọc/ghi cấu hình) */
function ensureConfigHydrated(): void {
  if (!isAiPersistenceEnabled() || configHydrated) return;
  const stored = loadAiRuntimeConfig();
  if (isAiConfigShape(stored)) {
    db.aiConfig = stored;
  }
  configHydrated = true;
}

/** Lưu cấu hình hiện hành xuống kho bền dùng chung */
function persistConfig(): void {
  if (!isAiPersistenceEnabled()) return;
  saveAiRuntimeConfig(activeAiConfig());
}

/** Kiểm tra quyền chỉnh cấu hình (chỉ admin có `ai:configure`) */
function assertCanConfigureAi(): void {
  if (!can(currentRole(), 'ai:configure')) {
    throw AppError.forbidden('Chỉ admin được chỉnh cấu hình AI.');
  }
}

/** Ghi cấu hình mới (validate ngưỡng + quota trước khi áp dụng) */
function applyConfigPatch(payload: UpdateAiConfigPayload): AiConfig {
  const config: AiConfig = {
    ...activeAiConfig(),
    ...payload,
    models: { ...activeAiConfig().models, ...(payload.models ?? {}) },
    routing: { ...activeAiConfig().routing, ...(payload.routing ?? {}) },
    features: { ...activeAiConfig().features, ...(payload.features ?? {}) },
    defaultQuotaByRole: { ...activeAiConfig().defaultQuotaByRole, ...(payload.defaultQuotaByRole ?? {}) },
  };

  if (config.enabled === false) {
    throw AppError.validation('Không được tắt hoàn toàn AI qua cấu hình — hãy dùng tính năng riêng.');
  }
  [config.cacheSimilarityThreshold, config.documentRetrievalThreshold, config.faqSimilarityThreshold, config.forumSimilarityThreshold].forEach(
    (threshold) => {
      if (threshold < 0 || threshold > 1) throw AppError.validation('Ngưỡng tương đồng phải nằm trong khoảng 0–1.');
    },
  );
  (['student', 'teacher', 'admin'] as const).forEach((role) => {
    const limit = config.defaultQuotaByRole[role];
    if (!Number.isFinite(limit) || limit < 1 || limit > 5_000) {
      throw AppError.validation(`Quota mỗi ngày của vai trò ${role} phải là số nguyên dương (1–5000).`);
    }
  });

  config.updatedAt = new Date().toISOString();
  db.aiConfig = config;
  persistConfig();
  return config;
}

function currentUser() {
  return db.users.find((item) => item.id === db.currentUserId) ?? db.users[0]!;
}

function currentRole(): UserRole {
  return currentUser().role;
}

function baseQuota(): AiQuota {
  const roleQuota = mockQuotaByRole[currentRole()] ?? mockAiQuota;
  const config = activeAiConfig();
  return {
    ...roleQuota,
    /* Mốc 7a: quota mặc định theo vai trò đọc từ cấu hình AI (admin chỉnh được) */
    dailyLimit: config.defaultQuotaByRole[currentRole()] ?? roleQuota.dailyLimit,
  };
}

function conversationIdsOf(userId: string): Set<string> {
  return new Set(db.conversations.filter((conversation) => conversation.userId === userId).map((item) => item.id));
}

function buildSnapshotFor(userId: string): PersistedAiSnapshot {
  const ids = conversationIdsOf(userId);
  return {
    version: 1,
    userId,
    quotaDate,
    aiCreditUsage: db.aiCreditUsage,
    aiSavedToday: db.aiSavedToday,
    conversations: db.conversations.filter((conversation) => conversation.userId === userId),
    messages: db.messages.filter((message) => ids.has(message.conversationId)),
    cacheEntries: db.aiCache,
    escalations: db.aiEscalations.filter((ticket) => ticket.studentId === userId),
    usageLogs: db.aiUsageLogs.filter((log) => log.userId === userId),
    savedAt: new Date().toISOString(),
  };
}

function persistFor(userId: string): void {
  if (!isAiPersistenceEnabled()) return;
  saveAiSnapshot(buildSnapshotFor(userId));
}

/** Lưu trạng thái AI của người dùng đang đăng nhập xuống localStorage (chế độ mock) */
function persist(): void {
  persistFor(db.currentUserId);
}

/**
 * Nạp FAQ + hộp thư hỏi đáp DÙNG CHUNG (mốc 7b.1) — một lần cho mỗi lần tải trang.
 * Nhờ vậy câu giảng viên lưu vào FAQ vẫn dùng được sau khi sinh viên đăng nhập lại.
 */
function hydrateSharedAiState(): void {
  if (sharedAiHydrated) return;
  sharedAiHydrated = true;
  const shared = loadAiSharedSnapshot();
  if (!shared) return;
  mockFaqEntries.length = 0;
  mockFaqEntries.push(...shared.faqEntries);
  if (shared.teacherInbox.length > 0) db.teacherInbox = shared.teacherInbox;
}

/** Ghi FAQ + hộp thư dùng chung xuống localStorage (chế độ mock) */
function persistSharedAi(): void {
  if (!isAiPersistenceEnabled()) return;
  saveAiSharedSnapshot({ faqEntries: [...mockFaqEntries], teacherInbox: db.teacherInbox });
}

/**
 * Nạp dữ liệu AI đã lưu cho người dùng hiện tại.
 * Gọi ở đầu mọi thao tác đọc/ghi để hội thoại và quota sống qua lần tải lại trang.
 */
function ensureHydrated(): void {
  if (!isAiPersistenceEnabled()) return;
  hydrateSharedAiState();
  const userId = db.currentUserId;
  if (hydratedUserId === userId) return;
  if (hydratedUserId) persistFor(hydratedUserId);

  const snapshot = loadAiSnapshot(userId);
  hydratedUserId = userId;
  if (!snapshot) {
    persistFor(userId);
    return;
  }

  quotaDate = snapshot.quotaDate;
  db.aiCreditUsage = snapshot.aiCreditUsage;
  db.aiSavedToday = snapshot.aiSavedToday;
  db.conversations = [
    ...db.conversations.filter((conversation) => conversation.userId !== userId),
    ...snapshot.conversations,
  ];
  const loadedIds = new Set(snapshot.conversations.map((conversation) => conversation.id));
  db.messages = [...db.messages.filter((message) => !loadedIds.has(message.conversationId)), ...snapshot.messages];
  if (snapshot.cacheEntries.length > 0) db.aiCache = snapshot.cacheEntries;
  db.aiEscalations = [
    ...db.aiEscalations.filter((ticket) => ticket.studentId !== userId),
    ...snapshot.escalations,
  ];
  db.aiUsageLogs = [...db.aiUsageLogs.filter((log) => log.userId !== userId), ...snapshot.usageLogs];
  ensureQuotaDay();
}

/** Qua nửa đêm giờ Việt Nam thì quota tự làm mới (mục 7) */
function ensureQuotaDay(): void {
  const today = quotaDateString();
  if (quotaDate === today) return;
  quotaDate = today;
  db.aiCreditUsage = 0;
  db.aiSavedToday = 0;
  persist();
}

function buildQuotaState(): QuotaState {
  const quota = baseQuota();
  const usedToday = Math.min(quota.dailyLimit, quota.usedToday + db.aiCreditUsage);
  return createQuotaState({
    userId: db.currentUserId,
    role: currentRole(),
    dailyLimit: quota.dailyLimit,
    usedToday,
    bonusFromBadges: quota.bonusFromBadges,
    savedToday: quota.savedToday + db.aiSavedToday,
  });
}

/* ============================ ƯỚC TÍNH TOKEN & CHI PHÍ ============================ */

/** Ước tính token (~4 ký tự / token) để dựng AiUsageLog và báo cáo chi phí */
function estimateTokens(...texts: string[]): number {
  const chars = texts.join(' ').length;
  return Math.max(1, Math.round(chars / 4));
}

function costFor(model: string, tokens: number): number {
  const price = (AI_MOCK_PRICING as Record<string, number>)[model] ?? 0;
  return Number(((tokens / 1000) * price).toFixed(6));
}

function usageLog(input: {
  origin: AiUsageLog['origin'];
  model: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  cacheHit: boolean;
  courseId?: string;
  courseName?: string;
  conversationId?: string;
  feature?: AiUsageLog['feature'];
}): AiUsageLog {
  const totalTokens = input.promptTokens + input.completionTokens;
  return {
    id: createId('ailog'),
    userId: db.currentUserId,
    userName: currentUser().fullName,
    role: currentRole(),
    courseId: input.courseId,
    courseName: input.courseName,
    conversationId: input.conversationId,
    origin: input.origin,
    model: input.model,
    promptTokens: input.promptTokens,
    completionTokens: input.completionTokens,
    totalTokens,
    costUsd: costFor(input.model, totalTokens),
    latencyMs: input.latencyMs,
    cacheHit: input.cacheHit,
    createdAt: new Date().toISOString(),
    feature: input.feature ?? 'chat',
  };
}

/* ============================ HỘI THOẠI ============================ */

function draftTitleFrom(content: string): string {
  const firstLine = content.replace(/\s+/g, ' ').trim();
  return firstLine.length > 48 ? `${firstLine.slice(0, 47)}…` : firstLine || 'Cuộc trò chuyện mới';
}

function contextFromPayload(payload: SendAiMessagePayload): AdvisorContext | undefined {
  if (!payload.contextDocumentId && !payload.contextSelectedText) return undefined;
  const document = payload.contextDocumentId
    ? db.documents.find((item) => item.id === payload.contextDocumentId)
    : undefined;
  return {
    documentId: payload.contextDocumentId,
    documentTitle: document?.title,
    documentKind: document && (document.resourceType === 'youtube' || document.resourceType === 'video') ? 'video' : 'document',
    pageNumber: payload.contextPage,
    timeSeconds: payload.contextTimeSeconds,
    selectedText: payload.contextSelectedText,
    courseId: document?.courseId,
    courseName: document?.courseName,
  };
}

function resolveConversation(payload: SendAiMessagePayload, scope: AiConversation['scope']): AiConversation {
  const existing = payload.conversationId
    ? db.conversations.find((item) => item.id === payload.conversationId)
    : undefined;

  if (existing) {
    if (existing.userId !== db.currentUserId) throw AppError.forbidden('Bạn không có quyền với hội thoại này.');
    existing.mode = payload.mode ?? existing.mode;
    existing.scope = scope;
    return existing;
  }

  const document = payload.contextDocumentId
    ? db.documents.find((item) => item.id === payload.contextDocumentId)
    : undefined;
  const conversation: AiConversation = {
    id: createId('conv'),
    userId: db.currentUserId,
    title: draftTitleFrom(payload.content),
    mode: payload.mode ?? 'rag',
    scope,
    courseId: document?.courseId ?? scope.courseId,
    courseName: document?.courseName ?? (scope.courseId ? courseNameOf(scope.courseId) : undefined),
    documentId: payload.contextDocumentId,
    documentTitle: document?.title,
    messageCount: 0,
    pinned: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastMessagePreview: '',
    quotaUsed: 0,
    tokensUsed: 0,
    estimatedCostUsd: 0,
    tags: [],
  };
  db.conversations.unshift(conversation);
  return conversation;
}

/* ============================ LUỒNG XỬ LÝ MỘT LƯỢT HỎI ============================ */

interface Exchange {
  conversation: AiConversation;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
  decision: AiRouteDecision;
  /** Nội dung cuối cùng (streaming sẽ bơm dần vào tin nhắn) */
  finalContent: string;
}

/**
 * Mốc 5 (mục 6): **gợi ý bài luyện code liên quan** tới nguồn vừa trích dẫn.
 *
 * Suy ra môn/chương từ `chunkId` (kho tri thức) hoặc `documentId`, ưu tiên bài cùng
 * chương rồi mới tới bài cùng môn. Hàm thuần theo dữ liệu mock, KHÔNG gọi AI nên
 * không tốn lượt nào.
 */
function codePracticeLinksFor(
  citations: AiCitation[],
): Array<{ problemId: ID; title: string; courseShortName: string }> | undefined {
  if (citations.length === 0) return undefined;

  const chunkById = new Map(mockCorpusChunks.map((chunk) => [chunk.id, chunk]));
  const courseIds = new Set<ID>();
  const chapterIds = new Set<ID>();

  citations.forEach((citation) => {
    const chunk = citation.chunkId ? chunkById.get(citation.chunkId) : undefined;
    if (chunk) {
      courseIds.add(chunk.courseId);
      if (chunk.chapterId) chapterIds.add(chunk.chapterId);
      return;
    }
    if (!citation.documentId) return;
    db.documents
      .filter((document) => document.id === citation.documentId)
      .forEach((document) => {
        courseIds.add(document.courseId);
        if (document.chapterId) chapterIds.add(document.chapterId);
      });
  });

  const sameChapter = db.codeProblems.filter((problem) => problem.chapterId && chapterIds.has(problem.chapterId));
  const sameCourse = db.codeProblems.filter(
    (problem) => courseIds.has(problem.courseId) && !sameChapter.some((item) => item.id === problem.id),
  );

  const picked = [...sameChapter, ...sameCourse].slice(0, 3);
  return picked.length > 0
    ? picked.map((problem) => ({ problemId: problem.id, title: problem.title, courseShortName: problem.courseShortName }))
    : undefined;
}

/** Soạn câu trả lời "chỉ trích đoạn tài liệu" khi đã hết lượt AI (mục 7) */
function retrievalOnlyAnswer(decision: AiRouteDecision): {
  answer: string;
  citations: AiRouteDecision['citations'];
} {
  if (decision.matches.length === 0) {
    return {
      answer:
        'Bạn đã dùng hết lượt AI hôm nay. Mình **không gọi model** mà chỉ tìm trong tài liệu: hiện chưa có đoạn nào thật sự khớp. Bạn thử diễn đạt lại câu hỏi, xem FAQ/câu trả lời có sẵn, hoặc đăng lên diễn đàn nhé.',
      citations: [],
    };
  }
  const bullets = decision.matches.map((match, index) => `- ${match.text} [${index + 1}]`);
  return {
    answer: [
      'Bạn đã dùng hết lượt AI hôm nay nên mình **chỉ liệt kê các đoạn tài liệu liên quan** (miễn phí, chưa qua model):',
      '',
      ...bullets,
      '',
      'Bạn đọc các đoạn trên rồi hỏi lại vào ngày mai, hoặc dùng FAQ/câu trả lời có sẵn và diễn đàn (vẫn miễn phí).',
    ].join('\n'),
    citations: decision.citations,
  };
}

function runExchange(payload: SendAiMessagePayload, options: { streaming?: boolean } = {}): Exchange {
  ensureHydrated();
  ensureQuotaDay();
  ensureConfigHydrated();

  const config = activeAiConfig();
  if (!config.enabled) {
    throw AppError.validation('AI cố vấn đã bị tắt bởi cấu hình hệ thống (mốc 7).');
  }
  const scope: AiConversation['scope'] = payload.scope ?? { scope: 'all', semanticEnabled: true };
  const mode: AiChatMode = payload.mode ?? 'rag';
  if (mode === 'code-explain' && !config.features.codeExplain) {
    throw AppError.validation("Chức năng 'Giải thích code' đang bị tắt trong cấu hình AI (mốc 7).");
  }
  if (mode === 'career-advice' && !config.features.careerAdvice) {
    throw AppError.validation("Chức năng 'Cố vấn nghề nghiệp' đang bị tắt trong cấu hình AI (mốc 7).");
  }
  const content = clampQuestion(payload.content, config.maxInputCharacters ?? AI_INPUT_MAX_CHARS);
  if (!content) throw AppError.validation('Nội dung câu hỏi không được để trống.');

  const conversation = resolveConversation(payload, scope);

  const userMessage: AiMessage = {
    id: createId('msg'),
    conversationId: conversation.id,
    role: 'user',
    content,
    createdAt: new Date().toISOString(),
    status: 'done',
    billed: false,
    attachments: payload.codeBlock
      ? [{ id: createId('att'), kind: 'code', label: `Đoạn mã ${payload.codeBlock.language}`, code: payload.codeBlock.code, language: payload.codeBlock.language }]
      : undefined,
  };
  db.messages.push(userMessage);

  const socraticTurns = db.messages.filter(
    (message) => message.conversationId === conversation.id && message.role === 'assistant' && (message.socraticHints?.length ?? 0) > 0,
  ).length;

  const quotaBefore = buildQuotaState();

  const decision = runRouter({
    question: content,
    mode,
    scope,
    config,
    /* Mốc 7a: từng kênh miễn phí có thể bị TẮT bằng cấu hình (routing.*) */
    faq: config.routing.faqFirst ? mockFaqEntries : [],
    cache: config.routing.cacheFirst ? db.aiCache : [],
    forum: config.routing.forumFallback ? routerForumThreads() : [],
    corpus: mockCorpusChunks,
    context: contextFromPayload(payload),
    /* Chấp nhận kiến thức chung cũng phải qua cấu hình (routing.allowGeneralKnowledge) */
    allowGeneralKnowledge: payload.allowGeneralKnowledge && config.routing.allowGeneralKnowledge,
    socraticTurns: mode === 'socratic' ? socraticTurns : undefined,
  });

  let origin = decision.origin;
  let originDetail = decision.reason;
  let answer = decision.answer;
  let citations = decision.citations;
  let billed = decision.billed;
  let modelUsed = decision.model;
  let step = decision.step;

  // Mốc 4 (mục 6): chế độ "Tư vấn lộ trình và nghề nghiệp" đọc **dữ liệu thật** của
  // người học (khảo sát, mức thành thạo, lộ trình đang học) thay vì dữ liệu giả riêng.
  // Chỉ bản tóm tắt gọn bên dưới được gửi kèm câu trả lời.
  if (mode === 'career-advice') {
    const careerSummary = buildCareerAdvisorSummary();
    answer = `${answer}\n\n---\n**Dữ liệu học tập thật dùng để tư vấn (mốc 4)**\n${careerSummary}`;
    originDetail = `${originDetail} · Kèm bản tóm tắt hồ sơ nghề nghiệp thật (mức thành thạo + lộ trình).`;
  }

  // Mốc 5 (mục 4): chế độ "Giải thích code" của cố vấn dùng CHUNG chính sách đầu ra với
  // "AI giải thích lỗi" — chỉ chỉ ra lỗi và hướng sửa, không viết lại bài hoàn chỉnh.
  if (mode === 'code-explain' || payload.codeBlock) {
    const guarded = guardExplanation(answer, { maxCodeLines: CODE_JUDGE.explainMaxAnswerLines });
    if (guarded.refusedFullSolution) {
      answer = guarded.text;
      originDetail = `${originDetail} · Đã lược bỏ đoạn mã đầy đủ theo chính sách (mốc 5).`;
    }
  }

  // Hết lượt: không gọi model, chỉ trả về các đoạn tài liệu (miễn phí).
  if (billed && quotaBefore.remaining <= 0) {
    const fallback = retrievalOnlyAnswer(decision);
    origin = 'document-retrieval';
    originDetail = 'Bạn đã hết lượt AI hôm nay — chỉ trả về đoạn tài liệu liên quan (miễn phí).';
    answer = fallback.answer;
    citations = fallback.citations;
    billed = false;
    modelUsed = 'n/a';
    step = 'retrieval';
  }

  // Quy tắc bắt buộc trích dẫn (mục 4): câu trả lời dựa trên tài liệu phải có nguồn hợp lệ.
  if (billed && requiresCitation(origin) && !hasValidCitation(answer, citations)) {
    originDetail = `${originDetail} ⚠️ Câu trả lời thiếu trích dẫn hợp lệ — hãy kiểm chứng lại với giảng viên.`;
  }

  // Mốc 5 (mục 6): gợi ý bài luyện code cùng chương với nguồn vừa trích dẫn.
  const practiceLinks = codePracticeLinksFor(citations);

  const promptTokens = estimateTokens(content, payload.contextSelectedText ?? '', payload.codeBlock?.code ?? '');
  const completionTokens = billed ? estimateTokens(answer) : 0;
  const latencyMs = billed
    ? Math.min(4_200, 700 + Math.round(answer.length * 1.4))
    : origin === 'document-retrieval'
      ? 220
      : 80;
  const cost = billed ? costFor(modelUsed, promptTokens + completionTokens) : 0;

  const assistantMessage: AiMessage = {
    id: createId('msg'),
    conversationId: conversation.id,
    role: 'assistant',
    content: options.streaming ? '' : answer,
    createdAt: new Date().toISOString(),
    status: options.streaming ? 'streaming' : 'done',
    origin,
    originDetail,
    citations: citations.length > 0 ? citations : undefined,
    tokensUsed: billed ? promptTokens + completionTokens : 0,
    latencyMs,
    estimatedCostUsd: cost,
    modelUsed: billed ? modelUsed : origin === 'cache' ? 'cache' : 'n/a',
    billed,
    feedback: null,
    followUpQuestions: decision.followUpQuestions.length > 0 ? decision.followUpQuestions : undefined,
    socraticHints: decision.socraticHints.length > 0 ? decision.socraticHints : undefined,
    practiceLinks,
  };
  db.messages.push(assistantMessage);

  // Cập nhật hội thoại
  conversation.messageCount += 2;
  conversation.updatedAt = new Date().toISOString();
  conversation.lastMessagePreview = (options.streaming ? answer : assistantMessage.content).slice(0, 140);
  if (billed) {
    db.aiCreditUsage += 1;
    conversation.quotaUsed += 1;
    conversation.tokensUsed += promptTokens + completionTokens;
    conversation.estimatedCostUsd = Number((conversation.estimatedCostUsd + cost).toFixed(6));
  }
  if (conversation.title === 'Cuộc trò chuyện mới' || conversation.messageCount === 2) {
    conversation.title = draftTitleFrom(content);
  }

  // Nhật ký sử dụng (mốc 7) — ghi cho mọi lượt, kể cả lượt miễn phí.
  db.aiUsageLogs.push(
    usageLog({
      origin,
      model: billed ? modelUsed : 'n/a',
      promptTokens: billed ? promptTokens : 0,
      completionTokens: billed ? completionTokens : 0,
      latencyMs,
      cacheHit: !billed,
      courseId: conversation.courseId,
      courseName: conversation.courseName,
      conversationId: conversation.id,
    }),
  );

  if (billed) {
    // Ghi kết quả mới vào cache dùng chung (bước 7 của đường ống).
    const entry: AiCacheEntry = {
      id: createId('cache'),
      cacheKey: questionCacheKey({
        question: content,
        mode,
        scope: scope.scope,
        courseId: conversation.courseId,
        documentId: conversation.documentId,
      }),
      question: content,
      answer,
      origin,
      citations,
      courseId: conversation.courseId,
      documentId: conversation.documentId,
      hitCount: 0,
      tokensSaved: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.aiCache.push(entry);
  } else {
    // Lượt miễn phí được tính vào "tiết kiệm hôm nay" và tăng lượt dùng của nguồn.
    db.aiSavedToday += 1;
    if (decision.sourceId && (step === 'cache' || step === 'faq')) {
      const cached = db.aiCache.find((item) => item.id === decision.sourceId);
      if (cached) {
        cached.hitCount += 1;
        cached.tokensSaved += Math.round(mockAiSavingTip.savedTokensThisWeek / Math.max(1, mockAiSavingTip.cacheHitRate * 100));
      }
    }
  }

  persist();

  return { conversation, userMessage, assistantMessage, decision, finalContent: answer };
}

/* ============================ STREAMING GIẢ LẬP ============================ */

/** Chia nội dung thành các gói token theo số từ để phát dần */
function tokenChunks(text: string): string[] {
  const parts = text.split(/(\s+)/);
  const chunks: string[] = [];
  let buffer = '';
  let words = 0;
  parts.forEach((part) => {
    buffer += part;
    if (/\S/.test(part)) {
      words += 1;
      if (words >= AI_STREAM.chunkWords) {
        chunks.push(buffer);
        buffer = '';
        words = 0;
      }
    }
  });
  if (buffer) chunks.push(buffer);
  return chunks;
}

/* ============================ SERVICE ============================ */

export const mockAiService: AiService = {
  async getQuota(): Promise<AiQuota> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    ensureQuotaDay();
    const quota = baseQuota();
    const state = buildQuotaState();
    return {
      ...quota,
      userId: db.currentUserId,
      role: currentRole(),
      usedToday: state.usedToday,
      remaining: state.remaining,
      savedToday: state.savedToday,
      freeChannelsAvailable: {
        faq: Math.max(quota.freeChannelsAvailable.faq, mockFaqEntries.length),
        cache: Math.max(quota.freeChannelsAvailable.cache, db.aiCache.length),
        forum: Math.max(quota.freeChannelsAvailable.forum, db.aiForum.length),
      },
    };
  },

  async getQuotaState(): Promise<QuotaState> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    ensureQuotaDay();
    return buildQuotaState();
  },

  async getConfig(): Promise<AiConfig> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureConfigHydrated();
    /* Trả bản sao để caller không sửa được trực tiếp db */
    return {
      ...activeAiConfig(),
      defaultQuotaByRole: { ...activeAiConfig().defaultQuotaByRole },
      models: { ...activeAiConfig().models },
      routing: { ...activeAiConfig().routing },
      features: { ...activeAiConfig().features },
    };
  },

  /** Mốc 7a: admin chỉnh cấu hình AI — đổi ngay hành vi router/quota */
  async updateConfig(payload: UpdateAiConfigPayload): Promise<AiConfig> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureConfigHydrated();
    assertCanConfigureAi();
    return applyConfigPatch(payload);
  },

  async getSuggestions(limit = 6): Promise<AiSuggestion[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return [...mockAiSuggestions].sort((a, b) => a.priority - b.priority).slice(0, Math.max(1, limit));
  },

  async getSavingTip(): Promise<AiSavingTip> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    return {
      ...mockAiSavingTip,
      savedTokensThisWeek: mockAiSavingTip.savedTokensThisWeek + db.aiSavedToday * 620,
      savedUsdThisWeek: Number((mockAiSavingTip.savedUsdThisWeek + db.aiSavedToday * 0.004).toFixed(3)),
    };
  },

  async getFaqEntries(query?: FaqQuery): Promise<FaqEntry[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    let items = [...mockFaqEntries];
    if (query?.courseId) items = items.filter((entry) => entry.courseId === query.courseId);
    if (query?.search) {
      items = items.filter((entry) => matchKeyword(`${entry.question} ${entry.answer}`, query.search));
    }
    return items.sort((a, b) => b.hitCount - a.hitCount);
  },

  async listCacheEntries(courseId?: ID): Promise<AiCacheEntry[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const items = courseId ? db.aiCache.filter((entry) => entry.courseId === courseId) : db.aiCache;
    return [...items].sort((a, b) => b.hitCount - a.hitCount);
  },

  async listForumThreads(courseId?: ID) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const items = courseId ? db.aiForum.filter((thread) => thread.courseId === courseId) : db.aiForum;
    return [...items].sort((a, b) => b.votes - a.votes);
  },

  async findSimilarQuestions(question: string, options?: SimilarQuestionOptions): Promise<SimilarQuestion[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const trimmed = question.trim();
    if (!trimmed) return [];
    const limit = options?.limit ?? SIMILAR_QUESTIONS_LIMIT;

    const seeded = mockSimilarQuestions.map((item) => {
      // Kết hợp điểm gợi ý sẵn có với độ trùng từ khoá thực tế của người dùng
      const overlap = similarityScore(trimmed, `${item.question} ${item.answerPreview}`);
      const blended = Number((overlap * 0.7 + item.similarity * 0.3).toFixed(3));
      return { ...item, similarity: blended };
    });

    const dynamic: SimilarQuestion[] = [
      ...mockFaqEntries.map<SimilarQuestion>((entry) => ({
        id: `sim_${entry.id}`,
        question: entry.question,
        answerPreview: entry.answer,
        source: 'faq-teacher',
        similarity: similarityScore(trimmed, entry.question),
        verifiedByTeacher: true,
        createdAt: entry.createdAt,
      })),
      ...db.aiCache.map<SimilarQuestion>((entry) => ({
        id: `sim_${entry.id}`,
        question: entry.question,
        answerPreview: entry.answer.replace(/\[(\d+)\]/g, '').trim(),
        source: 'cache',
        documentId: entry.documentId,
        timeSeconds: entry.citations[0]?.timeSeconds,
        pageNumber: entry.citations[0]?.pageNumber,
        similarity: similarityScore(trimmed, entry.question),
        createdAt: entry.createdAt,
      })),
      ...db.aiForum.map<SimilarQuestion>((thread) => ({
        id: `sim_${thread.id}`,
        question: thread.question,
        answerPreview: thread.answerPreview,
        source: 'forum',
        documentId: thread.documentId,
        pageNumber: thread.pageNumber,
        timeSeconds: thread.timeSeconds,
        similarity: similarityScore(trimmed, thread.question),
        answerCount: thread.answerCount,
        verifiedByTeacher: thread.verifiedByTeacher,
        createdAt: thread.createdAt,
      })),
    ];

    const seen = new Set<string>();
    return [...dynamic, ...seeded]
      .filter((item) => {
        if (item.similarity < 0.2) return false;
        const key = normalizeQuestion(item.question);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);
  },

  async findQuickSuggestions(question: string, options?: SimilarQuestionOptions): Promise<AdvisorQuickSuggestion[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const trimmed = question.trim();
    if (trimmed.length < 4) return [];
    const courseId = options?.courseId ?? options?.scope?.courseId;

    const candidates: AdvisorQuickSuggestion[] = [
      ...mockFaqEntries
        .filter((entry) => !courseId || entry.courseId === courseId)
        .map((entry) => ({
          id: `qs_${entry.id}`,
          kind: 'faq' as const,
          question: entry.question,
          preview: entry.answer,
          free: true as const,
        })),
      ...db.aiCache
        .filter((entry) => !courseId || entry.courseId === courseId)
        .map((entry) => ({
          id: `qs_${entry.id}`,
          kind: 'cache' as const,
          question: entry.question,
          preview: entry.answer.replace(/\[(\d+)\]/g, '').trim(),
          free: true as const,
          documentId: entry.documentId,
          pageNumber: entry.citations[0]?.pageNumber,
          timeSeconds: entry.citations[0]?.timeSeconds,
        })),
      ...db.aiForum
        .filter((thread) => !courseId || thread.courseId === courseId)
        .map((thread) => ({
          id: `qs_${thread.id}`,
          kind: 'forum' as const,
          question: thread.question,
          preview: thread.answerPreview,
          free: true as const,
          documentId: thread.documentId,
          pageNumber: thread.pageNumber,
          timeSeconds: thread.timeSeconds,
        })),
    ];

    return candidates
      .map((item) => ({ item, score: similarityScore(trimmed, item.question) }))
      .filter(({ score }) => score >= 0.3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ item }) => item);
  },

  async listConversations(query?: ConversationQuery): Promise<AiConversation[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    let items = db.conversations.filter((conversation) => conversation.userId === db.currentUserId);
    if (query?.courseId) items = items.filter((conversation) => conversation.courseId === query.courseId);
    if (query?.mode) items = items.filter((conversation) => conversation.mode === query.mode);
    if (query?.search) {
      items = items.filter((conversation) =>
        matchKeyword(`${conversation.title} ${conversation.lastMessagePreview}`, query.search),
      );
    }
    return [...items].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  },

  async getConversation(conversationId: ID): Promise<AiConversationDetail> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const conversation = db.conversations.find((item) => item.id === conversationId);
    if (!conversation) throw AppError.notFound('Không tìm thấy hội thoại.');
    if (conversation.userId !== db.currentUserId) throw AppError.forbidden('Bạn không có quyền với hội thoại này.');
    const messages = db.messages
      .filter((message) => message.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return { ...conversation, messages };
  },

  async createConversation(payload: CreateConversationPayload): Promise<AiConversation> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const conversation: AiConversation = {
      id: createId('conv'),
      userId: db.currentUserId,
      title: payload.title?.trim() || 'Cuộc trò chuyện mới',
      mode: payload.mode,
      scope: payload.scope,
      courseId: payload.courseId,
      courseName: payload.courseName ?? (payload.courseId ? courseNameOf(payload.courseId) : undefined),
      documentId: payload.documentId,
      documentTitle: payload.documentTitle,
      messageCount: 0,
      pinned: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastMessagePreview: '',
      quotaUsed: 0,
      tokensUsed: 0,
      estimatedCostUsd: 0,
      tags: [],
    };
    db.conversations.unshift(conversation);
    persist();
    return conversation;
  },

  async renameConversation(conversationId: ID, title: string): Promise<AiConversation> {
    return mockAiService.updateConversation(conversationId, { title });
  },

  async updateConversation(conversationId: ID, payload: UpdateConversationPayload): Promise<AiConversation> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const conversation = db.conversations.find((item) => item.id === conversationId);
    if (!conversation) throw AppError.notFound('Không tìm thấy hội thoại.');
    if (conversation.userId !== db.currentUserId) throw AppError.forbidden('Bạn không có quyền với hội thoại này.');
    if (payload.title !== undefined) {
      const title = payload.title.trim();
      if (!title) throw AppError.validation('Tiêu đề hội thoại không được để trống.');
      conversation.title = title.slice(0, 120);
    }
    if (payload.mode) conversation.mode = payload.mode;
    if (payload.scope) conversation.scope = payload.scope;
    if (payload.pinned !== undefined) conversation.pinned = payload.pinned;
    conversation.updatedAt = new Date().toISOString();
    persist();
    return { ...conversation };
  },

  async deleteConversation(conversationId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const index = db.conversations.findIndex((item) => item.id === conversationId);
    if (index === -1) throw AppError.notFound('Không tìm thấy hội thoại.');
    if (db.conversations[index]!.userId !== db.currentUserId) {
      throw AppError.forbidden('Bạn không có quyền với hội thoại này.');
    }
    db.conversations.splice(index, 1);
    db.messages = db.messages.filter((message) => message.conversationId !== conversationId);
    persist();
  },

  async togglePinConversation(conversationId: ID): Promise<AiConversation> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const conversation = db.conversations.find((item) => item.id === conversationId);
    if (!conversation) throw AppError.notFound('Không tìm thấy hội thoại.');
    conversation.pinned = !conversation.pinned;
    persist();
    return { ...conversation };
  },

  async sendMessage(payload: SendAiMessagePayload): Promise<AiMessage> {
    await mockDelay(MOCK_LATENCY.stream);
    const { assistantMessage } = runExchange(payload, { streaming: false });
    return { ...assistantMessage };
  },

  streamMessage(payload: SendAiMessagePayload, callbacks) {
    let aborted = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const exchange = (() => {
      try {
        return runExchange(payload, { streaming: true });
      } catch (error) {
        return error as Error;
      }
    })();

    if (exchange instanceof Error) {
      callbacks?.onError?.({ message: exchange.message, code: 'AI_STREAM_FAILED' });
      return { abort: () => undefined };
    }

    const { assistantMessage, finalContent, conversation } = exchange;

    const finish = (content: string, status: AiMessage['status']) => {
      assistantMessage.content = content;
      assistantMessage.status = status;
      persist();
      if (status === 'done') callbacks?.onDone?.({ ...assistantMessage });
    };

    const start = () => {
      if (aborted) {
        finish(assistantMessage.content, 'stopped');
        return;
      }
      callbacks?.onMeta?.({
        type: 'meta',
        messageId: assistantMessage.id,
        origin: assistantMessage.origin ?? 'cache',
        billed: assistantMessage.billed,
        cached: !assistantMessage.billed,
        conversationId: conversation.id,
      });
      if (assistantMessage.citations?.length) {
        assistantMessage.citations.forEach((citation) => callbacks?.onCitation?.(citation));
      }
      if (assistantMessage.followUpQuestions?.length) {
        callbacks?.onFollowUp?.(assistantMessage.followUpQuestions);
      }

      // Người dùng tắt streaming (hoặc bật "giảm chuyển động") thì trả về một lần.
      const instant = payload.stream === false;
      const chunks = instant ? [finalContent] : tokenChunks(finalContent);
      let index = 0;
      const pump = () => {
        if (aborted) {
          finish(assistantMessage.content, 'stopped');
          return;
        }
        const chunk = chunks[index];
        if (chunk === undefined) {
          finish(finalContent, 'done');
          return;
        }
        assistantMessage.content += chunk;
        callbacks?.onToken?.(chunk);
        index += 1;
        if (instant) {
          pump();
          return;
        }
        timer = setTimeout(pump, AI_STREAM.tokenDelayMs);
      };
      pump();
    };

    timer = setTimeout(start, Math.min(assistantMessage.latencyMs ?? AI_STREAM.startDelayMs, AI_STREAM.startDelayMs));

    return {
      abort() {
        aborted = true;
        if (timer) clearTimeout(timer);
        finish(assistantMessage.content, 'stopped');
      },
    };
  },

  async sendFeedback(payload: AiFeedbackPayload): Promise<AiMessage> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const message = db.messages.find((item) => item.id === payload.messageId);
    if (!message) throw AppError.notFound('Không tìm thấy tin nhắn.');
    message.feedback = payload.feedback;
    persist();
    return { ...message };
  },

  async reportAnswer(payload: ReportAnswerPayload): Promise<AiMessage> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const message = db.messages.find((item) => item.id === payload.messageId);
    if (!message) throw AppError.notFound('Không tìm thấy tin nhắn.');
    message.reported = true;
    message.feedback = 'dislike';
    message.originDetail = [message.originDetail, `Đã báo lỗi (${payload.reason})${payload.comment ? `: ${payload.comment}` : ''}`]
      .filter(Boolean)
      .join(' · ');
    persist();
    return { ...message };
  },

  async escalateToTeacher(payload: EscalateToTeacherPayload): Promise<EscalationTicket> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    const document = payload.documentId ? db.documents.find((item) => item.id === payload.documentId) : undefined;
    const ticket: EscalationTicket = {
      id: createId('esc'),
      studentId: db.currentUserId,
      studentName: currentUser().fullName,
      courseId: payload.courseId,
      courseName: courseNameOf(payload.courseId),
      question: payload.question,
      aiAttempt: payload.aiAttempt,
      contextDocumentId: payload.documentId,
      contextDocumentTitle: document?.title,
      contextPage: payload.pageNumber,
      contextTimeSeconds: payload.timeSeconds,
      conversationId: payload.conversationId,
      status: 'new',
      priority: 'normal',
      createdAt: new Date().toISOString(),
    };
    db.aiEscalations.unshift(ticket);
    // Đẩy vào hộp thư giảng viên để mốc 7 hiển thị.
    db.teacherInbox.unshift({
      id: ticket.id,
      studentId: ticket.studentId,
      studentName: ticket.studentName,
      courseId: ticket.courseId,
      courseName: ticket.courseName,
      question: ticket.question,
      aiAttempt: ticket.aiAttempt,
      contextDocumentId: ticket.contextDocumentId,
      contextDocumentTitle: ticket.contextDocumentTitle,
      contextPage: ticket.contextPage,
      contextTimeSeconds: ticket.contextTimeSeconds,
      conversationId: ticket.conversationId,
      status: 'new',
      createdAt: ticket.createdAt,
      priority: 'normal',
    });
    persist();
    return ticket;
  },

  /** Mốc 7b: danh sách hộp thư giảng viên (chỉ teacher/admin) */
  async listTeacherInbox(query?: { status?: TeacherInboxItem['status']; courseId?: ID }): Promise<TeacherInboxItem[]> {
    await mockDelay(MOCK_LATENCY.fast);
    if (!['teacher', 'admin'].includes(currentRole())) {
      throw AppError.forbidden('Chỉ giảng viên/admin được xem hộp thư.');
    }
    let items = [...db.teacherInbox];
    if (query?.status) items = items.filter((item) => item.status === query.status);
    if (query?.courseId) items = items.filter((item) => item.courseId === query.courseId);
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  /**
   * Mốc 7b: trả lời câu hỏi trong hộp thư giảng viên.
   * Nếu `saveToFaq=true`: tạo `FaqEntry` mới → AI router trả về `origin='faq'` cho
   * câu hỏi tương tự ngay lập tức (test end-to-end yêu cầu 6).
   * Ghi AuditLog theo yêu cầu 4.
   */
  async answerInboxItem(payload: AnswerInboxPayload): Promise<TeacherInboxItem> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    if (!['teacher', 'admin'].includes(currentRole())) {
      throw AppError.forbidden('Chỉ giảng viên/admin được trả lời hộp thư.');
    }
    const item = db.teacherInbox.find((i) => i.id === payload.itemId);
    if (!item) throw AppError.notFound('Không tìm thấy câu hỏi trong hộp thư.');
    if (!payload.answer?.trim()) throw AppError.validation('Câu trả lời không được để trống.');

    const actor = currentUser();
    item.answer = payload.answer.trim();
    item.answeredAt = new Date().toISOString();
    item.answeredByName = actor.fullName;
    item.status = payload.saveToFaq ? 'promoted-to-faq' : 'answered';

    if (payload.saveToFaq) {
      // Tạo FaqEntry mới — AI router đọc db.aiCache (FAQ) ở bước 1
      const newFaq: FaqEntry = {
        id: `faq_inbox_${item.id}`,
        question: item.question,
        answer: payload.answer.trim(),
        courseId: item.courseId,
        courseName: item.courseName,
        createdBy: { id: actor.id, fullName: actor.fullName, role: currentRole() },
        source: 'teacher',
        hitCount: 0,
        tokensSaved: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      // Thêm vào kho FAQ in-memory để router dùng ngay
      mockFaqEntries.push(newFaq);
      item.promoteToFaq = true;

      // Thông báo cho học sinh
      db.notifications.unshift({
        id: `noti_faq_${item.id}`,
        userId: item.studentId,
        type: 'ai-answer',
        title: 'Câu hỏi của bạn đã được lưu vào FAQ',
        body: `Giảng viên đã trả lời và lưu vào FAQ: "${item.question.slice(0, 80)}"`,
        href: '/advisor',
        read: false,
        priority: 'normal',
        createdAt: new Date().toISOString(),
      } as unknown as AppNotification);
    } else {
      // Thông báo cho sinh viên khi giảng viên trả lời thông thường
      db.notifications.unshift({
        id: `noti_ans_${item.id}_${Date.now()}`,
        userId: item.studentId,
        type: 'ai-answer',
        title: 'Giảng viên đã phản hồi câu hỏi của bạn',
        body: `Giảng viên đã trả lời: "${item.question.slice(0, 80)}"`,
        href: '/notifications',
        read: false,
        priority: 'normal',
        createdAt: new Date().toISOString(),
      } as unknown as AppNotification);
    }

    // Ghi AuditLog (yêu cầu 4)
    appendAuditLog(
      { id: actor.id, name: actor.fullName, role: currentRole() },
      payload.saveToFaq ? 'save-faq-from-inbox' : 'answer-inbox-item',
      { type: 'teacher-inbox', id: item.id, label: item.question.slice(0, 80) },
      `Giảng viên ${actor.fullName} trả lời câu hỏi (saveToFaq=${payload.saveToFaq}).`,
    );

    persistSharedAi();
    return item;
  },

  async assignInboxItem(payload: { itemId: string; targetTeacherId: string; targetTeacherName: string }): Promise<TeacherInboxItem> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const item = db.teacherInbox.find((i) => i.id === payload.itemId);
    if (!item) throw AppError.notFound('Không tìm thấy mục hộp thư.');
    const previousAssignee = item.assignedToTeacherName ?? 'chưa gán';
    item.assignedToTeacherId = payload.targetTeacherId;
    item.assignedToTeacherName = payload.targetTeacherName;
    item.status = 'in-progress';
    persistSharedAi();
    appendAuditLog(
      { id: currentUser().id, name: currentUser().fullName, role: currentRole() },
      'assign-inbox-item',
      { type: 'teacher-inbox', id: item.id, label: item.question.slice(0, 80) },
      `Gán câu hỏi hộp thư cho ${payload.targetTeacherName} (trước: ${previousAssignee}).`,
    );
    return item;
  },

  async updateInboxItemStatus(payload: { itemId: string; status: TeacherInboxItem['status'] }): Promise<TeacherInboxItem> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureHydrated();
    const item = db.teacherInbox.find((i) => i.id === payload.itemId);
    if (!item) throw AppError.notFound('Không tìm thấy mục hộp thư.');
    const previousStatus = item.status;
    item.status = payload.status;
    persistSharedAi();
    appendAuditLog(
      { id: currentUser().id, name: currentUser().fullName, role: currentRole() },
      'update-inbox-status',
      { type: 'teacher-inbox', id: item.id, label: item.question.slice(0, 80) },
      `Đổi trạng thái câu hỏi hộp thư từ "${previousStatus}" sang "${payload.status}".`,
    );
    return item;
  },

  async listUsageLogs(query) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureHydrated();
    let items = [...db.aiUsageLogs];
    if (query?.userId) items = items.filter((log) => log.userId === query.userId);
    if (query?.role) items = items.filter((log) => log.role === query.role);
    if (query?.origin) items = items.filter((log) => log.origin === query.origin);
    if (query?.courseId) items = items.filter((log) => log.courseId === query.courseId);
    return items
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, query?.limit ?? 100);
  },

  async generateDocumentContent(payload: AiGenerationRequest): Promise<AiGenerationResult> {
    await mockDelay(MOCK_LATENCY.slow);
    ensureHydrated();
    ensureQuotaDay();
    ensureConfigHydrated();
    const config = activeAiConfig();
    if (!config.enabled) {
      throw AppError.validation('AI cố vấn đã bị tắt bởi cấu hình hệ thống (mốc 7).');
    }
    /* Mốc 7a: tuỳ chọn tính năng có thể bị tắt trong cấu hình */
    if (payload.kind === 'chapter-summary' && !config.features.summary) {
      throw AppError.validation("Chức năng 'Tóm tắt chương' đang bị tắt trong cấu hình AI (mốc 7).");
    }
    if (payload.kind === 'page-flashcards' && !config.features.flashcard) {
      throw AppError.validation("Chức năng 'Flashcard từ trang' đang bị tắt trong cấu hình AI (mốc 7).");
    }
    const document = db.documents.find((item) => item.id === payload.documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');

    const quota = buildQuotaState();

    if (payload.kind === 'chapter-summary') {
      const chapters = mockChapterSummaries[payload.documentId] ?? [];
      const existing = payload.chapterId
        ? chapters.find((chapter) => chapter.chapterId === payload.chapterId)
        : chapters[0];

      // Nội dung đã sinh sẵn dùng chung → không tốn lượt AI
      if (existing) {
        db.aiSavedToday += 1;
        persist();
        return {
          billed: false,
          origin: 'cache',
          cached: true,
          quotaRemaining: quota.remaining,
          summary: {
            chapterId: existing.chapterId,
            title: existing.chapterTitle,
            content: existing.summary,
            keyPoints: existing.keyPoints,
          },
        };
      }

      if (quota.remaining <= 0) throw AppError.forbidden('Bạn đã dùng hết lượt AI hôm nay.');

      db.aiCreditUsage += 1;
      const chunks = mockDocumentChunks.filter((chunk) => chunk.documentId === payload.documentId).slice(0, 3);
      const model = mockAiConfig.models.small;
      const content =
        chunks.length > 0
          ? `Tài liệu trình bày ${chunks.map((chunk) => chunk.text.split('.')[0]).join('; ')}.`
          : `Tài liệu "${document.title}" thuộc môn ${document.courseName}. Nội dung chính xoay quanh ${document.tags
              .map((tag) => tag.name)
              .join(', ')}.`;
      db.aiUsageLogs.push(
        usageLog({
          origin: 'document-small-model',
          model,
          promptTokens: estimateTokens(document.title, payload.chapterId ?? ''),
          completionTokens: estimateTokens(content),
          latencyMs: 1_100,
          cacheHit: false,
          courseId: document.courseId,
          courseName: document.courseName,
          feature: 'summary',
        }),
      );
      persist();
      return {
        billed: true,
        origin: 'document-small-model',
        cached: false,
        quotaRemaining: Math.max(0, quota.remaining - 1),
        summary: {
          chapterId: payload.chapterId,
          title: `Tóm tắt: ${document.title}`,
          content,
          keyPoints: [
            `Khối lượng: ${document.pageCount ?? document.estimatedMinutes} ${document.pageCount ? 'trang' : 'phút'}`,
            `Mức độ: ${document.difficulty === 'hard' ? 'khó' : document.difficulty === 'medium' ? 'trung bình' : 'dễ'}`,
            'Nên đọc kèm ghi chú ở panel bên phải và làm flashcard sau mỗi chương',
          ],
        },
      };
    }

    // page-flashcards
    const chunks = mockDocumentChunks.filter(
      (chunk) => chunk.documentId === payload.documentId && (payload.pageNumber ? chunk.pageNumber === payload.pageNumber : true),
    );
    const cached = document.flashcardSetCount > 0;
    if (cached) {
      db.aiSavedToday += 1;
      persist();
    } else {
      if (quota.remaining <= 0) throw AppError.forbidden('Bạn đã dùng hết lượt AI hôm nay.');
      db.aiCreditUsage += 1;
    }

    const source = chunks.length > 0 ? chunks : mockDocumentChunks.filter((chunk) => chunk.documentId === payload.documentId);
    const cards = (source.length > 0 ? source : [{ id: 'fallback', documentId: payload.documentId, pageNumber: payload.pageNumber ?? 1, text: `Khái niệm chính của ${document.title}.`, tokens: 0 }])
      .slice(0, 4)
      .map((chunk, index) => ({
        id: createId('card'),
        front: `Trang ${chunk.pageNumber} — ${document.courseShortName} #${index + 1}: Ý chính nào được nêu?`,
        back: chunk.text,
      }));

    if (!cached) {
      db.aiUsageLogs.push(
        usageLog({
          origin: 'document-small-model',
          model: mockAiConfig.models.small,
          promptTokens: estimateTokens(document.title),
          completionTokens: estimateTokens(...cards.map((card) => card.back)),
          latencyMs: 900,
          cacheHit: false,
          courseId: document.courseId,
          courseName: document.courseName,
          feature: 'flashcard',
        }),
      );
      persist();
    }

    return {
      billed: !cached,
      origin: cached ? 'cache' : 'document-small-model',
      cached,
      quotaRemaining: cached ? quota.remaining : Math.max(0, quota.remaining - 1),
      flashcards: cards,
    };
  },
};

/* ============================ TIỆN ÍCH CHO DEMO & KIỂM THỬ ============================ */

/* ============================ MỐC 6: DIỄN ĐÀN THẬT TRONG ROUTER ============================ */

/**
 * Danh sách thread diễn đàn cho bộ phân luồng AI (mốc 6, mục 3).
 *
 * Mốc 3 dùng `db.aiForum` (dữ liệu demo cứng). Từ mốc 6, diễn đàn **thật**
 * (`db.forumThreads`) có đáp án tốt mới là nguồn ưu tiên: hợp nhất cả hai,
 * bài thật xếp trước — câu trả lời miễn phí, nhãn hiển thị là "Từ diễn đàn".
 */
export function routerForumThreads(): AiForumThread[] {
  const real: AiForumThread[] = db.forumThreads
    .filter((question) => question.answerCount > 0 && (question.hasAcceptedAnswer || question.teacherVerified))
    .map((question) => {
      const best = db.forumAnswers
        .filter((answer) => answer.questionId === question.id)
        .sort((a, b) => Number(b.isAccepted || b.isTeacherVerified) - Number(a.isAccepted || a.isTeacherVerified) || b.voteCount - a.voteCount)[0];
      const firstCitation = best?.citations?.[0];
      return {
        id: question.id,
        title: question.title,
        question: question.content,
        answerPreview: best?.content?.replace(/[*_`]/g, '').slice(0, 400) ?? '',
        courseId: question.courseId,
        courseName: question.courseName,
        answerCount: question.answerCount,
        hasAcceptedAnswer: Boolean(question.hasAcceptedAnswer),
        verifiedByTeacher: question.teacherVerified,
        votes: question.voteCount,
        bestAnswerAuthor: best?.author.fullName ?? 'Cộng đồng',
        documentId: firstCitation?.documentId ?? question.attachedDocumentId,
        pageNumber: firstCitation?.pageNumber,
        timeSeconds: firstCitation?.timeSeconds,
        createdAt: question.createdAt,
      };
    });

  /* Thread demo cũ của mốc 3: giữ lại nhưng sau các bài thật, loại trùng môn + tiêu đề */
  const realKeys = new Set(real.map((thread) => `${thread.courseId}:${thread.title}`));
  const demo = db.aiForum.filter((thread) => !realKeys.has(`${thread.courseId}:${thread.title}`));
  return [...real, ...demo];
}

/* ============================ CÔNG CỤ QUẢN LÝ DEMO ============================ */

/** Đặt lại toàn bộ dữ liệu AI của demo (nút trong Cài đặt, chỉ chế độ mock) */
export function resetAiDemoData(): void {
  clearAllAiSnapshots();
  /* Mốc 7a: cấu hình AI động về mặc định với nữ; nạp lại khi thao tác kế tiếp */
  clearAiRuntimeConfig();
  configHydrated = false;
  hydratedUserId = null;
  quotaDate = quotaDateString();
  resetMockDb();
}

/**
 * Trừ lượt AI cho một hành động tốn phí **ngoài luồng chat** — mốc 4 dùng cho
 * nút "Tinh chỉnh lộ trình bằng AI".
 *
 * Vì sao đặt ở đây: mốc 3 đã có đúng một nguồn sự thật về quota (`db.aiCreditUsage`
 * + `quotaDate` + nhật ký `aiUsageLogs`). Mọi nút tốn lượt ở mốc 4 đi qua hàm này
 * để số lượt còn lại và báo cáo chi phí của mốc 7 luôn khớp nhau.
 *
 * Trả về `billed = false` khi đã hết lượt trong ngày — giao diện phải hiển thị
 * thông báo mời chờ qua nửa đêm (giờ Việt Nam) chứ không được tính là đã tốn.
 */
export function spendAiCredits(
  count: number,
  options: { feature: AiUsageLog['feature']; modelLabel?: string; courseId?: string; courseName?: string; note?: string },
): { billed: boolean; remaining: number; saved: number } {
  ensureHydrated();
  ensureQuotaDay();

  const before = buildQuotaState();
  if (before.remaining <= 0) {
    return { billed: false, remaining: 0, saved: before.savedToday };
  }

  const spend = Math.min(count, before.remaining);
  db.aiCreditUsage += spend;
  const model = options.modelLabel ?? 'alh-small-model';
  const promptText = options.note ?? '';

  db.aiUsageLogs.push(
    usageLog({
      origin: 'document-small-model',
      model,
      promptTokens: estimateTokens(promptText),
      completionTokens: estimateTokens(promptText) * 2,
      latencyMs: 900,
      cacheHit: false,
      courseId: options.courseId,
      courseName: options.courseName,
      feature: options.feature,
    }),
  );

  persist();
  const after = buildQuotaState();
  return { billed: true, remaining: after.remaining, saved: after.savedToday };
}

/** Xuất hàm thuần để viết unit test cho logic gợi ý câu hỏi tương tự */
export const aiInternals = { tokenize, similarityScore, tokenChunks, retrievalOnlyAnswer };

/**
 * Số lượt AI còn lại của người dùng hiện tại.
 *
 * Mốc 5 dùng hàm này để hiển thị "còn N lượt" sau khi "AI giải thích lỗi" hoặc
 * "Chấm bài tự luận" mà **không** dựng lại nguồn sự thật quota.
 */
export function currentAiQuotaRemaining(): number {
  ensureHydrated();
  ensureQuotaDay();
  return buildQuotaState().remaining;
}

/** Cho phép test chủ động làm mới trạng thái đã nạp */
export function __resetHydrationForTests(): void {
  hydratedUserId = null;
  configHydrated = false;
  sharedAiHydrated = false;
  quotaDate = quotaDateString();
}

