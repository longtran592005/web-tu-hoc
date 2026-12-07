import type { DateString, ID, ISODateString } from './common';
import type { UserRole } from './user';
import type { AiUsageLog } from './ai';

/**
 * **Phân tích & cảnh báo** (mốc 7a).
 *
 * Toàn bộ loại dữ liệu ở đây phục vụ ba dịch vụ:
 * - Phân tích lớp học + cảnh báo sớm (`TeacherAnalyticsService`)
 * - Đánh giá tác động học tập (`TeacherAnalyticsService.getEvaluationReport`)
 * - Khảo sát khả năng sử dụng SUS (`SurveyService`)
 */

/* ============================ CẢNH BÁO SỚM ============================ */

export type RiskLevel = 'none' | 'low' | 'medium' | 'high';

/**
 * Lý do đánh giá rủi ro — mỗi mức rủi ro **luôn** kèm danh sách lý do (trừ mức
 * `none` với dữ liệu chưa đủ: KHÔNG suy đoán khi thiếu dữ liệu).
 * `code` là khoá i18n `earlyWarning.reasons.<code>`.
 */
export interface RiskReasonDetail {
  code:
    | 'inactive-7d-plus'
    | 'study-minutes-dropped'
    | 'quiz-average-low'
    | 'quiz-scores-declining'
    | 'no-quiz-activity'
    | 'no-code-activity'
    | 'overdue-deadlines';
  /** Diễn giải ngắn hiển thị trực tiếp (mock sinh bằng luật) */
  label: string;
  /** Số liệu cụ thể đi kèm lý do */
  detail: string;
  /** Trọng số rủi ro của lý do này */
  weight: number;
}

export interface StudentRiskMetrics {
  /** Số ngày còn hoạt động trong 14 ngày gần nhất */
  activeDays14: number;
  /** Số sự kiện học tập toàn kỳ (độ lớn dữ liệu) */
  totalEvents: number;
  /** Ngày hoạt động gần nhất */
  lastActiveAt?: ISODateString;
  /** Số ngày tính từ lần hoạt động gần nhất (nếu chưa từng => undefined) */
  daysSinceLastActive?: number;
  /** Phút học 7 ngày gần nhất */
  minutes7d: number;
  /** Phút học 7 ngày trước đó (so sánh xu hướng) */
  minutes7dBefore: number;
  /** Điểm trắc nghiệm trung bình 5 bài gần nhất */
  quizAvg5: number | null;
  /** Điểm trung bình 5 bài trước đó (để đo chênh lệch) */
  quizAvg5Before: number | null;
  /** Số bài trắc nghiệm trong 14 ngày gần nhất */
  quizAttempts14: number;
  /** Số bài code nộp trong 14 ngày gần nhất */
  codeSubmissions14: number;
  /** Số deadline đã trễ (không hoàn thành trước hạn) */
  overdueCount: number;
}

/** Trạng thái đủ dữ liệu — sinh viên mới vào sẽ bị đánh dấu "chưa đủ dữ liệu" */
export interface RiskDataQuality {
  sufficient: boolean;
  /** Các điều kiện dữ liệu chưa đạt (khoá i18n `earlyWarning.missing.<code>`) */
  missing: Array<'events-loose' | 'active-days-loose' | 'no-metrics'>;
  /** Diễn giải ngắn khi không đủ dữ liệu */
  note: string;
}

export interface StudentRiskItem {
  userId: ID;
  fullName: string;
  studentCode: string;
  className: string;
  riskLevel: RiskLevel;
  /** Mỗi mức rủi ro đều có danh sách lý do (item này trừ mức rủi ro `none` với dữ liệu chưa đủ) */
  reasons: RiskReasonDetail[];
  dataQuality: RiskDataQuality;
  /** Nguồn dữ liệu metric: sự kiện thật (tài khoản đang chạy) hoặc mô phỏng (seed cố định) */
  dataSource: 'real' | 'simulated';
  evaluatedAt: ISODateString;
}

/* ============================ PHÂN TÍCH LỚP HỌC ============================ */

