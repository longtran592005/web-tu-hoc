import type { AppSettings, AiAnswerOrigin, BadgeDefinition, XpRule, XpSource } from '@/types';

/** Khoá lưu trữ cục bộ (đều có tiền tố để tránh xung đột) */
export const STORAGE_KEYS = {
  settings: 'alh:settings',
  theme: 'alh:theme',
  locale: 'alh:locale',
  sidebar: 'alh:sidebar',
  /** Khoá phiên mock (chỉ dùng khi NEXT_PUBLIC_USE_MOCK=true) */
  mockSession: 'alh:mock-session',
  /** Khoá độc quyền ghi nhận thời gian học giữa các tab */
  studyLock: 'alh:study-lock',
  /** Hàng đợi heartbeat khi mất mạng */
  heartbeatQueue: 'alh:heartbeat-queue',
  searchHistory: 'alh:search-history',
  documentFilters: 'alh:document-filters',
  libraryView: 'alh:library-view',
  bookmarkFilters: 'alh:bookmark-filters',
  statsRange: 'alh:stats-range',
  lectureNoteDraft: 'alh:lecture-note-draft',
  videoSettings: 'alh:video-settings',
  aiDraft: 'alh:ai-draft',
  /** Trạng thái tiện ích AI cố vấn (hội thoại đang mở, chế độ, phạm vi) */
  advisorPrefs: 'alh:advisor-prefs',
  /** Dữ liệu AI mốc 3 lưu bền ở chế độ mock (hội thoại, quota, cache, FAQ, phiếu chuyển GV) */
  aiState: 'alh:ai-state',
  /** Dữ liệu học tập mốc 4 lưu bền ở chế độ mock (bộ thẻ, lịch sử ôn, bài làm, lộ trình, khảo sát) */
  learningState: 'alh:learning-state',
  /** Bản nháp phiên làm bài (sessionStorage, mất khi đóng tab) */
  quizDraft: 'alh:quiz-draft',
  /** Bản nháp bài kiểm tra đầu vào (sessionStorage) */
  placementDraft: 'alh:placement-draft',
  /** Bộ lọc sơ đồ kiến thức */
  graphFilters: 'alh:graph-filters',
  /** Bộ lọc danh sách bài luyện code (mốc 5) */
  codeFilters: 'alh:code-filters',
  /** Tuỳ chọn hiển thị của lộ trình */
  roadmapView: 'alh:roadmap-view',
  pomodoro: 'alh:pomodoro',
  tourDone: 'alh:tour-done',
  /** Mốc 6.1: tuỳ chọn ẩn danh bảng xếp hạng theo tài khoản (kho dùng chung giữa các tài khoản) */
  leaderboardAnonymity: 'alh:leaderboard-anonymity',
  /** Mốc 7a: cấu hình AI do admin chỉnh (kho dùng chung — áp dụng cho mọi tài khoản) */
  aiConfig: 'alh:ai-config',
  /** Mốc 7a: khảo sát SUS của từng tài khoản (snapshot theo user) */
  susState: 'alh:sus',
} as const;

/** Sự kiện nội bộ khi backend trả 401 — listener sẽ xoá phiên và đưa về login. */
export const SESSION_EXPIRED_EVENT = 'alh:session-expired';

export const DEFAULT_PAGE_SIZE = 12;
export const ADMIN_PAGE_SIZE = 20;
export const SEARCH_PAGE_SIZE = 8;

/** Giới hạn tải lên */
export const FILE_LIMITS = {
  document: {
    maxSizeMb: 50,
    extensions: ['.pdf', '.docx', '.pptx', '.txt', '.md'],
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'text/markdown',
    ],
  },
  video: {
    maxSizeMb: 500,
    extensions: ['.mp4', '.webm', '.m4v'],
    mimeTypes: ['video/mp4', 'video/webm', 'video/x-m4v'],
  },
  subtitle: {
    maxSizeMb: 2,
    extensions: ['.srt', '.vtt'],
    mimeTypes: ['text/plain', 'text/vtt', 'application/x-subrip'],
  },
} as const;

/** Giới hạn ký tự cho ô nhập của AI (mục 8: cắt gọn input gửi lên) */
export const AI_INPUT_MAX_CHARS = 1500;
export const AI_CODE_SNIPPET_MAX_CHARS = 1500;
/** Số dòng code tối đa gửi lên ở chế độ "Giải thích code" */
export const AI_CODE_MAX_LINES = 120;

/** Số token ước tính cho mỗi 1000 ký tự (dùng hiển thị chi phí) */
export const TOKENS_PER_1000_CHARS = 250;

/** Số câu hỏi tương tự gợi ý trước khi gọi AI */
export const SIMILAR_QUESTIONS_LIMIT = 3;

/**
 * Ngưỡng và nhịp của AI cố vấn (mốc 3).
 * Giá/token ước tính dùng để dựng AiUsageLog trong mock.
 */
