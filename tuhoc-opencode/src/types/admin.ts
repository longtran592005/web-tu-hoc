import type { ID, ISODateString } from './common';
import type { UserRole } from './user';

export interface AuditLogEntry {
  id: ID;
  actorId: ID;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId?: ID;
  targetLabel?: string;
  description: string;
  ip: string;
  userAgent: string;
  level: 'info' | 'warn' | 'warning' | 'error' | 'critical';
  createdAt: ISODateString;
  metadata?: Record<string, string | number | boolean>;
}

export interface AuditLogFilters {
  actorRole?: string;
  level?: string;
  action?: string;
  search?: string;
  from?: ISODateString;
  to?: ISODateString;
  page?: number;
  pageSize?: number;
  [key: string]: string | number | boolean | string[] | null | undefined;
}

export interface AdminUser {
  id: ID;
  code: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: 'active' | 'locked' | 'pending';
  classId?: string;
  className?: string;
  assignedCourses?: string[];
  assignedClasses?: string[];
  createdAt: ISODateString;
}

export interface AdminCourse {
  id: ID;
  code: string;
  name: string;
  shortName: string;
  term?: string;
  credit?: number;
  department?: string;
  studentCount: number;
  documentCount: number;
  quizCount: number;
  problemCount: number;
  essayCount: number;
  conceptCount: number;
  concepts?: string[];
}

export type JobStatus = 'queued' | 'extracting' | 'embedding' | 'ready' | 'failed';

export interface AdminJob {
  id: ID;
  documentId: ID;
  documentTitle: string;
  courseName: string;
  fileSize: string;
  uploadedBy: string;
  status: JobStatus;
  progress: number;
  processingTimeMs: number;
  error?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface BudgetThreshold {
  level: 70 | 90 | 100;
  thresholdUsd: number;
  isTriggered: boolean;
  action: 'warn_email' | 'soft_throttle' | 'hard_cutoff';
}

export interface RefusedQuestionItem {
  /**
   * Nhãn chủ đề/khái niệm đã được ẩn danh hoá ở server (thường là tên học phần).
   * KHÔNG chứa nội dung câu hỏi/prompt và KHÔNG chứa mã sinh viên.
   */
  topic: string;
  /** Mã lý do để UI dịch */
  reason: 'out_of_corpus' | 'policy_violation';
  /** Số lượt bị từ chối trong cùng chủ đề + lý do */
  count: number;
  /** Lần bị từ chối gần nhất */
  lastAt: ISODateString;
}

export interface CumulativeCostTrend {
  date: string;
  cumulativeOptimizedUsd: number;
  cumulativeBaselineUsd: number;
  savingsUsd: number;
}

export interface AiCostAnalytics {
  totalTokens: number;
  tokensSaved: number;
  costBaselineUsd: number;
  costOptimizedUsd: number;
  amountSavedUsd: number;
  percentageSaved: number;
  cacheHitRate: number;
  p95LatencyMs: number;
  routingBreakdown: Record<string, number>;
  dailyTrends: Array<{
    date: string;
    baselineUsd: number;
    optimizedUsd: number;
    savingsUsd: number;
    cacheHits: number;
    totalRequests: number;
  }>;
  cumulativeTrends: CumulativeCostTrend[];
  costByCourse: Array<{
    courseId: string;
    courseName: string;
    costUsd: number;
    baselineCostUsd: number;
    savingsUsd: number;
    percentage: number;
  }>;
  costByFeature: Array<{
    feature: string;
    costUsd: number;
    baselineCostUsd: number;
    savingsUsd: number;
    percentage: number;
  }>;
  costByClass: Array<{
    className: string;
    costUsd: number;
    baselineCostUsd: number;
    savingsUsd: number;
    percentage: number;
  }>;
  costByCohort: Array<{
    cohort: string;
    costUsd: number;
    baselineCostUsd: number;
    savingsUsd: number;
    percentage: number;
  }>;
  refusedQuestions: RefusedQuestionItem[];
  budgetCeilingUsd: number;
  currentSpendUsd: number;
  thresholds: BudgetThreshold[];
  formula: {
    name: string;
    description: string;
    assumptions: string[];
  };
  topUsers: Array<{
    userId: string;
    maskedName: string;
    realName?: string;
    tokenCount: number;
    costUsd: number;
    requestCount: number;
  }>;
}

export interface RagEvaluationRun {
  id: ID;
  timestamp: ISODateString;
  totalQuestions: number;
  accuracy: number;
  citationPrecision: number;
  correctRefusalRate: number;
  falseRefusalRate: number;
  cacheHitRate: number;
  avgLatencyMs: number;
  baselineAccuracy: number;
  baselineAvgLatencyMs: number;
  simulated: boolean;
}

export interface SusSurveyResponse {
  id: ID;
  studentId: ID;
  studentCode: string;
  responses: number[]; // 10 responses (1-5)
  score: number; // 0-100
  submittedAt: ISODateString;
}

export interface SusAnalytics {
  responsesCount: number;
  averageScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  distribution: {
    excellent: number; // >= 80.3
    good: number;      // 68 - 80.2
    ok: number;        // 51 - 67.9
    poor: number;      // < 51
  };
}
