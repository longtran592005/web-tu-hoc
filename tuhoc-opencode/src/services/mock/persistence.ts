import { STORAGE_KEYS } from '@/lib/constants';
import { env } from '@/lib/env';
import { storage } from '@/lib/storage';
import type {
  AiCacheEntry,
  AiConversation,
  AiMessage,
  AiUsageLog,
  CalendarEvent,
  CareerMatch,
  CareerSurvey,
  CodeExplainCacheEntry,
  CodeLanguage,
  CodeProblem,
  CodeSubmission,
  Contribution,
  EscalationTicket,
  EssayAttachment,
  EssaySubmission,
  FaqEntry,
  Flashcard,
  FlashcardDeck,
  FlashcardPreferences,
  FlashcardReview,
  ForumAnswer,
  ForumQuestion,
  ForumVote,
  HintUsage,
  ID,
  LearningEvent,
  LearningPath,
  Note,
  PlacementResult,
  PomodoroSession,
  PomodoroSettings,
  ProblemDraft,
  QuizAnswer,
  QuizAttempt,
  QuizDraft,
  ReportItem,
  SearchHistoryItem,
  StudyGroup,
  GroupMessage,
  TeacherInboxItem,
  XpEvent,
} from '@/types';

/**
 * Lưu bền dữ liệu AI cố vấn ở CHẾ ĐỘ MOCK (mốc 3, mục 0).
 *
 * - Chỉ hoạt động khi `NEXT_PUBLIC_USE_MOCK=true` và đang ở trình duyệt.
 * - Dữ liệu được lưu theo `userId` để hội thoại/quota của từng tài khoản demo
 *   không trộn vào nhau.
 * - Chế độ API thật KHÔNG dùng localStorage cho dữ liệu này (server là nguồn sự thật).
 */

export interface PersistedAiSnapshot {
  version: 1;
  userId: string;
  /** Ngày quota đang áp dụng (yyyy-MM-dd giờ Việt Nam) */
  quotaDate: string;
  aiCreditUsage: number;
  aiSavedToday: number;
  conversations: AiConversation[];
  messages: AiMessage[];
  cacheEntries: AiCacheEntry[];
  escalations: EscalationTicket[];
  usageLogs: AiUsageLog[];
  savedAt: string;
}

export function isAiPersistenceEnabled(): boolean {
  return env.useMock && typeof window !== 'undefined';
}

export function aiStateKey(userId: string): string {
  return `${STORAGE_KEYS.aiState}:${userId}`;
}

export function loadAiSnapshot(userId: string): PersistedAiSnapshot | null {
  if (!isAiPersistenceEnabled()) return null;
  const snapshot = storage.get<PersistedAiSnapshot | null>(aiStateKey(userId), null);
  if (!snapshot || snapshot.version !== 1 || snapshot.userId !== userId) return null;
  return snapshot;
}

export function saveAiSnapshot(snapshot: PersistedAiSnapshot): void {
  if (!isAiPersistenceEnabled()) return;
  storage.set(aiStateKey(snapshot.userId), { ...snapshot, savedAt: new Date().toISOString() });
}

/** Xoá dữ liệu AI của một tài khoản */
export function clearAiSnapshot(userId: string): void {
  if (typeof window === 'undefined') return;
  storage.remove(aiStateKey(userId));
}

/** Xoá dữ liệu AI của mọi tài khoản (nút "Đặt lại dữ liệu demo") */
export function clearAllAiSnapshots(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!window.localStorage) return;
    const prefix = `${STORAGE_KEYS.aiState}:`;
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    /* bỏ qua: chế độ riêng tư chặn localStorage */
  }
}

/* ==================== MỐC 7b.1: FAQ + HỘP THƯ GIẢNG VIÊN (dùng chung) ==================== */