export interface ClassAnalyticsRequest {
  /** Lọc theo lớp (vd "DH12-CNTT"); bỏ trống = toàn bộ lớp của giảng viên */
  className?: string;
}

export interface ScoreHistogramBin {
  range: string;
  min: number;
  max: number;
  count: number;
  percent: number;
}

export interface CourseProgressSummaryMetric {
  courseId: string;
  courseName: string;
  averageProgress: number;
  enrolledCount: number;
}

export interface MissedConceptMetric {
  conceptId: string;
  conceptName: string;
  wrongCount: number;
  totalAttempts: number;
  wrongRate: number;
}

export interface AiQuestionCluster {
  cluster: string;
  count: number;
  sampleQuestions: string[];
}

/** Một dòng của bảng phân tích lớp học */
export interface ClassAnalyticsStudentRow {
  userId: ID;
  fullName: string;
  studentCode: string;
  className: string;
  totalXp: number;
  minutes7d: number;
  minutes30d: number;
  quizAvg5: number | null;
  activeDays14: number;
  aiRequests30d: number;
  aiCostUsd30d: number;
  riskLevel: RiskLevel;
  riskReasons: RiskReasonDetail[];
  dataSource: 'real' | 'simulated';
}

export interface ClassAnalyticsSummary {
  /** Dữ liệu metric của sinh viên có phần "mô phỏng" — hiển thị nhãn ở UI */
  simulatedDataNote: string;
  classNameFilter?: string;
  generatedAt: ISODateString;
  totalStudents: number;
  activeStudents7d?: number;
  activeStudents14d: number;
  activeStudents30d?: number;
  averageMinutes7d: number;
  averageMinutes30d: number;
  averageQuizScore: number | null;
  scoreHistogram?: ScoreHistogramBin[];
  courseProgress?: CourseProgressSummaryMetric[];
  topMissedConcepts?: MissedConceptMetric[];
  aiQuestionClusters?: AiQuestionCluster[];
  totalXp: number;
  aiRequests30d: number;
  aiCostUsd30d: number;
  atRiskCount: number;
  riskByLevel: Record<RiskLevel, number>;
  /** Bản phân tích tiết kiệm AI (xem `AiSavingsBreakdown`) */
  aiSavings: AiSavingsBreakdown;
  students: ClassAnalyticsStudentRow[];
}

/* ============================ ĐÁNH GIÁ TÁC ĐỘNG HỌC TẬP ============================ */

export type EvaluationVerdict = 'improved' | 'steady' | 'declined' | 'insufficient';

export interface EvaluationComparison {
  metric: 'quiz-avg' | 'study-minutes' | 'xpgrowth';
  previous: number | null;
  current: number | null;
  /** Chênh lệch tương đối % so với kỳ trước (null nếu không tính được) */
  deltaPercent: number | null;
  note: string;
}

export interface StudentEvaluationResult {
  userId: ID;
  fullName: string;
  className: string;
  verdict: EvaluationVerdict;
  /** Điểm tổng hợp 0..100 của kỳ đang đánh giá */
  score: number | null;
  comparisons: EvaluationComparison[];
  dataQuality: RiskDataQuality;
  dataSource: 'real' | 'simulated';
  evaluatedAt: ISODateString;
}

/* ============================ KHẢO SÁT SUS ============================ */

/** Bộ 10 câu hỏi chuẩn SUS (khoá i18n `sus.question.1..10`) */
export const SUS_QUESTION_COUNT = 10;

export interface SusSubmission {
  userId: ID;
  fullName: string;
  role: UserRole;
  /** 10 mục trả lời 1..5 theo chuẩn SUS (mà số lẻ tăng dần = dễ, số chẵn ngược) */
  responses: number[];
  comment?: string;
  /** Điểm SUS chuẩn 0..100 (tính tự động, không do client gửi) */
  score: number;
  submittedAt: ISODateString;
}

