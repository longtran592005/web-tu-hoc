import { describe, expect, it } from 'vitest';
import { analyzeDataQuality, assessStudentRisk } from '../early-warning';
import type { RiskLevel, StudentRiskMetrics } from '@/types';

/**
 * **CẢNH BÁO SỚM** (mốc 7a) — hai nguyên tắc chốt:
 * 1. Sinh viên mới vào (chưa đủ dữ liệu) KHÔNG bị đánh rủi ro và reason RỖNG.
 * 2. Mọi mức rủi ro ≠ `none` đều có danh sách lý do (kèm số liệu) không rỗng.
 */

function metrics(overrides: Partial<StudentRiskMetrics> = {}): StudentRiskMetrics {
  return {
    activeDays14: 8,
    totalEvents: 40,
    daysSinceLastActive: 1,
    minutes7d: 120,
    minutes7dBefore: 130,
    quizAvg5: 74,
    quizAvg5Before: 76,
    quizAttempts14: 2,
    codeSubmissions14: 2,
    overdueCount: 0,
    ...overrides,
  };
}

describe('cảnh báo sớm · sinh viên mới vào KHÔNG bị đánh rủi ro', () => {
  it('tài khoản mới, chưa có hoạt động nào → mức none, lý do rỗng, thiếu dữ liệu', () => {
    const assessment = assessStudentRisk(metrics({ activeDays14: 0, totalEvents: 0, quizAttempts14: 0 }));
    expect(assessment.riskLevel).toBe('none');
    expect(assessment.reasons).toEqual([]);
    expect(assessment.dataQuality.sufficient).toBe(false);
    expect(assessment.dataQuality.missing).toContain('no-metrics');
  });

  it('tài khoản mới có ít hoạt động (2 ngày, 4 sự kiện) → vẫn KHÔNG suy đoán rủi ro', () => {
    const assessment = assessStudentRisk(
      metrics({ activeDays14: 2, totalEvents: 4, minutes7d: 40, minutes7dBefore: 0, quizAvg5: 64, quizAvg5Before: null }),
    );
    expect(assessment.riskLevel).toBe('none');
    expect(assessment.reasons).toEqual([]);
    expect(assessment.dataQuality.sufficient).toBe(false);
    expect(assessment.dataQuality.missing).toEqual(['active-days-loose', 'events-loose']);
    expect(assessment.dataQuality.note.length).toBeGreaterThan(0);
  });

  it('analyzeDataQuality đủ dữ liệu khi ≥ 3 ngày hoạt động và ≥ 10 sự kiện', () => {
    expect(analyzeDataQuality(metrics()).sufficient).toBe(true);
  });
});

