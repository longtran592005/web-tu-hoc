import type { DateString, DifficultyLevel, ID, ISODateString } from './common';
import type { AiUsageLog, TeacherInboxItem } from './ai';
import type { QuizQuestion } from './quiz';
import type { CodeLanguage, CodeTestCase } from './code';

export interface ClassOverview {
  courseId: ID;
  courseName: string;
  courseShortName: string;
  className: string;
  semesterName: string;
  studentCount: number;
  activeStudentCount: number;
  activityRate: number;
  averageStudyMinutes: number;
  averageStudyMinutes7d: number;
  averageProgressPercent: number;
  averageQuizScore: number;
  averageCodeSolved: number;
  documentsPublished: number;
  questionsAsked: number;
  /** So sánh với kỳ trước */
  trendStudyMinutes: number;
  trendQuizScore: number;
}

export interface ScoreDistributionBucket {
  label: string;
  from: number;
  to: number;
  count: number;
  percentage: number;
}

export interface ClassProgressPoint {
  date: DateString;
  averageProgress: number;
  activeStudents: number;
  averageMinutes: number;
}

export interface CourseChapterProgress {
  chapterId: ID;
  chapterTitle: string;
  chapterIndex: number;
  averageProgressPercent: number;
  completedStudents: number;
  totalStudents: number;
  averageQuizScore: number;
  /** Chỉ số khó của chương */
  difficultyIndex: number;
}

export interface ConceptDifficultyStat {
  conceptId: ID;
  concept: string;
  courseId: ID;
  courseName: string;
  /** Tỉ lệ sinh viên làm sai câu hỏi liên quan */
  errorRate: number;
  attemptCount: number;
  affectedStudents: number;
  /** Câu hỏi/bài tập liên quan */
  relatedQuestionIds: ID[];
  relatedDocumentId?: ID;
  trend: 'up' | 'down' | 'stable';
  severity: 'low' | 'medium' | 'high';
}

export interface TeacherAiQuestionStat {
  id: ID;
  question: string;
  courseId: ID;
  courseName: string;
  askCount: number;
  uniqueStudents: number;
  /** AI có trả lời được không */
  answeredByAiRate: number;
  escalatedCount: number;
  averageLatencyMs: number;
  /** Tiết kiệm nếu đưa vào FAQ */
  estimatedTokensSavedMonthly: number;
  suggestedFaq: boolean;
  sampleDocumentId?: ID;
}

export interface TopicHeatmapCell {
  topic: string;
  week: string;
  value: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface TopicHeatmap {
  topics: string[];
  weeks: string[];
  cells: TopicHeatmapCell[];
}

export type RiskReason =
  | 'low-study-time'
  | 'progress-behind'
  | 'score-dropping'
  | 'no-login'
  | 'quiz-failures'
  | 'no-code-submission'
  | 'streak-broken';

export interface StudentRiskAlert {
  id: ID;
  studentId: ID;
  studentName: string;
  studentAvatarUrl?: string;
  studentCode: string;
  className: string;
  courseId: ID;
  courseName: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  riskScore: number;
  reasons: Array<{ type: RiskReason; label: string; detail: string; severity: 'low' | 'medium' | 'high' }>;
  metrics: {
    studyMinutes7d: number;
    classAverageMinutes7d: number;
    progressPercent: number;
    classAverageProgress: number;
    averageQuizScore: number;
    lastActiveAt?: ISODateString;
    missedDeadlines: number;
    streakDays: number;
  };
  /** Gợi ý hành động (sinh bằng luật) */
  suggestions: string[];
  contacted: boolean;
  note?: string;
}

export interface TeacherDashboard {
  overview: ClassOverview;
  scoreDistribution: ScoreDistributionBucket[];
  progressTrend: ClassProgressPoint[];
  chapterProgress: CourseChapterProgress[];
  hardestConcepts: ConceptDifficultyStat[];
  frequentAiQuestions: TeacherAiQuestionStat[];
  topicHeatmap: TopicHeatmap;
  riskAlerts: StudentRiskAlert[];
  inbox: TeacherInboxItem[];
  pendingContributions: number;
  pendingShareRequests: number;
  recentAiCost: { tokens: number; costUsd: number; savedUsd: number };
}

export interface QuestionBankItem extends QuizQuestion {
  courseName: string;
  chapterTitle?: string;
  usedInQuizCount: number;
  successRate: number;
  lastUsedAt?: ISODateString;
}

export interface QuestionBankFilters {
  courseId?: ID | 'all';
  chapterId?: ID | 'all';
  topic?: string | 'all';
  difficulty?: DifficultyLevel | 'all';
  type?: QuizQuestion['type'] | 'all';
  source?: 'all' | 'teacher' | 'ai' | 'import';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateBankQuestionPayload {
  courseId: ID;
  chapterId?: ID;
  topic: string;
  type: QuizQuestion['type'];
  content: string;
  codeSnippet?: string;
  codeLanguage?: string;
  options: Array<{ label: string; isCorrect: boolean }>;
  correctAnswerText?: string;
  explanation: string;
  difficulty: DifficultyLevel;
  points: number;
}

export interface ImportQuestionsPayload {
  courseId: ID;
  chapterId?: ID;
  /** CSV/JSON thô */
  content: string;
  format: 'csv' | 'json';
  autoApprove: boolean;
}

export interface ImportQuestionsResult {
  imported: number;
  failed: number;
  needsReview: number;
  errors: Array<{ row: number; message: string }>;
}

export interface AiGeneratedQuestionItem extends QuizQuestion {
  courseName: string;
  documentTitle: string;
  pageNumber: number;
  approved: boolean;
}

export interface CodeProblemDraft {
  id: ID;
  title: string;
  courseId: ID;
  courseName: string;
  difficulty: DifficultyLevel;
  languages: CodeLanguage[];
  testCases: CodeTestCase[];
  published: boolean;
  submissionCount: number;
  acceptanceRate: number;
  updatedAt: ISODateString;
}

export interface CreateCodeProblemPayload {
  title: string;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  courseId: ID;
  chapterId?: ID;
  topic: string;
  difficulty: DifficultyLevel;
  languages: CodeLanguage[];
  testCases: Array<{ input: string; expectedOutput: string; isHidden: boolean; weight: number; explanation?: string }>;
  hints: Array<{ level: 1 | 2 | 3; content: string }>;
  solutionApproach: string;
  solutionCode: Array<{ language: CodeLanguage; code: string }>;
}

export interface TeacherStudentDetail {
  studentId: ID;
  studentName: string;
  studentAvatarUrl?: string;
  studentCode: string;
  className: string;
  courseId: ID;
  studyMinutes: number;
  studyMinutes7d: number;
  progressPercent: number;
  averageQuizScore: number;
  codeSolved: number;
  flashcardsMastered: number;
  streakDays: number;
  weeklyChart: Array<{ date: DateString; minutes: number }>;
  courseBreakdown: Array<{ courseName: string; minutes: number; progressPercent: number }>;
  recentSessions: Array<{ id: ID; title: string; type: string; minutes: number; at: ISODateString }>;
  weakTopics: string[];
  aiQuestionsAsked: number;
  aiTokensUsed: number;
}

export interface TeacherAiCostOverview {
  tokensThisMonth: number;
  costThisMonth: number;
  savedThisMonth: number;
  cacheHitRate: number;
  topCourses: Array<{ courseId: ID; courseName: string; cost: number; tokens: number }>;
  recentLogs: AiUsageLog[];
}
