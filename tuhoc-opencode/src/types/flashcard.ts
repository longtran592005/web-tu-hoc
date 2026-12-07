import type { DateString, DifficultyLevel, ID, ISODateString } from './common';

/** Đánh giá của người học khi ôn flashcard (thuật toán SM-2) */
export type ReviewRating = 0 | 1 | 2 | 3;

export const REVIEW_RATING_LABELS: Record<ReviewRating, string> = {
  0: 'Quên',
  1: 'Khó',
  2: 'Được',
  3: 'Dễ',
};

/** Trạng thái SM-2 của một thẻ */
export interface Sm2State {
  /** Hệ số dễ (Easiness Factor), tối thiểu 1.3 */
  easeFactor: number;
  /** Số lần trả lời đúng liên tiếp */
  repetitions: number;
  /** Khoảng cách tới lần ôn tiếp theo (ngày) */
  intervalDays: number;
  /** Lần ôn gần nhất */
  lastReviewedAt: ISODateString | null;
  /** Lần ôn kế tiếp */
  dueDate: DateString | null;
  lapses: number;
  totalReviews: number;
  correctReviews: number;
}

export interface Flashcard {
  id: ID;
  deckId: ID;
  front: string;
  back: string;
  hint?: string;
  /** Giải thích thêm, ví dụ code minh hoạ */
  extra?: string;
  codeSnippet?: string;
  tags: string[];
  difficulty: DifficultyLevel;
  sm2: Sm2State;
  createdBy: 'user' | 'ai' | 'teacher' | 'import';
  /** Có phải thẻ do AI sinh sẵn từ tài liệu, chờ người học duyệt */
  isAiGenerated: boolean;
  sourceDocumentId?: ID;
  sourcePageNumber?: number;
  suspended: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/** Bộ thẻ */
export interface FlashcardDeck {
  id: ID;
  name: string;
  description: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  colorHex: string;
  ownerId: ID;
  isPublic: boolean;
  isShared: boolean;
  tags: string[];
  cardCount: number;
  dueCount: number;
  newCount: number;
  learningCount: number;
  masteredCount: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  /** Bộ thẻ do AI sinh sẵn từ tài liệu của trường (kho dùng chung) */
  fromSharedLibrary: boolean;
  sourceDocumentId?: ID;
  sourceDocumentTitle?: string;
}

export interface FlashcardDeckDetail extends FlashcardDeck {
  cards: Flashcard[];
}

export interface FlashcardFilters {
  courseId?: ID | 'all';
  search?: string;
  onlyDue?: boolean;
  onlyAiGenerated?: boolean;
  tag?: string | 'all';
  sortBy?: 'due' | 'created' | 'name' | 'mastery';
}

/** Kết quả một lần ôn thẻ */
export interface FlashcardReview {
  id: ID;
  cardId: ID;
  deckId: ID;
  userId: ID;
  rating: ReviewRating;
  /** Thời gian trả lời (giây) */
  responseSeconds: number;
  previousState: Sm2State;
  nextState: Sm2State;
  reviewedAt: ISODateString;
}

export interface ReviewCardPayload {
  cardId: ID;
  deckId: ID;
  rating: ReviewRating;
  responseSeconds: number;
}

export interface FlashcardSession {
  id: ID;
  deckId: ID;
  deckName: string;
  startedAt: ISODateString;
  endedAt?: ISODateString;
  queue: ID[];
  reviewedCardIds: ID[];
  againCount: number;
  hardCount: number;
  goodCount: number;
  easyCount: number;
  xpEarned: number;
  /** Thời gian thực hiện phiên (giây) */
  durationSeconds: number;
}

export interface FlashcardSessionSummary {
  sessionId: ID;
  totalCards: number;
  reviewedCards: number;
  correctRate: number;
  xpEarned: number;
  durationSeconds: number;
  nextDueDate: DateString;
  masteredToday: number;
  deckProgressPercent: number;
}

/** Thẻ do AI sinh sẵn từ tài liệu (kho dùng chung) */
export interface AiGeneratedFlashcard {
  id: ID;
  documentId: ID;
  documentTitle: string;
  courseName: string;
  pageNumber: number;
  front: string;
  back: string;
  hint?: string;
  difficulty: DifficultyLevel;
  /** Đã có sẵn nên KHÔNG tốn lượt AI để xem */
  fromSharedLibrary: boolean;
  accepted?: boolean;
  createdAt: ISODateString;
}

export interface ImportFlashcardsPayload {
  deckId: ID;
  /** Định dạng CSV: front;back;hint;tags */
  csvContent: string;
  duplicateStrategy: 'skip' | 'overwrite' | 'duplicate';
}

export interface ImportFlashcardsResult {
  imported: number;
  skipped: number;
  failed: number;
  errors: Array<{ row: number; message: string }>;
}

export interface CreateFlashcardPayload {
  deckId: ID;
  front: string;
  back: string;
  hint?: string;
  extra?: string;
  codeSnippet?: string;
  tags: string[];
  difficulty: DifficultyLevel;
}

export interface CreateDeckPayload {
  name: string;
  description: string;
  courseId: ID;
  tags: string[];
  isPublic: boolean;
}

export interface ReviewForecastPoint {
  date: DateString;
  dueCount: number;
}

export interface DeckStats {
  deckId: ID;
  totalCards: number;
  dueToday: number;
  dueThisWeek: number;
  newCards: number;
  learningCards: number;
  masteredCards: number;
  averageEaseFactor: number;
  averageIntervalDays: number;
  retentionRate: number;
  forecast: ReviewForecastPoint[];
  /** Phân bố theo mức độ nhớ (0: quên, 1: khó, 2: được, 3: dễ) */
  ratingDistribution: Array<{ rating: ReviewRating; count: number }>;
}

export interface DueFlashcardSummary {
  dueToday: number;
  dueThisWeek: number;
  overdue: number;
  newAvailable: number;
  deckBreakdown: Array<{
    deckId: ID;
    deckName: string;
    courseName: string;
    dueCount: number;
    colorHex: string;
  }>;
}

export interface GenerateFlashcardsPayload {
  documentId: ID;
  pageFrom?: number;
  pageTo?: number;
  count: number;
  difficulty: DifficultyLevel;
  /** Người dùng đã xác nhận tốn 1 lượt AI */
  confirmCost: boolean;
}

/* ============================ MỐC 4: ÔN TẬP THEO LỊCH SM-2 ============================ */

/** Tuỳ chọn ôn tập lưu theo tài khoản */
export interface FlashcardPreferences {
  /** Số thẻ mới tối đa mỗi ngày */
  newCardsPerDay: number;
  /** Số thẻ tối đa trong một phiên */
  maxCardsPerSession: number;
  /** Hiện gợi ý (hint) trước khi lật thẻ */
  showHintBeforeAnswer: boolean;
  /** Tự chuyển thẻ sau khi chấm (giây, 0 = tắt) */
  autoAdvanceSeconds: number;
  /** Ưu tiên thẻ đến hạn trước thẻ mới */
  dueFirst: boolean;
}

/** Chế độ chọn thẻ cho một phiên ôn */
export type ReviewSessionMode = 'due' | 'all' | 'new' | 'weak' | 'deck';

export interface StartReviewSessionPayload {
  deckId: ID;
  mode: ReviewSessionMode;
  /** Giới hạn số thẻ của phiên (bỏ trống = dùng tuỳ chọn của tài khoản) */
  limit?: number;
  /** Trộn thứ tự thẻ */
  shuffle?: boolean;
  prefs?: Partial<FlashcardPreferences>;
}

/** Một thẻ trong hàng đợi phiên ôn */
export interface ReviewQueueItem {
  card: Flashcard;
  /** Lý do thẻ có mặt trong phiên (đến hạn / thẻ mới / yếu) */
  reason: 'due' | 'new' | 'weak' | 'relearn';
  /** Lịch ôn dự kiến cho từng nút, hiển thị ngay dưới 4 nút */
  preview: ReviewPreview[];
}

/** Lịch ôn dự kiến cho một nút đánh giá */
export interface ReviewPreview {
  rating: ReviewRating;
  label: string;
  intervalDays: number;
  dueDate: DateString;
}

export interface ReviewSessionState {
  id: ID;
  deckId: ID;
  deckName: string;
  mode: ReviewSessionMode;
  queue: ReviewQueueItem[];
  currentIndex: number;
  flipped: boolean;
  /** Các lần chấm trong phiên (để hoàn tác) */
  results: FlashcardReview[];
  startedAt: ISODateString;
  endedAt?: ISODateString;
  activeSeconds: number;
}

export interface ReviewSessionSummaryPayload {
  sessionId: ID;
  deckId: ID;
  durationSeconds: number;
}

export interface UpdateFlashcardPayload {
  front?: string;
  back?: string;
  hint?: string;
  extra?: string;
  codeSnippet?: string;
  tags?: string[];
  difficulty?: DifficultyLevel;
  suspended?: boolean;
}

export interface UpdateDeckPayload {
  name?: string;
  description?: string;
  tags?: string[];
  isPublic?: boolean;
}

/** Nhóm thẻ do AI sinh sẵn theo tài liệu, chờ sinh viên duyệt */
export interface AiFlashcardBatch {
  documentId: ID;
  documentTitle: string;
  courseName: string;
  pageNumber: number;
  cards: AiGeneratedFlashcard[];
  /** Sai số lượt AI đã tiết kiệm nhờ dùng kho dùng chung */
  savedCredits: number;
}

export interface AcceptAiFlashcardsPayload {
  /** Bộ thẻ đích (bỏ trống = tạo bộ mới theo tài liệu) */
  deckId?: ID;
  cardIds: ID[];
}

export interface AcceptAiFlashcardsResult {
  deckId: ID;
  accepted: number;
  skipped: number;
}

export interface FlashcardOverview {
  decks: FlashcardDeck[];
  totalCards: number;
  dueToday: number;
  newAvailable: number;
  learningCount: number;
  masteredCount: number;
  reviewedToday: number;
  /** Số thẻ đến hạn theo từng ngày trong 14 ngày tới (lịch ôn) */
  forecast: ReviewForecastPoint[];
  preferences: FlashcardPreferences;
  aiBatches: AiFlashcardBatch[];
}

/* ============================ BÍ DANH THEO ĐẶC TẢ MỐC 4 ============================ */

/** Bí danh theo đặc tả (`Deck` = `FlashcardDeck`) */
export type Deck = FlashcardDeck;
/** Bí danh theo đặc tả (`CardReview` = `FlashcardReview`) */
export type CardReview = FlashcardReview;
