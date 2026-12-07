import type { EvaluationComparison, EvaluationVerdict, RiskDataQuality, StudentRiskMetrics } from '@/types';
import { analyzeDataQuality } from './early-warning';

/**
 * **ĐÁNH GIÁ TÁC ĐỘNG HỌC TẬP** (mốc 7a) — hàm thuần.
 *
 * So sánh kỳ "trước / sau" trên 3 trục:
 * - điểm trung bình quiz: 5 bài gần nhất vs 5 bài trước đó
 * - thời gian học: phút 7 ngày gần nhất vs 7 ngày trước đó
 * - tăng trưởng XP: XP 7 ngày gần nhất vs 7 ngày trước đó
 *
 * Không đủ dữ liệu ⇒ verdict `insufficient` (không suy đoán).
 *
 * Điểm tổng hợp: mỗi trục gọt về ±100% rồi nhân hệ số (quiz ×3, phút ×2, XP ×1),
 * tổng trong khoảng [−600, 300]… chuẩn hoá về [0, 100]:
 *
 *   score = ((composite + 300) / 600) × 100   (đồng đều 2 hướng)
 */

const CLAMP_DELTA = 100;

interface EvaluationInput {
  metrics: StudentRiskMetrics;
  /** XP 7 ngày gần nhất */
  xp7d: number;
  /** XP 7 ngày trước đó */
  xp7dBefore: number;
}

function relativeDelta(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return Number(((current - previous) / previous * 100).toFixed(1));
}

function clamp(value: number | null): number {
  if (value === null) return 0;
  return Math.max(-CLAMP_DELTA, Math.min(CLAMP_DELTA, value));
}

export function evaluateLearningImpact(input: EvaluationInput): {
  verdict: EvaluationVerdict;
  score: number | null;
  comparisons: EvaluationComparison[];
  dataQuality: RiskDataQuality;
} {
  const { metrics } = input;
  const dataQuality = analyzeDataQuality(metrics);
  if (!dataQuality.sufficient) {
    return { verdict: 'insufficient', score: null, comparisons: [], dataQuality };
  }

  const quizCurrent = metrics.quizAvg5;
  const quizPrevious = metrics.quizAvg5Before;
  const minutesCurrent = metrics.minutes7d;
  const minutesPrevious = metrics.minutes7dBefore;
  const xpCurrent = input.xp7d;
  const xpPrevious = input.xp7dBefore;

  const quizDelta = relativeDelta(quizCurrent, quizPrevious);
  const minutesDelta = relativeDelta(minutesCurrent, minutesPrevious);
  const xpDelta = relativeDelta(xpCurrent, xpPrevious);

  const comparisons: EvaluationComparison[] = [
    {
      metric: 'quiz-avg',
      previous: quizPrevious,
      current: quizCurrent,
      deltaPercent: quizDelta,
      note:
        quizCurrent === null || quizPrevious === null
          ? 'Chưa đủ cặp điểm quiz để đối chiếu.'
          : `Điểm trung bình quiz ${quizDelta! >= 0 ? '+' : ''}${quizDelta}% so với 5 bài trước.`,
    },
    {
      metric: 'study-minutes',
      previous: minutesPrevious,
      current: minutesCurrent,
      deltaPercent: minutesDelta,
      note:
        minutesDelta === null
          ? 'Không có số phút học đối chiếu được.'
          : `Phút học 7 ngày ${minutesDelta! >= 0 ? '+' : ''}${minutesDelta}% so với 7 ngày trước.`,
    },
    {
      metric: 'xpgrowth',
      previous: xpPrevious,
      current: xpCurrent,
      deltaPercent: xpDelta,
      note: xpDelta === null ? 'Chưa có XP đối chiếu.' : `XP 7 ngày ${xpDelta! >= 0 ? '+' : ''}${xpDelta}%.`,
    },
  ];

  const composite = clamp(quizDelta) * 3 + clamp(minutesDelta) * 2 + clamp(xpDelta);
  const score = Math.round(((Math.max(-300, Math.min(300, composite)) + 300) / 600) * 100);

  const verdict: EvaluationVerdict =
    composite > 0 ? 'improved' : composite < 0 ? 'declined' : 'steady';

  return { verdict, score, comparisons, dataQuality };
}