export const AI_QUOTA = {
  /** Đổi màu chip khi còn ≤ 20% số lượt */
  lowPercent: 0.2,
  /** Mức cảnh báo đỏ khi còn ≤ 5 lượt */
  criticalRemaining: 5,
} as const;

export const AI_STREAM = {
  /** Độ trễ giữa hai gói token (ms) khi phát streaming giả lập */
  tokenDelayMs: 14,
  /** Số từ mỗi gói token */
  chunkWords: 3,
  /** Độ trễ trước khi bắt đầu trả lời (ms) */
  startDelayMs: 320,
} as const;

export const AI_SIMILAR = {
  /** Thời gian chờ trước khi gợi ý câu hỏi tương tự sau khi người dùng gõ */
  debounceMs: 400,
  /** Số ký tự tối thiểu mới bắt đầu gợi ý */
  minChars: 8,
} as const;

/** Bảng giá token ước tính của mock (USD / 1000 token) */
export const AI_MOCK_PRICING = {
  'small-rag-v2': 0.0012,
  'strong-v3': 0.009,
} as const;

/** Chế độ hội thoại hiển thị trong bộ chọn */
export const AI_CHAT_MODES = ['rag', 'socratic', 'code-explain', 'career-advice'] as const;

/** Phạm vi tìm kiếm hiển thị trong bộ chọn */
export const AI_SEARCH_SCOPES = ['all', 'school-only', 'personal-only', 'course', 'document'] as const;

/** Số lượt gợi ý Socratic tối thiểu trước khi cho xem đáp án */
export const SOCRATIC_HINTS_BEFORE_ANSWER = 2;

/** Ngưỡng mặc định cho đồng hồ chống gian lận */
export const ANTI_CHEAT = {  /** Cảnh báo khi tốc độ phát > 2x kéo dài */
  maxPlaybackRate: 2,
  /** Số lần tua tối đa trong 1 phút trước khi đánh dấu nghi vấn */
  maxSeeksPerMinute: 12,
  /** Thời gian tối thiểu của một phiên học được tính XP (giây) */
  minSessionSecondsForXp: 60,
  /** Số phút học tối đa được cộng XP mỗi ngày */
  dailyXpCapMinutes: 300,
} as const;

/** Cấu hình trình phát video (mốc 2) */
export const VIDEO_PLAYER = {
  /** Các mức tốc độ phát cho phép */
  playbackRates: [0.75, 1, 1.25, 1.5, 2] as const,
  /** Bước nhảy khi bấm ←/→ (giây) */
  skipSeconds: 5,
  /** Bước nhảy khi bấm J/L (giây) */
  jumpSeconds: 10,
  /** Bước nhảy khi bấm ↑/↓ (âm lượng) */
  volumeStep: 0.1,
  /** Bước tua nhanh khi kéo thanh tiến trình (giây) */
  scrubStepSeconds: 15,
  /** Thời gian chờ tối đa để nạp YouTube IFrame API trước khi báo lỗi (ms) */
  youTubeApiTimeoutMs: 8_000,
  /** Khoảng tự động lưu vị trí xem dở (ms) */
  progressSaveIntervalMs: 10_000,
  /** Số giây tối thiểu để ghi nhớ vị trí xem dở (tránh lưu ở giây 0) */
  minResumeSeconds: 5,
} as const;

/** Số dòng transcript hiển thị quanh dòng hiện tại */
export const TRANSCRIPT_OVERSCAN = 6;

/** Cấu hình mặc định của ứng dụng (lưu vào localStorage) */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  locale: 'vi',
  theme: 'system',
  reducedMotion: false,
  sidebarCollapsed: false,
  fontScale: 'md',
  emailNotifications: true,
  autoPlayNextVideo: false,
  transcriptLanguage: 'vi',
  videoDefaultQuality: 'auto',
  playbackRate: 1,
  pomodoro: {
    focusMinutes: 25,
    breakMinutes: 5,
    longBreakMinutes: 15,
    sessionsBeforeLongBreak: 4,
  },
  study: {
    dailyTargetMinutes: 90,
    weeklyTargetMinutes: 600,
    idleTimeoutMinutes: 5,
    completionThreshold: 80,
    trackOnlyWhenFocused: true,
  },
  ai: {
    defaultMode: 'rag',
    defaultScope: 'all',
    preferCached: true,
    showOriginBadges: true,
    streamResponses: true,
    inputLimit: 1500,
    suggestBeforeSend: true,
    preferFreeChannels: true,
  },
};

/**
 * Metadata hiển thị cho nhãn nguồn trả lời của AI (minh bạch tiết kiệm AI).
 * `labelKey` là khoá i18n, `billed` cho biết có tốn quota hay không.
 */
export const AI_ORIGIN_META: Record<
  AiAnswerOrigin,
  {
    labelKey: string;
    descriptionKey: string;
    icon: string;
    tone: 'success' | 'info' | 'warning' | 'muted' | 'primary' | 'destructive';
    billed: boolean;
  }