describe('cảnh báo sớm · mỗi mức rủi ro đều có danh sách lý do', () => {
  it('mức cao: nghỉ ≥ 7 ngày + phút học tụt + quiz thấp + không luyện code... đủ lý do và liệt kê đầy đủ', () => {
    const assessment = assessStudentRisk(
      metrics({
        activeDays14: 0,
        daysSinceLastActive: 9,
        minutes7d: 0,
        minutes7dBefore: 150,
        quizAvg5: 42,
        quizAvg5Before: 63,
        quizAttempts14: 0,
        codeSubmissions14: 0,
        overdueCount: 2,
      }),
    );
    expect(assessment.riskLevel).toBe('high');
    const codes = assessment.reasons.map((reason) => reason.code);
    expect(codes).toContain('inactive-7d-plus');
    expect(codes).toContain('study-minutes-dropped');
    expect(codes).toContain('quiz-average-low');
    expect(codes).toContain('no-quiz-activity');
    expect(codes).toContain('no-code-activity');
    expect(codes).toContain('overdue-deadlines');
    /* Mỗi lý do kèm số liệu đọc được */
    assessment.reasons.forEach((reason) => {
      expect(reason.label.length).toBeGreaterThan(0);
      expect(reason.detail.length).toBeGreaterThan(0);
    });
  });

  it('mức trung bình: đúng 2 lý do (nghỉ 8 ngày + không luyện code)', () => {
    const assessment = assessStudentRisk(
      metrics({ daysSinceLastActive: 8, minutes7d: 140, minutes7dBefore: 100, codeSubmissions14: 0 }),
    );
    expect(assessment.riskLevel).toBe('medium');
    expect(assessment.reasons.map((reason) => reason.code)).toEqual(['inactive-7d-plus', 'no-code-activity']);
  });

  it('mức thấp: chỉ 1 lý do (nghỉ đúng 7 ngày)', () => {
    const assessment = assessStudentRisk(metrics({ daysSinceLastActive: 7, minutes7d: 220, minutes7dBefore: 120 }));
    expect(assessment.riskLevel).toBe('low');
    expect(assessment.reasons.map((reason) => reason.code)).toEqual(['inactive-7d-plus']);
  });

  it('kết hợp nặng (quiz trung bình thấp + deadline trễ) → mức cao dù chỉ 2 lý do', () => {
    const assessment = assessStudentRisk(
      metrics({ daysSinceLastActive: 1, quizAvg5: 40, quizAvg5Before: 42, overdueCount: 2 }),
    );
    expect(assessment.riskLevel).toBe('high');
    expect(assessment.reasons).toHaveLength(2);
  });

  it('không có vấn đề gì → mức none và KHÔNG có lý do', () => {
    const assessment = assessStudentRisk(metrics());
    expect(assessment.riskLevel).toBe('none');
    expect(assessment.reasons).toEqual([]);
    expect(assessment.dataQuality.sufficient).toBe(true);
  });
});

describe('cảnh báo sớm · ánh xạ mức rủi ro nhất quán', () => {
  const levels: RiskLevel[] = ['none', 'low', 'medium', 'high'];

  it('số lượng lý do quyết định mức: 1 → low, 2 → medium, ≥ 3 → high', () => {
    /* 3 lý do: nghỉ + không quiz + không code */
    const three = assessStudentRisk(
      metrics({ daysSinceLastActive: 9, quizAttempts14: 0, codeSubmissions14: 0, minutes7d: 300, minutes7dBefore: 10 }),
    );
    expect(three.riskLevel).toBe('high');
    expect(three.reasons).toHaveLength(3);
    /* veterinary các mức đều nằm trong tập hợp cho phép */
    [three.riskLevel, ...levels].forEach((level) => expect(levels).toContain(level));
  });

  it('ngưỡng "nghỉ N ngày" cấu hình được qua EarlyWarningConfig', () => {
    // 5 ngày không hoạt động:
    // Mặc định (ngưỡng 7 ngày) -> KHÔNG đánh lý do
    const defaultCheck = assessStudentRisk(metrics({ daysSinceLastActive: 5 }));
    expect(defaultCheck.reasons.some((r) => r.code === 'inactive-7d-plus')).toBe(false);

    // Cấu hình threshold = 4 ngày -> ĐÁNH lý do không hoạt động
    const configuredCheck = assessStudentRisk(
      metrics({ daysSinceLastActive: 5 }),
      { inactiveDaysThreshold: 4 },
    );
    expect(configuredCheck.reasons.some((r) => r.code === 'inactive-7d-plus')).toBe(true);
    const reason = configuredCheck.reasons.find((r) => r.code === 'inactive-7d-plus');
    expect(reason?.label).toContain('≥ 4 ngày');
  });

  it('một lý do nhẹ duy nhất (weight 1-2) xếp mức "low"', () => {
    // Chỉ có 1 lý do nhẹ: giảm thời gian học (weight 2)
    const lightAssessment1 = assessStudentRisk(
      metrics({ minutes7d: 20, minutes7dBefore: 100 }),
    );
    expect(lightAssessment1.reasons).toHaveLength(1);
    expect(lightAssessment1.reasons[0]?.weight).toBe(2);
    expect(lightAssessment1.riskLevel).toBe('low');

    // Chỉ có 1 lý do nhẹ: không nộp code (weight 1)
    const lightAssessment2 = assessStudentRisk(
      metrics({ codeSubmissions14: 0, minutes7d: 120, minutes7dBefore: 120 }),
    );
    expect(lightAssessment2.reasons).toHaveLength(1);
    expect(lightAssessment2.reasons[0]?.weight).toBe(1);
    expect(lightAssessment2.riskLevel).toBe('low');
  });
});