export interface SusSummary {
  submissionCount: number;
  averageScore: number | null;
  /** Điểm trung bình từng câu (1..5) để tìm câu "kém điểm nhất" */
  averageByQuestion: number[];
  /** Tỉ lệ người chọn 4–5 ở các câu câu hỏi thuận (đã chuẩn SUS) */
  favorablePercentByItem: number[];
  /** Người có điểm cao nhất/thấp nhất (chỉ dùng cho thống kê nhanh) */
  top: Array<Pick<SusSubmission, 'userId' | 'fullName' | 'role' | 'score'>>;
  updatedAt: ISODateString | null;
}

/* ============================ TIẾT KIỆM AI (ước tính) ============================ */

/**
 * Công thức "tiết kiệm ước tính" (mốc 7a, mục quyết định):
 *
 *   hypotheticalCostUsd = Σ_logs (totalTokens / 1000) × price(strong)
 *   actualCostUsd       = Σ_logs costUsd
 *   savingsUsd          = hypotheticalCostUsd − actualCostUsd
 *   savingsPercent      = savingsUsd / hypotheticalCostUsd
 *
 * Trong đó:
 * - Lượt miễn phí (FAQ / cache / diễn đàn / từ chối "no-context") có costUsd = 0
 *   ⇒ toàn bộ chi phí giả định bị "tiết kiệm".
 * - Lượt model nhỏ: chỉ tốn giá model nhỏ ⇒ tiết kiệm tokens × (priceStrong − priceSmall).
 * - Lượt model mạnh: giá thực tế = giá giả định ⇒ không tiết kiệm gì (bình thường).
 */
export interface AiSavingsBreakdown {
  requestCount: number;
  /** Chi phí nếu MỌI lượt gọi đều dùng model mạnh (đơn giản đối chiếu) */
  hypotheticalCostUsd: number;
  /** Chi phí thực tế đã ghi nhận (lượt miễn phí = 0) */
  actualCostUsd: number;
  savingsUsd: number;
  savingsPercent: number;
  /** Số token nếu mọi lượt đều đi model mạnh (cùng quy ước token với chi phí) */
  hypotheticalTokens: number;
  /** Số token thực tế đã ghi nhận (lượt miễn phí = 0) */
  actualTokens: number;
  /** Token tiết kiệm = hypotheticalTokens − actualTokens */
  tokensSaved: number;
  /** Số lượt miễn phí (FAQ/cache/forum/no-context/document-retrieval) */
  freeRequestCount: number;
  /** Số lượt model nhỏ */
  smallModelRequestCount: number;
  /** Số lượt model mạnh */
  strongModelRequestCount: number;
}

/** Nguồn dữ liệu dùng để tính "tiết kiệm ước tính" */
export interface AiSavingsInput {
  logs: AiUsageLog[];
}

/* ============================ NHẬT KÝ AI "MÔ PHỎNG — SEED CỐ ĐỊNH" ============================ */

/**
 * Nhãn dữ liệu mô phỏng dùng cho phân tích (mốc 7a).
 * Bản ghi sinh ra từ `data/ai-logs-sim.ts` luôn có `simulated: true` và
 * `simulatedSeed` — UI **bắt buộc** hiển thị nhãn "Mô phỏng — seed cố định".
 */
export interface SimulatedDataMeta {
  marker: 'MÔ PHỎNG — SEED CỐ ĐỊNH';
  /** Seed LCG cố định dùng cho toàn bộ dữ liệu mô phỏng của mốc 7a */
  seed: number;
  /** Mô tả ngắn hiển thị ở UI (khoá i18n `simulatedData.description`) */
  descriptionKey: string;
  /** Khoảng ngày của dữ liệu mô phỏng */
  rangeDaysMin: number;
  rangeDaysMax: number;
  generatedAt: ISODateString;
}

/** Khoá i18n hiển thị nhãn dữ liệu mô phỏng */
export const SIMULATED_LABEL_TEXT = 'Mô phỏng — seed cố định';

/** Kiểu dữ liệu biến đổi lịch tổng hợp (dùng cho biểu đồ lớp học ở 7b) */
export interface ClassActivityPoint {
  date: DateString;
  activeStudents: number;
  minutes: number;
  aiRequests: number;
}