> = {
  faq: {
    labelKey: 'ai.origin.faq',
    descriptionKey: 'ai.originHint.faq',
    icon: 'help-circle',
    tone: 'success',
    billed: false,
  },
  cache: {
    labelKey: 'ai.origin.cache',
    descriptionKey: 'ai.originHint.cache',
    icon: 'database',
    tone: 'info',
    billed: false,
  },
  forum: {
    labelKey: 'ai.origin.forum',
    descriptionKey: 'ai.originHint.forum',
    icon: 'users',
    tone: 'info',
    billed: false,
  },
  'document-small-model': {
    labelKey: 'ai.origin.documentSmallModel',
    descriptionKey: 'ai.originHint.documentSmallModel',
    icon: 'file-text',
    tone: 'primary',
    billed: true,
  },
  'strong-model': {
    labelKey: 'ai.origin.strongModel',
    descriptionKey: 'ai.originHint.strongModel',
    icon: 'sparkles',
    tone: 'warning',
    billed: true,
  },
  'no-context': {
    labelKey: 'ai.origin.noContext',
    descriptionKey: 'ai.originHint.noContext',
    icon: 'search-x',
    tone: 'muted',
    billed: false,
  },
  refused: {
    labelKey: 'ai.origin.refused',
    descriptionKey: 'ai.originHint.refused',
    icon: 'shield-alert',
    tone: 'destructive',
    billed: false,
  },
  'document-retrieval': {
    labelKey: 'ai.origin.documentRetrieval',
    descriptionKey: 'ai.originHint.documentRetrieval',
    icon: 'search',
    tone: 'muted',
    billed: false,
  },
};

/** Chu kỳ làm mới dữ liệu của TanStack Query (ms) */
export const QUERY_STALE_TIME = {
  short: 15_000,
  medium: 60_000,
  long: 5 * 60_000,
  static: 30 * 60_000,
} as const;

export const XP_PER_MINUTE_STUDY = 2;
export const XP_FLASHCARD_REVIEW = 3;
export const XP_QUIZ_PASS = 40;
export const XP_CODE_SOLVED = 60;

export const POMODORO_PRESETS = [
  { label: '25 / 5', focusMinutes: 25, breakMinutes: 5, longBreakMinutes: 15, sessionsBeforeLongBreak: 4 },
  { label: '50 / 10', focusMinutes: 50, breakMinutes: 10, longBreakMinutes: 25, sessionsBeforeLongBreak: 3 },
  { label: '15 / 3', focusMinutes: 15, breakMinutes: 3, longBreakMinutes: 10, sessionsBeforeLongBreak: 5 },
];

/* ============================ MỐC 4 — HỌC TẬP THÍCH ỨNG ============================ */

/**
 * Tham số thuật toán SM-2 (`src/lib/sm2.ts`).
 * Chỉ số chất lượng trả lời: Quên = 1, Khó = 3, Được = 4, Dễ = 5.
 */
export const SM2 = {
  /** Hệ số dễ khởi tạo */
  initialEaseFactor: 2.5,
  /** Sàn hệ số dễ */
  minEaseFactor: 1.3,
  /** Khoảng cách của lần ôn đúng đầu tiên (ngày) */
  firstIntervalDays: 1,
  /** Khoảng cách của lần ôn đúng thứ hai (ngày) */
  secondIntervalDays: 6,
  /** Thưởng thêm cho nút "Dễ" (hệ số nhân vào khoảng cách) */
  easyBonus: 1.3,
  /** Khoảng cách gán lại sau khi quên (ngày) */
  lapseIntervalDays: 1,
  /** Ngưỡng chất lượng để coi là trả lời đúng */
  passQuality: 3,
} as const;

/** Tuỳ chọn ôn tập mặc định (lưu theo tài khoản) */
export const FLASHCARD_DEFAULTS = {
  newCardsPerDay: 20,
  maxCardsPerSession: 60,
  showHintBeforeAnswer: false,
  autoAdvanceSeconds: 0,
  dueFirst: true,
} as const;

/** Giới hạn nhập CSV cho bộ thẻ */
export const FLASHCARD_IMPORT = {
  maxRows: 500,
  /** Cột bắt buộc: front;back;hint;tags */
  columns: ['front', 'back', 'hint', 'tags'] as const,
} as const;

/** Điểm thành thạo: trọng số và ngưỡng xếp mức (0-100) */
export const MASTERY = {
  /** Từ mức này trở lên coi là "vững" */
  strongScore: 75,
  /** Dưới mức này (mà đã có hoạt động) coi là "yếu" */
  weakScore: 45,
  /** Chưa có hoạt động nào ⇒ "chưa học" */
  minActivityForLearning: 1,
  /** Trọng số từng bằng chứng (tổng = 1) */
  weights: {
    quizAccuracy: 0.4,
    placementScore: 0.15,
    flashcardRetention: 0.25,
    coverageRatio: 0.2,
    /** Bằng chứng bài code đạt (mốc 5) */
    codeSolved: 0.2,
  },
  /** Hệ số nhân vào bằng chứng code khi người học đã xem lời giải */
  codeSolutionViewedPenalty: 0.5,
  /** Suy giảm theo thời gian: mỗi tuần không tương tác */
  decayPerWeek: 0.06,
  /** Mức suy giảm tối đa (0-1) */
  maxDecay: 0.35,
  /** Sau bao nhiêu ngày không tương tác thì bắt đầu suy giảm */
  decayAfterDays: 14,
} as const;