/**
 * **Kho FAQ do giảng viên xác nhận và hộp thư hỏi đáp là dữ liệu DÙNG CHUNG**:
 * giảng viên trả lời/lưu FAQ ở tài khoản của mình, sinh viên hỏi lại ở
 * `/advisor` phải nhận đúng câu trả lời miễn phí — kể cả sau khi tải lại trang
 * hoặc đăng nhập tài khoản khác.
 *
 * Vì vậy chúng KHÔNG nằm trong snapshot theo từng tài khoản mà lưu ở khoá
 * riêng `alh:ai-state:__shared` (cùng tiền tố với snapshot AI để nút "Đặt lại
 * dữ liệu demo" xoá được tất cả).
 */
export const AI_SHARED_STATE_KEY = `${STORAGE_KEYS.aiState}:__shared`;

export interface PersistedAiSharedSnapshot {
  version: 1;
  /** FAQ đã được giảng viên xác nhận (kể cả câu lưu từ hộp thư) */
  faqEntries: FaqEntry[];
  /** Hộp thư hỏi đáp: trạng thái, người xử lý, câu trả lời, cờ đã vào FAQ */
  teacherInbox: TeacherInboxItem[];
  savedAt: string;
}

export function loadAiSharedSnapshot(): PersistedAiSharedSnapshot | null {
  if (!isAiPersistenceEnabled()) return null;
  const snapshot = storage.get<PersistedAiSharedSnapshot | null>(AI_SHARED_STATE_KEY, null);
  if (!snapshot || snapshot.version !== 1) return null;
  return snapshot;
}

export function saveAiSharedSnapshot(snapshot: Omit<PersistedAiSharedSnapshot, 'version' | 'savedAt'>): void {
  if (!isAiPersistenceEnabled()) return;
  storage.set(AI_SHARED_STATE_KEY, {
    version: 1,
    faqEntries: snapshot.faqEntries,
    teacherInbox: snapshot.teacherInbox,
    savedAt: new Date().toISOString(),
  });
}

export function clearAiSharedSnapshot(): void {
  if (typeof window === 'undefined') return;
  storage.remove(AI_SHARED_STATE_KEY);
}

/* ============================ MỐC 4: TRẠNG THÁI HỌC TẬP ============================ */

/**
 * Lưu bền dữ liệu **học tập thích ứng** (mốc 4, mục 0) ở CHẾ ĐỘ MOCK.
 *
 * Gồm: bộ thẻ + thẻ + lịch sử ôn (SM-2), lượt trắc nghiệm, bản nháp đang làm,
 * kết quả kiểm tra đầu vào, lộ trình, khảo sát nghề nghiệp và **nhật ký sự kiện
 * học tập** (để mốc 6 tính XP).
 *
 * Chế độ API thật KHÔNG dùng localStorage: server giữ trạng thái học tập.
 */

/** Bản nháp bài kiểm tra đầu vào còn dở (cho phép làm tiếp sau khi F5) */
export interface PersistedPlacementDraft {
  testId: string;
  attemptId: string;
  answers: QuizAnswer[];
  startedAt: string;
  remainingSeconds: number;
  updatedAt: string;
}

