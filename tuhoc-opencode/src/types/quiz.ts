import type { DifficultyLevel, ID, ISODateString } from './common';

export type QuizQuestionType = 'single-choice' | 'multiple-choice' | 'true-false' | 'fill-blank' | 'code-output';

export interface QuizOption {
  id: ID;
  label: string;
  isCorrect: boolean;
}

/** Mốc 7b.1: thống kê tỉ lệ đúng từng câu để phát hiện câu hỏi tệ (dữ liệu mô phỏng seed cố định) */
export interface QuestionQualityStat {
  questionId: ID;
  content: string;
  bankId: ID;
  bankName: string;
  createdBy: QuizQuestion['createdBy'];
  approved: boolean;
  /** Số lượt trả lời (mô phỏng) */
  attempts: number;
  /** Số lượt chọn đúng */
  correctCount: number;
  /** 0-100 */
  correctPercent: number;
  /** Câu tệ: ít nhất 8 lượt nhưng tỉ lệ đúng < 35% hoặc > 95% (quá dễ) */
  suspectedBad: boolean;
  /** "Nghi ngờ quá khó" hoặc "quá dễ" */
  suspicion: 'suspected-bad' | 'too-easy' | 'none';
  /** Nguồn số liệu: `real` = đủ mẫu từ QuizAttempt thật, `simulated` = chưa đủ mẫu */
  dataSource: 'real' | 'simulated';
  /** Số lượt làm thật thu được từ `QuizAttempt` (kể cả khi chưa đủ ngưỡng mẫu) */
  realAttempts: number;
  /** Ngưỡng mẫu tối thiểu để tin số liệu thật */
  minimumSampleSize: number;
  /** Ghi chú nguồn dữ liệu hiển thị trên UI */
  dataSourceNote: string;
}

export interface QuizQuestion {
  id: ID;
  quizId: ID;
  index: number;
  type: QuizQuestionType;
  content: string;
  codeSnippet?: string;
  codeLanguage?: string;
  options: QuizOption[];
  /** Đáp án đúng dạng text (dùng cho fill-blank) */
  correctAnswerText?: string;
  /** Giải thích đã lưu sẵn - KHÔNG gọi AI khi hiển thị */
  explanation: string;
  difficulty: DifficultyLevel;
  topic: string;
  /** Chương chứa khái niệm (mốc 4) — dùng để lọc ngân hàng câu hỏi theo chương */
  chapterId?: ID;
  chapterTitle?: string;
  /** Khái niệm chuẩn mà câu hỏi kiểm tra (mốc 4) — nối với `data/concepts.ts` */
  conceptId?: ID;
  points: number;
  sourceDocumentId?: ID;
  sourcePageNumber?: number;
  /** Thời gian gợi ý để trả lời (giây) */
  suggestedSeconds: number;
  createdBy: 'teacher' | 'ai' | 'import';
  approved: boolean;
}

export interface Quiz {
  id: ID;
  title: string;
  description: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterId?: ID;
  chapterTitle?: string;
  difficulty: DifficultyLevel;
  questionCount: number;
  durationMinutes: number;
  /** Cho phép xem đáp án ngay khi luyện tập */
  mode: 'practice' | 'exam' | 'placement';
  isOfficial: boolean;
  isPublic: boolean;
  createdBy: 'teacher' | 'ai' | 'system';
  approved: boolean;
  tags: string[];
  attempts: number;
  averageScore: number;
  createdAt: ISODateString;
  /** Đã làm chưa (của người dùng hiện tại) */
  lastAttemptScore?: number;
  lastAttemptAt?: ISODateString;
}

export interface QuizDetail extends Quiz {
  questions: QuizQuestion[];
}

export interface QuizFilters {
  courseId?: ID | 'all';
  chapterId?: ID | 'all';
  difficulty?: DifficultyLevel | 'all';
  mode?: Quiz['mode'] | 'all';
  search?: string;
  onlyOfficial?: boolean;
  onlyNotAttempted?: boolean;
  sortBy?: 'recent' | 'difficulty' | 'score' | 'questions';
}