/* ============================ MỐC 5 — LUYỆN CODE & TỰ LUẬN ============================ */

/** Giới hạn và nhịp của trình luyện code (mốc 5, mục 1 & 3) */
export const CODE_JUDGE = {
  /** Kích thước mã nguồn tối đa được chấp nhận (ký tự) */
  maxCodeChars: 20_000,
  /** Số dòng tối đa (bảo vệ payload) */
  maxCodeLines: 500,
  /** Kích thước stdout/stderr hiển thị — phần vượt bị cắt */
  maxOutputChars: 4_000,
  /** Thời gian chờ tối thiểu giữa hai lần nộp, tính bằng giây */
  submitCooldownSeconds: 10,
  /** Nhịp tự lưu bản nháp code (ms) */
  draftAutosaveMs: 1_200,
  /** Số lần nộp tối thiểu trước khi cho xem lời giải */
  defaultMinSubmissionsForSolution: 2,
  /** Số dòng code quanh vị trí lỗi gửi cho AI giải thích */
  explainContextLines: 40,
  /** Số dòng code tối đa AI được phép trả về (guard chống viết lại bài) */
  explainMaxAnswerLines: 12,
  /** Số test tối đa chạy trong một lần nộp */
  maxTestCases: 40,
  /** Thời gian chờ tối đa khi chạy JavaScript trong Web Worker (ms) */
  workerTimeoutMs: 4_000,
  /** Bộ nhớ giả lập cấp cho mỗi tiến trình (MB) */
  defaultMemoryMb: 64,
  /** Thời gian chạy tối đa mỗi test (ms) */
  defaultTimeLimitMs: 2_000,
} as const;

/** Giới hạn soạn bài tự luận (mốc 5, mục 5) */
export const ESSAY = {
  /** Số từ tối đa cho phép (cứng) */
  hardWordLimit: 5_000,
  /** Kích thước tệp đính kèm tối đa (MB) */
  maxAttachmentMb: 20,
  attachmentExtensions: ['.pdf', '.docx'],
  attachmentMimeTypes: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  /** Số lần nộp lại mặc định */
  defaultMaxSubmissions: 3,
  /** Thời gian tự lưu nháp (ms) */
  autosaveMs: 1_200,
  /** Số ký tự nội dung tối đa gửi cho AI khi chấm */
  aiContentMaxChars: 6_000,
} as const;

/** Cấu hình trắc nghiệm */
export const QUIZ = {
  /** Số câu mặc định của một lượt luyện tập */
  defaultQuestionCount: 10,
  /** Số câu tối đa cho phép chọn */
  maxQuestionCount: 50,
  /** Thời gian mặc định (phút) */
  defaultDurationMinutes: 15,
  /** Thời gian tính theo mỗi câu khi tự sinh đề thi (phút/câu) */
  minutesPerQuestion: 1.5,
  /** % điểm đạt */
  passPercent: 60,
  /** Phạm vi hạt giống xáo trộn (để tái lập đề) */
  seedRange: 1_000_000,
  /** Thời gian tối đa cho một câu trước khi bị coi là "quá chậm" (giây) */
  slowAnswerSeconds: 120,
} as const;

/** Cấu hình bài kiểm tra đầu vào (chọn câu thích ứng, logic thuần) */
export const PLACEMENT = {
  /** Số câu tối đa của một bài */
  maxQuestions: 10,
  /** Số câu tối thiểu trước khi được phép dừng */
  minQuestions: 6,
  /** Số câu dự trữ lấy từ ngân hàng câu hỏi */
  poolSize: 14,
  /** Độ khó khởi điểm */
  startDifficulty: 'medium',
  /** Độ khó tăng/giảm sau mỗi câu */
  difficultyLadder: ['easy', 'medium', 'hard'],
  /** Phải phủ ít nhất từng này chủ đề (hoặc hết câu hỏi) */
  topicCoverageTarget: 4,
  /** Ngưỡng xếp mức trình độ (% điểm) */
  levels: {
    /** ≥ ngưỡng này ⇒ Giỏi */
    advanced: 80,
    /** ≥ ngưỡng này ⇒ Khá */
    good: 65,
    /** ≥ ngưỡng này ⇒ Trung bình */
    intermediate: 45,
    /** Dưới ngưỡng ⇒ Cơ bản */
  },
  /** Số tài liệu đề xuất cho mỗi điểm yếu */
  suggestionsPerWeakness: 3,
} as const;

