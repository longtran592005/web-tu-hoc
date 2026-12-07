import type { RiskDataQuality, RiskLevel, RiskReasonDetail, StudentRiskMetrics } from '@/types';

/**
 * **CẢNH BÁO SỚM** (mốc 7a) — hàm thuần, không chạm DB.
 *
 * Nguyên tắc:
 * 1. KHÔNG suy đoán khi thiếu dữ liệu: sinh viên mới vào (ít sự kiện, ít ngày
 *    hoạt động) sẽ KHÔNG bị đánh rủi ro — trả về `dataQuality.sufficient = false`
 *    và danh sách lý do RỖNG.
 * 2. Mỗi mức rủi ro được tính từ lý do cụ thể (mỗi lý do có số liệu đi kèm),
 *    nên bất kỳ mức nào ≠ none cũng có ≥ 1 lý do.
 */

/** Điều kiện đủ dữ liệu: ≥ 3 ngày hoạt động và ≥ 10 sự kiện toàn kỳ */
export interface EarlyWarningConfig {
  /** Số ngày không hoạt động để cảnh báo (mặc định 7) */
  inactiveDaysThreshold?: number;
  /** Số ngày hoạt động tối thiểu để coi là đủ dữ liệu (mặc định 3) */
  minActiveDays?: number;
  /** Số sự kiện tối thiểu để coi là đủ dữ liệu (mặc định 10) */
  minTotalEvents?: number;
}

const MIN_ACTIVE_DAYS = 3;
const MIN_TOTAL_EVENTS = 10;
const MIN_MINUTES_KNOWN = 5;

/** Ngưỡng mặc định: không hoạt động ≥ 7 ngày */
const DEFAULT_INACTIVE_DAYS = 7;

/** Chặn đánh giá rủi ro khi học 7 ngày gần nhất ≤ 30 phút và 7 ngày trước đó ≥ 60 phút */
const DROP_MINUTES_RECENT = 30;
const DROP_MINUTES_BASE = 60;

/** Đánh giá đủ dữ liệu — dùng chung cho rủi ro và đánh giá tác động */
export function analyzeDataQuality(metrics: StudentRiskMetrics, config?: EarlyWarningConfig): RiskDataQuality {
  const minActiveDays = config?.minActiveDays ?? MIN_ACTIVE_DAYS;
  const minTotalEvents = config?.minTotalEvents ?? MIN_TOTAL_EVENTS;
  const inactiveDaysThreshold = config?.inactiveDaysThreshold ?? DEFAULT_INACTIVE_DAYS;

  const activeDays14 = metrics.activeDays14 ?? 0;
  const totalEvents = metrics.totalEvents ?? 0;
  const missing: RiskDataQuality['missing'] = [];
  if (activeDays14 === 0 && totalEvents === 0) {
    missing.push('no-metrics');
    return { sufficient: false, missing, note: 'Chưa có hoạt động học nào được ghi nhận.' };
  }
  // Sinh viên có lịch sử (tổng sự kiện đủ lớn hoặc có thời gian học trước đó) nhưng vắng mặt gần đây
  // thì activeDays14 thấp là biểu hiện nghỉ học (dấu hiệu rủi ro), không phải thiếu dữ liệu tích luỹ.
  const isEstablishedStudent =
    totalEvents >= minTotalEvents &&
    ((metrics.minutes7dBefore ?? 0) > 0 || (metrics.daysSinceLastActive ?? 0) >= inactiveDaysThreshold);

  if (activeDays14 < minActiveDays && !isEstablishedStudent) {
    missing.push('active-days-loose');
  }
  if (totalEvents < minTotalEvents) {
    missing.push('events-loose');
  }
  return missing.length > 0
    ? { sufficient: false, missing, note: 'Sinh viên mới vào — chưa đủ dữ liệu để cảnh báo (không suy đoán).' }
    : { sufficient: true, missing: [], note: '' };
}

function inactiveReason(metrics: StudentRiskMetrics, threshold = DEFAULT_INACTIVE_DAYS): RiskReasonDetail | null {
  const days = metrics.daysSinceLastActive;
  if (days !== undefined && days >= threshold) {
    /* Nghỉ rất dài (≥ gấp đôi ngưỡng hoặc ≥ 14 ngày) có trọng số 5 (rất nặng); nghỉ quá ngưỡng là 3; vừa chạm ngưỡng là 2 */
    const weight = days >= threshold * 2 ? 5 : days > threshold ? 3 : 2;
    return {
      code: 'inactive-7d-plus',
      label: `Không hoạt động ≥ ${threshold} ngày`,
      detail: `Hoạt động gần nhất cách đây ${days} ngày.`,
      weight,
    };
  }
  return null;
}

function minutesDropReason(metrics: StudentRiskMetrics): RiskReasonDetail | null {
  if (metrics.minutes7d <= DROP_MINUTES_RECENT && metrics.minutes7dBefore >= DROP_MINUTES_BASE) {
    const dropPct = Math.round((1 - metrics.minutes7d / metrics.minutes7dBefore) * 100);
    return {
      code: 'study-minutes-dropped',
      label: 'Thời gian học giảm mạnh',
      detail: `7 ngày gần nhất ${metrics.minutes7d} phút, so với ${metrics.minutes7dBefore} phút của 7 ngày trước (−${dropPct}%).`,
      weight: 2,
    };
  }
  return null;
}