export interface PersistedLearningSnapshot {
  version: 1;
  userId: string;
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
  reviews: FlashcardReview[];
  preferences: FlashcardPreferences;
  /** Thẻ AI đã có trong kho dùng chung mà người học đã chấp nhận */
  acceptedAiCardIds: string[];
  quizAttempts: QuizAttempt[];
  quizDrafts: Record<string, QuizDraft>;
  placementDrafts: Record<string, PersistedPlacementDraft>;
  placementResults: PlacementResult[];
  learningPaths: LearningPath[];
  careerSurveys: CareerSurvey[];
  careerMatches: CareerMatch[];
  learningEvents: LearningEvent[];
  /* ----------------------------- Mốc 5 (tùy chọn để nạp được snapshot cũ) ----------------------------- */
  /** Trạng thái luyện code theo từng bài của người dùng */
  codeProblemStates?: PersistedCodeProblemState[];
  /** Lịch sử nộp code kèm kết quả từng test (phục vụ "xem lại miễn phí") */
  codeSubmissions?: CodeSubmission[];
  /** Bản nháp code tự lưu theo (bài × ngôn ngữ) */
  codeDrafts?: Record<string, ProblemDraft>;
  /** Kho giải thích lỗi dùng chung (dùng lại miễn phí) */
  codeExplainCache?: CodeExplainCacheEntry[];
  /** Bản nháp trình luyện code tự do */
  playgroundDraft?: PersistedPlaygroundDraft | null;
  /** Bản nháp bài tự luận theo đề */
  essayDrafts?: Record<string, PersistedEssayDraft>;
   /** @deprecated Tệp đính kèm nay nằm trong kho bản ghi dùng chung (xem `PersistedSharedSnapshot`) */
  essayAttachments?: EssayAttachment[];
  /** @deprecated Bài đã nộp nay nằm trong kho bản ghi dùng chung (xem `PersistedSharedSnapshot`) */
  essaySubmissions?: EssaySubmission[];
  /* ----------------------------- Mốc 6: trò chơi hoá + công cụ cá nhân ----------------------------- */
  /** Trạng thái trò chơi hoá THEO TÀI KHOẢN (XP, nhiệm vụ, huy hiệu, ẩn danh…) */
  gamificationByUser?: Record<string, PersistedGamificationState>;
  /** Ghi chú cá nhân (/notes, mốc 6 mục 4 — mặc định riêng tư) */
  notes?: Note[];
  /** Sự kiện lịch do người dùng tự tạo */
  personalCalendarEvents?: CalendarEvent[];
  /** Các phiên Pomodoro đã hoàn thành */
  pomodoroSessions?: PomodoroSession[];
  /** Cài đặt Pomodoro của người dùng */
  pomodoroSettings?: PomodoroSettings;
  /** Lịch sử tìm kiếm gần đây (Ctrl+K) */
  searchHistory?: SearchHistoryItem[];
  savedAt: string;
}

/* ============================ MỐC 6: TRÒ CHƠI HOÁ ============================ */

/**
 * Trạng thái trò chơi hoá của **một** tài khoản (mốc 6, mục 1).
 *
 * Toàn bộ số liệu được **tính từ sự kiện học tập** (không hard-code): XP cộng lần
 * đầu từ nhật ký `learningEvents` (`processed: false`) rồi luô lưu các id đã xử
 * lý để đảm bảo **idempotent** — cùng một sự kiện không bao giờ được cộng hai lần.
 */
export interface PersistedGamificationState {
  version: 1;
  /** Bám theo tài khoản để phát hiện lỗi trộn dữ liệu khi đổi vai trò */
  userId?: string;
  /** id sự kiện học đã được cộng XP (idempotence) */
  processedEventIds: string[];
  /** id phiên học (studySessions) đã được cộng XP học liệu */
  processedSessionIds: string[];
  /** Tổng XP hiện tại */
  totalXp: number;
  /** XP theo ngày (giờ Việt Nam) — dùng cho bảng xếp hạng tuần/tháng */
  xpByDay: Record<string, number>;
  /** Các nhiệm vụ đã nhận thưởng (id nhiệm vụ `${templateId}:${khoá ngày|tuần}`) */
  claimedQuestIds: string[];
  /** Huy hiệu đã đạt: mã → thời điểm đạt */
  earnedBadgeCodes: Record<string, string>;
  /** Sự kiện XP gần nhất (hiển thị dòng thời gian) */
  recentXpEvents: XpEvent[];
  /** Tuỳ chọn ẩn danh bảng xếp hạng (null = chưa chọn lần đầu) */
  leaderboardAnonymous: boolean | null;
  /** Số lượt đóng băng streak đã dùng trong tháng hiện tại (khoá yyyy-MM) */
  freezeUsedByMonth: Record<string, number>;
  savedAt?: string;
}

/** Trạng thái rỗng cho một tài khoản mới */
export function emptyGamificationState(): PersistedGamificationState {
  return {
    version: 1,
    processedEventIds: [],
    processedSessionIds: [],
    totalXp: 0,
    xpByDay: {},
    claimedQuestIds: [],
    earnedBadgeCodes: {},
    recentXpEvents: [],
    leaderboardAnonymous: null,
    freezeUsedByMonth: {},
  };
}