export interface QuizAnswer {
  questionId: ID;
  selectedOptionIds: ID[];
  answerText?: string;
  timeSpentSeconds: number;
  flagged: boolean;
}

export interface StartQuizPayload {
  quizId: ID;
  mode: Quiz['mode'];
  durationMinutes?: number;
}

export interface QuizAttempt {
  id: ID;
  quizId: ID;
  quizTitle: string;
  courseId: ID;
  courseName: string;
  mode: Quiz['mode'];
  startedAt: ISODateString;
  submittedAt?: ISODateString;
  durationSeconds: number;
  answers: QuizAnswer[];
  score: number;
  maxScore: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  passed: boolean;
  xpEarned: number;
  /** Trạng thái làm bài */
  status: 'in-progress' | 'submitted' | 'abandoned' | 'expired';
}

export interface QuizQuestionResult {
  questionId: ID;
  index: number;
  content: string;
  userAnswerLabels: string[];
  correctAnswerLabels: string[];
  isCorrect: boolean;
  explanation: string;
  topic: string;
  timeSpentSeconds: number;
  tooSlow: boolean;
}

export interface QuizTopicScore {
  topic: string;
  correct: number;
  total: number;
  percentage: number;
}

export interface QuizResult extends QuizAttempt {
  questionResults: QuizQuestionResult[];
  topicScores: QuizTopicScore[];
  weakTopics: string[];
  strongTopics: string[];
  /** So sánh với điểm trung bình của lớp - không tốn AI */
  comparedToClassAverage: number;
  recommendations: Array<{ title: string; href: string; reason: string; minutes: number }>;
  timePerQuestion: Array<{ questionId: ID; seconds: number; correct: boolean }>;
}

/* ============================ BÀI KIỂM TRA ĐẦU VÀO ============================ */

export interface PlacementTest {
  id: ID;
  courseId: ID;
  courseName: string;
  title: string;
  description: string;
  questionCount: number;
  durationMinutes: number;
  topics: string[];
  status: 'not-started' | 'in-progress' | 'completed';
  lastScore?: number;
  lastCompletedAt?: ISODateString;
  /** Mức độ khởi điểm đề xuất */
  suggestedStartLevel?: 'basic' | 'intermediate' | 'advanced';
}

export interface PlacementResult {
  testId: ID;
  courseId: ID;
  courseName: string;
  score: number;
  maxScore: number;
  percentage: number;
  level: 'basic' | 'intermediate' | 'good' | 'advanced';
  completedAt: ISODateString;
  topicScores: QuizTopicScore[];
  weakTopics: string[];
  strongTopics: string[];
  /** Danh sách điểm yếu kèm tài liệu nên học */
  weaknesses: Array<{
    topic: string;
    percentage: number;
    reason: string;
    suggestedDocuments: Array<{ id: ID; title: string; minutes: number }>;
    /** Khái niệm liên quan tới điểm yếu này */
    conceptIds?: ID[];
  }>;
  /** Tỉ lệ đúng 0-100 theo từng khái niệm (dùng cho mức thành thạo & sơ đồ kiến thức) */
  conceptScores?: Record<ID, number>;
  estimatedTotalMinutes: number;
  recommendedWeeklyMinutes: number;
  /** Lộ trình đã sinh từ luật, không tốn AI */
  generatedPathId?: ID;
}

export interface PlacementAnswerPayload {
  testId: ID;
  attemptId: ID;
  answers: QuizAnswer[];
}

export interface PlacementTestSession {
  attemptId: ID;
  test: PlacementTest;
  /** Bể câu hỏi để chọn thích ứng ở client (logic thuần, xem `lib/placement.ts`) */
  questions: QuizQuestion[];
  startedAt: ISODateString;
  remainingSeconds: number;
  /** Câu hỏi đã trả lời theo thứ tự thích ứng (lưu để làm tiếp sau khi thoát) */
  history: QuizAnswer[];
}

/* ============================ NGÂN HÀNG CÂU HỎI (MỐC 4) ============================ */