/** Cấu hình sinh lộ trình theo luật (miễn phí) */
export const ROADMAP = {
  /** Các mức số giờ rảnh mỗi tuần cho phép chọn */
  weeklyMinutesOptions: [180, 300, 420, 600, 900] as const,
  /** Số tuần tối đa của một lộ trình */
  maxWeeks: 12,
  /** Số mục tối đa mỗi mốc tuần */
  maxItemsPerMilestone: 6,
  /** Số phút mặc định cho mỗi loại mục */
  minutesByType: {
    document: 60,
    video: 45,
    quiz: 25,
    flashcard: 30,
    code: 50,
    essay: 45,
    project: 180,
    revision: 40,
  },
  /** Hệ số giảm cho khái niệm đã vững */
  strongConceptFactor: 0.35,
  /** Hệ số tăng cho khái niệm yếu phát hiện từ bài kiểm tra đầu vào */
  weakConceptFactor: 1.4,
  /** Số khái niệm tối đa trong một lộ trình */
  maxConcepts: 18,
} as const;

/** Cấu hình cố vấn nghề nghiệp (logic thuần, không gọi AI) */
export const CAREER = {
  /** Trọng số giữa sở thích (khảo sát) và năng lực (thành thạo khái niệm) */
  weights: { interest: 0.45, mastery: 0.55 },
  /** Số hướng nghề hiển thị đầy đủ chi tiết */
  topTracks: 3,
  /** Ngưỡng kỹ năng còn thiếu */
  gapThresholds: { low: 25, medium: 55 },
  /** Số câu hỏi của bài khảo sát */
  surveyQuestionCount: 12,
} as const;

/** Bố cục đồ thị kiến thức (thuật toán xếp tầng thuần, không dùng thư viện ngoài) */
export const KNOWLEDGE_GRAPH = {
  nodeWidth: 220,
  nodeHeight: 76,
  /** Khoảng cách ngang giữa hai tầng */
  layerGapX: 300,
  /** Khoảng cách dọc giữa hai node cùng tầng */
  nodeGapY: 40,
  /** Thu phóng */
  minZoom: 0.25,
  maxZoom: 1.75,
} as const;

/** Loại hoạt động học được ghi nhận thời gian (khớp `useStudyTracker`) */
export const STUDY_ACTIVITY_LABELS = ['document', 'video', 'quiz', 'flashcard'] as const;