/* ============================ MỐC 5: LUYỆN CODE ============================ */

/** Trạng thái luyện tập một bài code của người dùng (bền qua F5) */
export interface PersistedCodeProblemState {
  problemId: ID;
  status: CodeProblem['userStatus'];
  attemptCount: number;
  bestScore?: number;
  solvedAt?: string;
  /** Lịch sử mở gợi ý (mỗi tầng cần xác nhận) */
  hintsUsed: HintUsage[];
  /** Đã xem lời giải ⇒ mốc 6 không cộng điểm thưởng */
  solutionViewed: boolean;
  lastSubmittedAt?: string;
  /** Đã dùng "AI giải thích lỗi" cho bài này */
  aiExplainUsed?: boolean;
}

/** Bản nháp của trình luyện code tự do (`/code/playground`) */
export interface PersistedPlaygroundDraft {
  language: CodeLanguage;
  code: string;
  updatedAt: string;
}

/* ============================ MỐC 5: BÀI TỰ LUẬN ============================ */

/** Bản nháp bài tự luận giữ qua F5 */
export interface PersistedEssayDraft {
  assignmentId: ID;
  content: string;
  attachmentIds: ID[];
  updatedAt: string;
}

export function isLearningPersistenceEnabled(): boolean {
  return env.useMock && typeof window !== 'undefined';
}

export function learningStateKey(userId: string): string {
  return `${STORAGE_KEYS.learningState}:${userId}`;
}

/* ============ MỐC 5: BẢN GHI DÙNG CHUNG GIỮA CÁC VAI TRÒ ============ */

/**
 * Bài tự luận (và tệp đính kèm) là dữ liệu **chia sẻ**: sinh viên nộp, giảng viên
 * chấm trên cùng một bản ghi. Vì vậy chúng được lưu ở một khoá riêng, không nằm
 * trong snapshot theo từng tài khoản — nếu lưu theo tài khoản thì khi đổi vai trò
 * (hoặc đăng nhập lại) điểm giảng viên vừa chốt sẽ bị bản lưu cũ của sinh viên ghi đè.
 *
 * Khoá vẫn nằm dưới tiền tố `alh:learning-state:` nên nút "Đặt lại dữ liệu demo"
 * xoá được cùng lúc với mọi tài khoản.
 */
export const SHARED_LEARNING_STATE_KEY = `${STORAGE_KEYS.learningState}:__shared`;

export interface PersistedSharedSnapshot {
  version: 1;
  /** Bài tự luận của mọi tài khoản (kèm lịch sử chấm) */
  essaySubmissions: EssaySubmission[];
  /** Tệp đính kèm đã tải lên (giảng viên cũng cần đọc) */
  essayAttachments: EssayAttachment[];
  /* ----------------------------- Mốc 6: dữ liệu dùng chung ----------------------------- */
  /** Diễn đàn: mọi bài hỏi đáp của 4 khoá (giảng viên xác nhận, vote, duyệt...) */
  forumThreads?: ForumQuestion[];
  /** Câu trả lời (bình luận nhúng bên trong) */
  forumAnswers?: ForumAnswer[];
  /** Phiếu bình chọn riêng lẻ (mỗi người một phiếu) */
  forumVotes?: ForumVote[];
  /** Nhóm học tập + thành viên + thử thách */
  studyGroups?: StudyGroup[];
  /** Bài thảo luận trong nhóm */
  groupMessages?: GroupMessage[];
  /** Đóng góp tài liệu cho cộng đồng (chờ duyệt / đã duyệt) */
  contributions?: Contribution[];
  /** Báo cáo vi phạm_pending xử lý của giảng viên/admin */
  moderationReports?: ReportItem[];
  savedAt: string;
}

export function loadSharedSnapshot(): PersistedSharedSnapshot | null {
  if (!isLearningPersistenceEnabled()) return null;
  const snapshot = storage.get<PersistedSharedSnapshot | null>(SHARED_LEARNING_STATE_KEY, null);
  if (!snapshot || snapshot.version !== 1) return null;
  return snapshot;
}