function quizAverageReason(metrics: StudentRiskMetrics): RiskReasonDetail | null {
  const avgScore = metrics.quizAvg5;
  if (avgScore !== null && avgScore < 50) {
    const weight = avgScore < 30 ? 4 : 3;
    return {
      code: 'quiz-average-low',
      label: 'Điểm trắc nghiệm trung bình thấp',
      detail: `Trung bình 5 bài gần nhất ${Math.round(avgScore)}% (< 50%).`,
      weight,
    };
  }
  return null;
}

function quizDecliningReason(metrics: StudentRiskMetrics): RiskReasonDetail | null {
  const current = metrics.quizAvg5;
  const previous = metrics.quizAvg5Before;
  if (current !== null && previous !== null && current < previous - 15) {
    const delta = Math.round(current - previous);
    return {
      code: 'quiz-scores-declining',
      label: 'Điểm trắc nghiệm giảm liên tục',
      detail: `Trung bình 5 bài gần nhất ${Math.round(current)}% so với ${Math.round(previous)}% của đoạn trước (${delta}%).`,
      weight: 2,
    };
  }
  return null;
}

function noQuizActivityReason(metrics: StudentRiskMetrics): RiskReasonDetail | null {
  if (metrics.quizAttempts14 === 0) {
    return {
      code: 'no-quiz-activity',
      label: 'Không làm bài trắc nghiệm nào',
      detail: '14 ngày gần nhất không có lượt làm trắc nghiệm.',
      weight: 1,
    };
  }
  return null;
}

function noCodeActivityReason(metrics: StudentRiskMetrics): RiskReasonDetail | null {
  if (metrics.codeSubmissions14 === 0) {
    return {
      code: 'no-code-activity',
      label: 'Không luyện code nào',
      detail: '14 ngày gần nhất không có bài nộp luyện code.',
      weight: 1,
    };
  }
  return null;
}

function overdueReason(metrics: StudentRiskMetrics): RiskReasonDetail | null {
  if (metrics.overdueCount > 0) {
    /* Trễ ≥ 3 deadline là rất nặng (weight 5); trễ 2 bài là 3; trễ 1 bài là 2 */
    const weight = metrics.overdueCount >= 3 ? 5 : metrics.overdueCount >= 2 ? 3 : 2;
    return {
      code: 'overdue-deadlines',
      label: 'Có deadline đã trễ',
      detail: `${metrics.overdueCount} hạng mục quá hạn chưa hoàn thành.`,
      weight,
    };
  }
  return null;
}

/**
 * Suy ra mức rủi ro từ TỔNG TRỌNG SỐ của các lý do:
 * - sum == 0: 'none'
 * - sum in [1, 2]: 'low'
 * - sum in [3, 4]: 'medium' (hoặc max(weight) in [3, 4])
 * - sum >= 5 hoặc max(weight) >= 5: 'high'
 *
 * Một lý do rất nặng (weight ≥ 5, ví dụ nghỉ ≥ 14 ngày hoặc trễ ≥ 3 deadline)
 * có thể tự đưa sinh viên lên mức "high" mà không cần tích luỹ nhiều lý do.
 * Một lý do nặng vừa (weight ≥ 3, ví dụ quiz < 50%) tự đưa lên mức "medium".
 */
function levelFromReasonReasons(reasons: RiskReasonDetail[]): RiskLevel {
  if (reasons.length === 0) return 'none';
  const totalWeight = reasons.reduce((sum, r) => sum + r.weight, 0);
  const maxWeight = Math.max(...reasons.map((r) => r.weight));

  if (totalWeight >= 5 || maxWeight >= 5) return 'high';
  if (totalWeight >= 3 || maxWeight >= 3) return 'medium';
  return 'low';
}

/**
 * Đánh giá rủi ro một sinh viên từ các metric đã tổng hợp.
 * Không đủ dữ liệu ⇒ mức `none`, danh sách lý do rỗng (KHÔNG suy đoán).
 * Cấu hình ngưỡng linh hoạt qua `EarlyWarningConfig`.
 */
export function assessStudentRisk(
  metrics: StudentRiskMetrics,
  config?: EarlyWarningConfig,
): {
  riskLevel: RiskLevel;
  reasons: RiskReasonDetail[];
  dataQuality: RiskDataQuality;
} {
  const dataQuality = analyzeDataQuality(metrics, config);
  if (!dataQuality.sufficient) {
    return { riskLevel: 'none', reasons: [], dataQuality };
  }

  const inactiveDaysThreshold = config?.inactiveDaysThreshold ?? DEFAULT_INACTIVE_DAYS;
  const availableMinutes = metrics.minutes7d >= 0 || metrics.minutes7dBefore >= 0;

  const checks: ReadonlyArray<() => RiskReasonDetail | null> = [
    () => inactiveReason(metrics, inactiveDaysThreshold),
    () => minutesDropReason(metrics),
    () => quizAverageReason(metrics),
    () => quizDecliningReason(metrics),
    () => noQuizActivityReason(metrics),
    () => noCodeActivityReason(metrics),
    () => overdueReason(metrics),
  ];

  const reasons = checks
    .map((check) => check())
    .filter((reason): reason is RiskReasonDetail => reason !== null)
    /* Nếu không có số liệu phút (chưa học bao giờ) thì bỏ qua lý do giảm thời gian */
    .filter((reason) => reason.code !== 'study-minutes-dropped' || availableMinutes)
    /* Nếu chưa có điểm trung bình quiz thì không dùng lý do "trung bình thấp"/"giảm đều" */
    .filter(
      (reason) =>
        (reason.code !== 'quiz-average-low' && reason.code !== 'quiz-scores-declining') ||
        metrics.quizAvg5 !== null,
    );

  return { riskLevel: levelFromReasonReasons(reasons), reasons, dataQuality };
}