/**
 * Ngân hàng câu hỏi gom theo môn/chương/khái niệm.
 * Khác `Quiz` (một đề cụ thể), ngân hàng dùng để *sinh đề* theo cấu hình.
 */
export interface QuestionBank {
  id: ID;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterId?: ID;
  chapterTitle?: string;
  title: string;
  description: string;
  /** Khái niệm mà các câu trong ngân hàng này kiểm tra */
  conceptIds: ID[];
  difficulty: DifficultyLevel;
  questionCount: number;
  difficultyBreakdown: Record<DifficultyLevel, number>;
  tags: string[];
  isOfficial: boolean;
  approved: boolean;
  createdBy: 'teacher' | 'system';
  /** Thống kê của người dùng hiện tại */
  attemptsByUser: number;
  /** Số câu đúng / số câu đã làm (0-1) */
  accuracyPercent: number;
  lastAttemptAt?: ISODateString;
  /** Cờ đánh dấu ngân hàng câu hỏi mẫu demo */
  isSample?: boolean;
}

/** Trạng thái tiến độ của từng khái niệm trong một ngân hàng câu hỏi */
export interface QuestionBankConceptProgress {
  conceptId: ID;
  name: string;
  questionCount: number;
  correctPercent: number | null;
}

export interface QuestionBankDetail extends QuestionBank {
  concepts: QuestionBankConceptProgress[];
}

/**
 * Cấu hình một lượt luyện tập/thi thử.
 * `seed` giữ nguyên để **tái lập** đúng thứ tự câu hỏi và đáp án của lượt làm.
 */
export interface ExamConfig {
  mode: Quiz['mode'];
  courseId?: ID | 'all';
  chapterId?: ID | 'all';
  conceptIds?: ID[];
  questionCount: number;
  difficulty: DifficultyLevel | 'mixed';
  durationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showAnswerImmediately: boolean;
  /** % điểm tối thiểu để coi là đạt */
  passPercent: number;
  seed: number;
}

/** Phiên làm bài đang chạy */
export interface QuizSession {
  attemptId: ID;
  quizId: ID;
  quizTitle: string;
  courseId: ID;
  courseName: string;
  config: ExamConfig;
  questions: QuizQuestion[];
  startedAt: ISODateString;
  durationSeconds: number;
  remainingSeconds: number;
  /** Backend trả `true` (kèm config/questions rỗng) khi bài đã nộp */
  isCompleted?: boolean;
}

/** Bản nháp lưu ở sessionStorage để F5 không mất bài */
export interface QuizDraft {
  attemptId: ID;
  answers: QuizAnswer[];
  currentIndex: number;
  remainingSeconds: number;
  savedAt: ISODateString;
}

export interface StartQuizSessionPayload {
  /** Đề có sẵn (chế độ thi của giảng viên) */
  quizId?: ID;
  /** Hoặc ngân hàng câu hỏi để sinh đề theo cấu hình */
  bankId?: ID;
  config: ExamConfig;
}

export interface SubmitQuizPayload {
  attemptId: ID;
  answers: QuizAnswer[];
  durationSeconds: number;
  /** Tự nộp vì hết giờ */
  autoSubmitted?: boolean;
}

export interface QuizHistoryItem extends QuizAttempt {
  /** % điểm */
  percentage: number;
  /** Chênh lệch so với lần làm trước (điểm %) */
  deltaPercent?: number;
  weakTopicCount: number;
}

export interface PlacementStartPayload {
  testId: ID;
}

export interface PlacementSubmitPayload {
  attemptId: ID;
  answers: QuizAnswer[];
  durationSeconds: number;
}

/* ============================ BÍ DANH THEO ĐẶC TẢ MỐC 4 ============================ */

/** Bí danh theo tài liệu đặc tả (`Question` = `QuizQuestion`) */
export type Question = QuizQuestion;
/** Bí danh theo tài liệu đặc tả (`TopicScore` = `QuizTopicScore`) */
export type TopicScore = QuizTopicScore;