export function saveSharedSnapshot(snapshot: Omit<PersistedSharedSnapshot, 'version' | 'savedAt'>): void {
  if (!isLearningPersistenceEnabled()) return;
  storage.set(SHARED_LEARNING_STATE_KEY, {
    version: 1,
    essaySubmissions: snapshot.essaySubmissions,
    essayAttachments: snapshot.essayAttachments,
    /* — Mốc 6: dữ liệu dùng chung giữa mọi vai trò/khoá — */
    forumThreads: snapshot.forumThreads,
    forumAnswers: snapshot.forumAnswers,
    forumVotes: snapshot.forumVotes,
    studyGroups: snapshot.studyGroups,
    groupMessages: snapshot.groupMessages,
    contributions: snapshot.contributions,
    moderationReports: snapshot.moderationReports,
    savedAt: new Date().toISOString(),
  });
}

/** Xoá kho bản ghi dùng chung */
export function clearSharedSnapshot(): void {
  if (typeof window === 'undefined') return;
  storage.remove(SHARED_LEARNING_STATE_KEY);
}

/* ==================== MỐC 6.1: ẨN DANH BẢNG XẾP HẠNG ==================== */

/**
 * **Kho dùng chung theo TÀI KHOẢN cho tuỳ chọn ẩn danh bảng xếp hạng.**
 *
 * Tại sao tách khỏi snapshot per-user: snapshot học tập là khoá riêng từng
 * tài khoản nên khi người A bật ẩn danh rồi người B nạp trang, B **không đọc
 * được** snapshot của A. Tuỳ chọn này phải được mọi người xem tôn trọng nên
 * lưu ở một khoá dùng chung (map `userId → Ẩn danh?`), snapshot per-user vẫn
 * là bản sao bền của riêng tài khoản đó.
 */
export function loadLeaderboardAnonymityByUser(): Record<string, boolean | null> {
  if (!isLearningPersistenceEnabled()) return {};
  return storage.get<Record<string, boolean | null>>(STORAGE_KEYS.leaderboardAnonymity, {});
}

export function saveLeaderboardAnonymityForUser(userId: string, anonymous: boolean | null): void {
  if (!isLearningPersistenceEnabled()) return;
  const current = loadLeaderboardAnonymityByUser();
  storage.set(STORAGE_KEYS.leaderboardAnonymity, { ...current, [userId]: anonymous });
}

export function clearLeaderboardAnonymity(): void {
  if (typeof window === 'undefined') return;
  storage.remove(STORAGE_KEYS.leaderboardAnonymity);
}

/* ==================== MỐC 7a: CẤU HÌNH AI (kho dùng chung) ==================== */

/**
 * **Cấu hình AI do admin chỉnh** (mốc 7a) — áp dụng cho MỌI tài khoản nên được
 * lưu ở một khoá dùng chung. Đọc trước khi truy vấn phòng đổ vỡ snapshot cũ.
 */
export function loadAiRuntimeConfig(): unknown {
  if (!isAiPersistenceEnabled()) return null;
  return storage.get<unknown>(STORAGE_KEYS.aiConfig, null);
}

export function saveAiRuntimeConfig(config: unknown): void {
  if (!isAiPersistenceEnabled()) return;
  storage.set(STORAGE_KEYS.aiConfig, config);
}

export function clearAiRuntimeConfig(): void {
  if (typeof window === 'undefined') return;
  storage.remove(STORAGE_KEYS.aiConfig);
}

/* ==================== MỐC 7a: KHẢO SÁT SUS ==================== */

/**
 * **Đáp án SUS theo tài khoản** — mỗi tài khoản một bản ghi riêng
 * (`alh:sus:{userId}`). Điểm SUS được tính lại từ bảng đáp án (không tin client).
 */
export interface PersistedSusSnapshot {
  version: 1;
  userId: string;
  fullName: string;
  role: 'student' | 'teacher' | 'admin';
  responses: number[];
  comment?: string;
  submittedAt: string;
}