export const SUPPORTED_LOCALES = ['vi', 'en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/* =========================================================================================== */
/* ===================== MỐC 6 — TRÒ CHƠI HOÁ, CỘNG ĐỒNG, CÔNG CỤ =========================== */
/* =========================================================================================== */

/**
 * **Bảng quy tắc XP** (mốc 6, mục 1).
 *
 * Mọi nguồn XP khai báo đủ "van chống lạm dụng":
 *  - `minEffectiveMinutes` + `requireEffectiveStudyTime` ⇒ chỉ cộng khi ngày đó có thời gian học
 *    hiệu quả đủ ngưỡng (chống bấm bừa / chạy lâu không học);
 *  - `dailyCapXp` / `dailyCapUnits` ⇒ trần mỗi ngày theo **giờ Việt Nam**;
 *  - `uniquePerItemPerDay` ⇒ cùng thẻ/code mỗi ngày chỉ tính một lần;
 *  - `uniquePerItemTotal` ⇒ cùng một bài chỉ cộng **một lần tổng cộng** (ví dụ code đạt, trắc
 *    nghiệm đạt);
 *  - `priority` ⇒ khi nhiều nguồn cùng lúc, nguồn ưu tiên cao thắng (tránh cộng đôi).
 *
 * `lib/xp.ts` đọc bảng này và có unit test cho **từng** quy tắc.
 */
export const XP_RULES: Record<XpSource, XpRule> = {
  'study-video': {
    id: 'study-video',
    xpPerUnit: 2,
    unit: 'minute',
    dailyCapXp: 120,
    dailyCapUnits: 60,
    minEffectiveMinutes: 5,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: false,
    requireEffectiveStudyTime: true,
    priority: 10,
    enabled: true,
  },
  'study-document': {
    id: 'study-document',
    xpPerUnit: 2,
    unit: 'minute',
    dailyCapXp: 120,
    dailyCapUnits: 60,
    minEffectiveMinutes: 5,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: false,
    requireEffectiveStudyTime: true,
    priority: 10,
    enabled: true,
  },
  'flashcard-review': {
    id: 'flashcard-review',
    xpPerUnit: 3,
    unit: 'item',
    dailyCapXp: 90,
    dailyCapUnits: 30,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: true,
    uniquePerItemTotal: false,
    requireEffectiveStudyTime: false,
    priority: 8,
    enabled: true,
  },
  'quiz-pass': {
    id: 'quiz-pass',
    xpPerUnit: 40,
    unit: 'event',
    dailyCapXp: 80,
    dailyCapUnits: 2,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 9,
    enabled: true,
  },
  'quiz-perfect': {
    id: 'quiz-perfect',
    xpPerUnit: 30,
    unit: 'event',
    dailyCapXp: 60,
    dailyCapUnits: 2,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 8,
    enabled: true,
  },
  'code-solved': {
    id: 'code-solved',
    xpPerUnit: 60,
    unit: 'event',
    dailyCapXp: 180,
    dailyCapUnits: 6,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 9,
    enabled: true,
  },
  'essay-submitted': {
    id: 'essay-submitted',
    xpPerUnit: 30,
    unit: 'event',
    dailyCapXp: 60,
    dailyCapUnits: 2,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 7,
    enabled: true,
  },
  'roadmap-item': {
    id: 'roadmap-item',
    xpPerUnit: 15,
    unit: 'item',
    dailyCapXp: 90,
    dailyCapUnits: 6,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 6,
    enabled: true,
  },
  'daily-quest': {
    id: 'daily-quest',
    xpPerUnit: 20,
    unit: 'event',
    dailyCapXp: 20,
    dailyCapUnits: 1,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: true,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 1,
    enabled: true,
  },
  'weekly-quest': {
    id: 'weekly-quest',
    xpPerUnit: 60,
    unit: 'event',
    dailyCapXp: 60,
    dailyCapUnits: 1,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: true,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 1,
    enabled: true,
  },
  'streak-bonus': {
    id: 'streak-bonus',
    xpPerUnit: 10,
    unit: 'event',
    dailyCapXp: 10,
    dailyCapUnits: 1,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: true,
    uniquePerItemTotal: false,
    requireEffectiveStudyTime: false,
    priority: 2,
    enabled: true,
  },
  'community-answer-accepted': {
    id: 'community-answer-accepted',
    xpPerUnit: 50,
    unit: 'event',
    dailyCapXp: 100,
    dailyCapUnits: 2,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 7,
    enabled: true,
  },
  'document-contribution': {
    id: 'document-contribution',
    xpPerUnit: 40,
    unit: 'event',
    dailyCapXp: 80,
    dailyCapUnits: 2,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 7,
    enabled: true,
  },
  'placement-test': {
    id: 'placement-test',
    xpPerUnit: 35,
    unit: 'event',
    dailyCapXp: 35,
    dailyCapUnits: 1,
    minEffectiveMinutes: 0,
    uniquePerItemPerDay: false,
    uniquePerItemTotal: true,
    requireEffectiveStudyTime: false,
    priority: 6,
    enabled: true,
  },
} as const;

/** Hệ số nhân XP theo độ khó bài code (payload `difficulty`) */
export const XP_CODE_DIFFICULTY_MULTIPLIER = { easy: 1, medium: 1.3, hard: 1.6 } as const;

/** Đường cong cấp độ (mốc 6, mục 1) — `lib/levels.ts` đọc bảng này */
export const XP_LEVELS = [
  { level: 1, minXp: 0, nameKey: 'gamification.levels.novice', icon: 'sprout' },
  { level: 2, minXp: 100, nameKey: 'gamification.levels.beginner', icon: 'book-open' },
  { level: 3, minXp: 250, nameKey: 'gamification.levels.student', icon: 'graduation-cap' },
  { level: 4, minXp: 450, nameKey: 'gamification.levels.diligent', icon: 'bookmark' },
  { level: 5, minXp: 700, nameKey: 'gamification.levels.focused', icon: 'target' },
  { level: 6, minXp: 1_000, nameKey: 'gamification.levels.disciplined', icon: 'shield' },
  { level: 7, minXp: 1_350, nameKey: 'gamification.levels.advanced', icon: 'award' },
  { level: 8, minXp: 1_750, nameKey: 'gamification.levels.expert', icon: 'star' },
  { level: 9, minXp: 2_200, nameKey: 'gamification.levels.master', icon: 'crown' },
  { level: 10, minXp: 2_700, nameKey: 'gamification.levels.legend', icon: 'trophy' },
] as const;

/** Huy hiệu (mốc 6, mốc 1) — 24 huy hiệu, mỗi huy hiệu có tiêu chí rõ ràng */
export const BADGE_CATALOG: BadgeDefinition[] = [
  { code: 'first-steps', nameKey: 'gamification.badges.firstSteps', descriptionKey: 'gamification.badges.firstStepsDesc', category: 'study', rarity: 'common', metric: 'studyDays', target: 1, icon: 'footprints' },
  { code: 'steady', nameKey: 'gamification.badges.steady', descriptionKey: 'gamification.badges.steadyDesc', category: 'streak', rarity: 'common', metric: 'streak', target: 3, icon: 'flame' },
  { code: 'week-streak', nameKey: 'gamification.badges.weekStreak', descriptionKey: 'gamification.badges.weekStreakDesc', category: 'streak', rarity: 'rare', metric: 'streak', target: 7, icon: 'flame-kindling' },
  { code: 'unstoppable', nameKey: 'gamification.badges.unstoppable', descriptionKey: 'gamification.badges.unstoppableDesc', category: 'streak', rarity: 'epic', metric: 'streak', target: 14, icon: 'zap' },
  { code: 'marathon', nameKey: 'gamification.badges.marathon', descriptionKey: 'gamification.badges.marathonDesc', category: 'streak', rarity: 'legendary', metric: 'streak', target: 30, icon: 'medal' },
  { code: 'scholar', nameKey: 'gamification.badges.scholar', descriptionKey: 'gamification.badges.scholarDesc', category: 'study', rarity: 'common', metric: 'totalMinutes', target: 600, icon: 'book-open' },
  { code: 'bookworm', nameKey: 'gamification.badges.bookworm', descriptionKey: 'gamification.badges.bookwormDesc', category: 'study', rarity: 'rare', metric: 'totalMinutes', target: 1_800, icon: 'library' },
  { code: 'reviewer', nameKey: 'gamification.badges.reviewer', descriptionKey: 'gamification.badges.reviewerDesc', category: 'mastery', rarity: 'common', metric: 'cardsReviewed', target: 50, icon: 'layers' },
  { code: 'memory-master', nameKey: 'gamification.badges.memoryMaster', descriptionKey: 'gamification.badges.memoryMasterDesc', category: 'mastery', rarity: 'epic', metric: 'cardsReviewed', target: 300, icon: 'brain' },
  { code: 'coder', nameKey: 'gamification.badges.coder', descriptionKey: 'gamification.badges.coderDesc', category: 'mastery', rarity: 'rare', metric: 'codeSolved', target: 5, icon: 'code-2' },
  { code: 'algorithmist', nameKey: 'gamification.badges.algorithmist', descriptionKey: 'gamification.badges.algorithmistDesc', category: 'mastery', rarity: 'epic', metric: 'codeSolved', target: 15, icon: 'binary' },
  { code: 'quiz-hero', nameKey: 'gamification.badges.quizHero', descriptionKey: 'gamification.badges.quizHeroDesc', category: 'mastery', rarity: 'common', metric: 'quizPassed', target: 5, icon: 'list-checks' },
  { code: 'perfect-score', nameKey: 'gamification.badges.perfectScore', descriptionKey: 'gamification.badges.perfectScoreDesc', category: 'challenge', rarity: 'epic', metric: 'perfectScores', target: 1, icon: 'sparkles' },
  { code: 'essay-writer', nameKey: 'gamification.badges.essayWriter', descriptionKey: 'gamification.badges.essayWriterDesc', category: 'mastery', rarity: 'rare', metric: 'essaysGraded', target: 3, icon: 'pen-line' },
  { code: 'helper', nameKey: 'gamification.badges.helper', descriptionKey: 'gamification.badges.helperDesc', category: 'social', rarity: 'common', metric: 'forumAccepted', target: 3, icon: 'hand-helping' },
  { code: 'mentor', nameKey: 'gamification.badges.mentor', descriptionKey: 'gamification.badges.mentorDesc', category: 'social', rarity: 'epic', metric: 'forumAccepted', target: 10, icon: 'graduation-cap' },
  { code: 'teacher-favorite', nameKey: 'gamification.badges.teacherFavorite', descriptionKey: 'gamification.badges.teacherFavoriteDesc', category: 'social', rarity: 'rare', metric: 'forumVerified', target: 3, icon: 'badge-check' },
  { code: 'contributor', nameKey: 'gamification.badges.contributor', descriptionKey: 'gamification.badges.contributorDesc', category: 'contribution', rarity: 'rare', metric: 'contributionsApproved', target: 1, icon: 'package-plus' },
  { code: 'curator', nameKey: 'gamification.badges.curator', descriptionKey: 'gamification.badges.curatorDesc', category: 'contribution', rarity: 'epic', metric: 'contributionsApproved', target: 3, icon: 'archive' },
  { code: 'leaderboard-top', nameKey: 'gamification.badges.leaderboardTop', descriptionKey: 'gamification.badges.leaderboardTopDesc', category: 'challenge', rarity: 'epic', metric: 'leaderboardRank', target: 3, icon: 'trophy' },
  { code: 'level-10', nameKey: 'gamification.badges.level10', descriptionKey: 'gamification.badges.level10Desc', category: 'challenge', rarity: 'legendary', metric: 'level', target: 10, icon: 'crown' },
  { code: 'quest-master', nameKey: 'gamification.badges.questMaster', descriptionKey: 'gamification.badges.questMasterDesc', category: 'challenge', rarity: 'rare', metric: 'questsCompleted', target: 20, icon: 'list-todo' },
  { code: 'pomodoro-fan', nameKey: 'gamification.badges.pomodoroFan', descriptionKey: 'gamification.badges.pomodoroFanDesc', category: 'study', rarity: 'common', metric: 'pomodoroSessions', target: 20, icon: 'timer' },
  { code: 'note-taker', nameKey: 'gamification.badges.noteTaker', descriptionKey: 'gamification.badges.noteTakerDesc', category: 'study', rarity: 'common', metric: 'notesCreated', target: 10, icon: 'sticky-note' },
];

/** Mẫu nhiệm vụ (mốc 6, mục 1) — `lib/quests.ts` sinh nhiệm vụ theo trạng thái học */
export const QUEST_TEMPLATES = {
  daily: [
    { id: 'daily-due-cards', metric: 'dueCardsReviewed', target: 5, unit: 'thẻ', xpReward: 20, quotaReward: 0 },
    { id: 'daily-code', metric: 'codeAttemptsToday', target: 2, unit: 'bài', xpReward: 20, quotaReward: 0 },
    { id: 'daily-study-time', metric: 'studyMinutesToday', target: 20, unit: 'phút', xpReward: 20, quotaReward: 0 },
    { id: 'daily-quiz', metric: 'quizAnsweredToday', target: 5, unit: 'câu', xpReward: 20, quotaReward: 0 },
  ],
  weekly: [
    { id: 'weekly-code-solved', metric: 'codeSolvedThisWeek', target: 5, unit: 'bài', xpReward: 60, quotaReward: 0 },
    { id: 'weekly-cards', metric: 'cardsReviewedThisWeek', target: 40, unit: 'thẻ', xpReward: 60, quotaReward: 0 },
    { id: 'weekly-forum', metric: 'forumAnswersThisWeek', target: 2, unit: 'câu', xpReward: 60, quotaReward: 0 },
    { id: 'weekly-study-time', metric: 'studyMinutesThisWeek', target: 150, unit: 'phút', xpReward: 60, quotaReward: 0 },
  ],
} as const;

/** Cấu hình "ghép bạn học" (mốc 6, mục 3) */
export const STUDY_MATCH = {
  /** Trọng số từng yếu tố */
  weights: { sharedCourse: 0.3, complementaryMastery: 0.35, studyHours: 0.2, sameClass: 0.15 },
  /** Chỉ gợi ý người cùng lớp/khóa khi bật */
  preferSameClass: true,
  /** Số gợi ý tối đa */
  limit: 5,
  /** Ngưỡng điểm tối thiểu để hiện */
  minScore: 0.25,
  /** Không gợi người đã tắt "xuất hiện trong gợi ý" */
  respectOptOut: true,
} as const;

/** Giới hạn và nhịp của diễn đàn (mốc 6, mục 2) */
export const FORUM = {
  minTitleChars: 10,
  maxTitleChars: 180,
  minContentChars: 20,
  maxContentChars: 12_000,
  maxTags: 5,
  /** Giới hạn tần suất đăng bài (phút/ bài) để chống spam */
  postIntervalMinutes: 5,
  /** Số lượt tối đa mỗi người được bình chọn trong một ngày */
  votesPerDay: 50,
  /** Số bài mẫu */
  pageSize: 12,
} as const;

/** Cấu hình tìm kiếm toàn cục (mốc 6, mục 7) */
export const SEARCH = {
  debounceMs: 220,
  minChars: 2,
  maxResults: 60,
  maxSuggestions: 5,
  /** Ngưỡng tương đồng để coi là "khớp ngữ nghĩa" */
  semanticThreshold: 0.3,
  /** Tiền tố lọc nhanh */
  prefixes: { command: '>', tag: '#', person: '@' },
} as const;

/** Cấu hình Pomodoro (mốc 6, mục 6) */
export const POMODORO = {
  defaults: { focusMinutes: 25, breakMinutes: 5, longBreakMinutes: 15, sessionsBeforeLongBreak: 4 },
  minMinutes: 1,
  maxFocusMinutes: 120,
  maxBreakMinutes: 60,
  /** Thời điểm cảnh báo "sắp mất streak" (giờ, giờ Việt Nam) */
  streakWarningHour: 20,
} as const;

/** Cấu hình điều hành cơ bản (mốc 6, mục 2) */
export const MODERATION = {
  /** Từ bị cấm (đã chuẩn hoá không dấu, chữ thường) */
  bannedWords: ['spam', 'scam', 'hack diem', 'mua diem', 'mua bai', 'copy bai', 'cuc bai', 'tang huy hieu', 'viet hack', 'ma gia', 'tu chui', 'dcm', 'vl', 'cc', 'dmm'],
  /** Cảnh báo khi một nội dung có từ cấm */
  maxReportsBeforeHide: 3,
} as const;

/** Nhãn loại thông báo dùng cho bộ lọc (mốc 6, mục 8) */
export const NOTIFICATION_TYPES = [
  'deadline',
  'streak',
  'badge',
  'quest',
  'ai-answer',
  'teacher-reply',
  'forum-reply',
  'group-activity',
  'contribution-review',
  'document-update',
  'quota',
  'system',
  'achievement',
] as const;

/** Giờ yên tĩnh mặc định (22:00 → 07:00) */
export const QUIET_HOURS_DEFAULT = { from: '22:00', to: '07:00', enabled: false } as const;