describe('cảnh báo sớm · tính mức rủi ro theo TỔNG TRỌNG SỐ', () => {
  it('một lý do RẤT NẶNG (nghỉ ≥ 14 ngày, weight = 5) tự đưa lên mức "high" dù chỉ có 1 lý do', () => {
    const assessment = assessStudentRisk(
      metrics({ daysSinceLastActive: 15, minutes7d: 200, minutes7dBefore: 200 }),
    );
    expect(assessment.reasons).toHaveLength(1);
    expect(assessment.reasons[0]?.code).toBe('inactive-7d-plus');
    expect(assessment.reasons[0]?.weight).toBe(5);
    expect(assessment.riskLevel).toBe('high');
  });

  it('một lý do RẤT NẶNG (trễ ≥ 3 deadline, weight = 5) tự đưa lên mức "high" dù chỉ có 1 lý do', () => {
    const assessment = assessStudentRisk(
      metrics({ overdueCount: 3 }),
    );
    expect(assessment.reasons).toHaveLength(1);
    expect(assessment.reasons[0]?.code).toBe('overdue-deadlines');
    expect(assessment.reasons[0]?.weight).toBe(5);
    expect(assessment.riskLevel).toBe('high');
  });

  it('một lý do NẶNG VỪA (quiz trung bình < 50%, weight = 3) tự đưa lên mức "medium" dù chỉ có 1 lý do', () => {
    const assessment = assessStudentRisk(
      metrics({ quizAvg5: 42, quizAvg5Before: 45 }),
    );
    expect(assessment.reasons).toHaveLength(1);
    expect(assessment.reasons[0]?.code).toBe('quiz-average-low');
    expect(assessment.reasons[0]?.weight).toBe(3);
    expect(assessment.riskLevel).toBe('medium');
  });

  it('tổng trọng số tích luỹ từ nhiều lý do nhẹ (weight 1 + 1 + 2 = 4) đưa lên mức "medium"', () => {
    // Không quiz (1) + không code (1) + giảm thời gian học (2) = 4
    const assessment = assessStudentRisk(
      metrics({
        quizAttempts14: 0,
        codeSubmissions14: 0,
        minutes7d: 25,
        minutes7dBefore: 100,
        quizAvg5: 75,
        quizAvg5Before: 75,
      }),
    );
    expect(assessment.reasons).toHaveLength(3);
    const totalWeight = assessment.reasons.reduce((sum, r) => sum + r.weight, 0);
    expect(totalWeight).toBe(4);
    expect(assessment.riskLevel).toBe('medium');
  });

  it('tổng trọng số tích luỹ ≥ 5 đưa lên mức "high"', () => {
    // Nghỉ 8 ngày (weight 3) + không code (weight 1) + không quiz (weight 1) = 5
    const assessment = assessStudentRisk(
      metrics({
        daysSinceLastActive: 8,
        codeSubmissions14: 0,
        quizAttempts14: 0,
        minutes7d: 150,
        minutes7dBefore: 120,
      }),
    );
    expect(assessment.reasons).toHaveLength(3);
    const totalWeight = assessment.reasons.reduce((sum, r) => sum + r.weight, 0);
    expect(totalWeight).toBe(5);
    expect(assessment.riskLevel).toBe('high');
  });
});