export function susStateKey(userId: string): string {
  return `${STORAGE_KEYS.susState}:${userId}`;
}

export function loadSusSnapshot(userId: string): PersistedSusSnapshot | null {
  if (!isAiPersistenceEnabled()) return null;
  const snapshot = storage.get<PersistedSusSnapshot | null>(susStateKey(userId), null);
  if (!snapshot || snapshot.version !== 1 || snapshot.userId !== userId) return null;
  return snapshot;
}

export function saveSusSnapshot(snapshot: Omit<PersistedSusSnapshot, 'version'>): void {
  if (!isAiPersistenceEnabled()) return;
  storage.set(susStateKey(snapshot.userId), { version: 1, ...snapshot } satisfies PersistedSusSnapshot);
}

/** Đọc TẤT CẢ đáp án SUS có trong kho (để dựng số liệu tổng hợp cho admin) */
export function loadAllSusSnapshots(): PersistedSusSnapshot[] {
  if (!isAiPersistenceEnabled()) return [];
  const prefix = `${STORAGE_KEYS.susState}:`;
  const results: PersistedSusSnapshot[] = [];
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key || !key.startsWith(prefix)) continue;
      const snapshot = storage.get<PersistedSusSnapshot | null>(key, null);
      if (snapshot && snapshot.version === 1) results.push(snapshot);
    }
  } catch {
    /* bỏ qua: chế độ riêng tư chặn localStorage */
  }
  return results;
}

/** Xoá SUS của mọi tài khoản (đặt lại dữ liệu demo) */
export function clearAllSusSnapshots(): void {
  if (typeof window === 'undefined') return;
  try {
    const prefix = `${STORAGE_KEYS.susState}:`;
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    /* bỏ qua */
  }
}

export function loadLearningSnapshot(userId: string): PersistedLearningSnapshot | null {
  if (!isLearningPersistenceEnabled()) return null;
  const snapshot = storage.get<PersistedLearningSnapshot | null>(learningStateKey(userId), null);
  if (!snapshot || snapshot.version !== 1 || snapshot.userId !== userId) return null;
  return snapshot;
}

export function saveLearningSnapshot(snapshot: PersistedLearningSnapshot): void {
  if (!isLearningPersistenceEnabled()) return;
  storage.set(learningStateKey(snapshot.userId), { ...snapshot, savedAt: new Date().toISOString() });
}

/**
 * **Chống mất dữ liệu XP khi hành động mang thưởng cho người khác** (mốc 6):
 * khi giảng viên duyệt đóng góp / chấp nhận đáp án, sự kiện XP cần nằm trong
 * snapshot của **người nhận**, không phải người thực hiện hành động.
 * Ghi trực tiếp vào snapshot của người nhận (idempotent theo `event.id`).
 */
export function recordEventForUser(userId: string, event: LearningEvent): void {
  if (!isLearningPersistenceEnabled()) return;
  const snapshot = loadLearningSnapshot(userId);
  const events = snapshot?.learningEvents ?? [];
  if (events.some((item) => item.id === event.id)) return;
  /* Snapshot có thể chưa tồn tại (tài khoản mới): nạp tối thiểu — mọi trường
     khác mà `applySnapshot` đọc đều có giá trị dự phòng (`?? []`). */
  const base =
    snapshot ??
    ({
      version: 1 as const,
      userId,
      learningEvents: [],
    } as unknown as PersistedLearningSnapshot);
  saveLearningSnapshot({ ...base, learningEvents: [...events, event] });
}

/** Xoá trạng thái học tập của một tài khoản */
export function clearLearningSnapshot(userId: string): void {
  if (typeof window === 'undefined') return;
  storage.remove(learningStateKey(userId));
}

/** Xoá trạng thái học tập của mọi tài khoản (nút "Đặt lại dữ liệu demo") */
export function clearAllLearningSnapshots(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!window.localStorage) return;
    const prefix = `${STORAGE_KEYS.learningState}:`;
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    /* bỏ qua: chế độ riêng tư chặn localStorage */
  }
}
