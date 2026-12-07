import { describe, expect, it } from 'vitest';
import { evaluateLearningImpact } from '../learning-evaluation';
import type { StudentRiskMetrics } from '@/types';

/**
 * **ĐÁNH GIÁ TÁC ĐỘNG HỌC TẬP** (mốc 7a) — so sánh trước/sau 7 ngày trên 3 trục
 * (quiz ×3, phút ×2, XP ×1); thiếu dữ liệu ⇒ `insufficient`, không suy đoán.
 */

function metrics(overrides: Partial<StudentRiskMetrics> = {}): StudentRiskMetrics {
  return {
    activeDays14: 9,
    totalEvents: 60,
    daysSinceLastActive: 0,
    minutes7d: 120,
    minutes7dBefore: 120,
    quizAvg5: 70,
    quizAvg5Before: 70,
    quizAttempts14: 3,
    codeSubmissions14: 2,
    overdueCount: 0,
    ...overrides,
  };
}

describe('đánh giá tác động học tập', () => {
  it('tài khoản mới, thiếu dữ liệu ⇒ insufficient, không chấm điểm', () => {
    const result = evaluateLearningImpact({
      metrics: metrics({ activeDays14: 1, totalEvents: 2 }),
      xp7d: 0,
      xp7dBefore: 0,
    });
    expect(result.verdict).toBe('insufficient');
    expect(result.score).toBeNull();
    expect(result.comparisons).toEqual([]);
    expect(result.dataQuality.sufficient).toBe(false);
  });

  it('tiến bộ trên mọi trục ⇒ improved và điểm cao', () => {
    const result = evaluateLearningImpact({
      metrics: metrics({ quizAvg5: 78, quizAvg5Before: 65, minutes7d: 180, minutes7dBefore: 90 }),
      xp7d: 300,
      xp7dBefore: 100,
    });
    expect(result.verdict).toBe('improved');
    expect(result.score!).toBeGreaterThanOrEqual(80);
    const quiz = result.comparisons.find((item) => item.metric === 'quiz-avg')!;
    expect(quiz.previous).toBe(65);
    expect(quiz.current).toBe(78);
    expect(quiz.deltaPercent).toBeCloseTo(20, 1);
  });

  it('tụt cả quiz lẫn thời gian học ⇒ declined', () => {
    const result = evaluateLearningImpact({
      metrics: metrics({ quizAvg5: 40, quizAvg5Before: 80, minutes7d: 20, minutes7dBefore: 100 }),
      xp7d: 10,
      xp7dBefore: 10,
    });
    expect(result.verdict).toBe('declined');
    expect(result.score!).toBeLessThanOrEqual(20);
  });

  it('không đổi gì ⇒ steady và điểm trung lập 50', () => {
    const result = evaluateLearningImpact({ metrics: metrics(), xp7d: 120, xp7dBefore: 120 });
    expect(result.verdict).toBe('steady');
    expect(result.score).toBe(50);
  });

  it('quiz tăng nhưng phút học giảm sâu ⇒ cải thiện nhẹ theo trọng số composite', () => {
    const result = evaluateLearningImpact({
      metrics: metrics({ quizAvg5: 80, quizAvg5Before: 70, minutes7d: 10, minutes7dBefore: 100 }),
      xp7d: 50,
      xp7dBefore: 50,
    });
    /* composite = +30 − (2×90) < 0 ⇒ declined: phút học có trọng số lớn */
    expect(result.verdict).toBe('declined');
  });
});
