import { describe, expect, it } from 'vitest';
import { MASTERY } from '@/lib/constants';
import {
  MASTERY_COLORS,
  aggregateMastery,
  classifyMastery,
  computeMastery,
  decayFactor,
  hasActivity,
  rawMasteryScore,
} from '@/lib/mastery';
import type { Concept, MasteryEvidence } from '@/types';

function concept(id: string, minutes = 60): Concept {
  return {
    id,
    slug: id,
    courseId: 'crs_dsa',
    courseName: 'Cấu trúc dữ liệu và Giải thuật',
    courseShortName: 'CTDL & GT',
    name: `Khái niệm ${id}`,
    nameEn: `Concept ${id}`,
    description: 'Mô tả',
    chapterId: 'ch_dsa_1',
    difficulty: 'medium',
    estimatedMinutes: minutes,
    documentIds: ['doc_dsa_textbook'],
    deckIds: [],
    weight: 1,
    tags: [],
  };
}

const NOW = new Date('2026-03-14T01:00:00.000Z');
const RECENT = '2026-03-13T01:00:00.000Z';
const OLD = '2025-09-01T01:00:00.000Z';

function evidence(overrides: Partial<MasteryEvidence> = {}): MasteryEvidence {
  return {
    quizAccuracy: 0,
    quizAttempts: 0,
    flashcardRetention: 0,
    flashcardReviews: 0,
    coverageRatio: 0,
    ...overrides,
  };
}

describe('mastery — suy giảm theo thời gian', () => {
  it('không suy giảm trong khoảng thời gian ân hạn', () => {
    expect(decayFactor(RECENT, NOW)).toBe(1);
    expect(decayFactor(undefined, NOW)).toBe(1);
  });

  it('suy giảm dần sau thời gian ân hạn nhưng không vượt mức tối đa', () => {
    const factor = decayFactor(OLD, NOW);
    expect(factor).toBeLessThan(1);
    expect(factor).toBeGreaterThanOrEqual(1 - MASTERY.maxDecay);
  });
});

describe('mastery — điểm thô và xếp mức', () => {
  it('không có bằng chứng nào thì chưa học và điểm 0', () => {
    const state = evidence();
    expect(hasActivity(state)).toBe(false);
    expect(classifyMastery(0, state)).toBe('not-started');
  });

  it('chỉ có trắc nghiệm chính xác cao thì vững', () => {
    const state = evidence({ quizAccuracy: 0.95, quizAttempts: 10, lastActivityAt: RECENT });
    const score = rawMasteryScore(state, NOW);
    expect(score).toBeGreaterThanOrEqual(MASTERY.strongScore);
    expect(classifyMastery(score, state)).toBe('strong');
  });

  it('bằng chứng xung đột (trắc nghiệm tốt nhưng học liệu thấp) cho mức đang học', () => {
    const state = evidence({ quizAccuracy: 0.9, quizAttempts: 4, coverageRatio: 0.2, lastActivityAt: RECENT });
    const score = rawMasteryScore(state, NOW);
    expect(score).toBeGreaterThan(MASTERY.weakScore);
    expect(score).toBeLessThan(MASTERY.strongScore);
    expect(classifyMastery(score, state)).toBe('learning');
  });

  it('một hoạt động rất yếu thì xếp mức yếu', () => {
    const state = evidence({ quizAccuracy: 0.1, quizAttempts: 3, lastActivityAt: RECENT });
    const score = rawMasteryScore(state, NOW);
    expect(classifyMastery(score, state)).toBe('weak');
  });

  it('điểm cũ bị suy giảm so với điểm mới cùng giá trị', () => {
    const base = { quizAccuracy: 1, quizAttempts: 5 };
    const fresh = rawMasteryScore(evidence({ ...base, lastActivityAt: RECENT }), NOW);
    const stale = rawMasteryScore(evidence({ ...base, lastActivityAt: OLD }), NOW);
    expect(stale).toBeLessThan(fresh);
  });
});

describe('mastery — tính cho cả môn học', () => {
  it('khái niệm không có hoạt động nào là "chưa học"', () => {
    const result = computeMastery({ concepts: [concept('cpt_a'), concept('cpt_b')] }, NOW);
    expect(result.cpt_a?.level).toBe('not-started');
    expect(result.cpt_a?.score).toBe(0);
    expect(result.cpt_b?.weakSignals).toEqual([]);
  });

  it('kết hợp bốn nguồn bằng chứng và ghi dấu tín hiệu yếu', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a')],
        quizEvidence: [{ conceptId: 'cpt_a', correct: 3, total: 10, occurredAt: RECENT }],
        cardEvidence: [{ conceptId: 'cpt_a', reviews: 10, correct: 9, lastReviewedAt: RECENT }],
        coverageEvidence: [{ conceptId: 'cpt_a', coverageRatio: 0.9, lastActivityAt: RECENT }],
        placementEvidence: [{ conceptId: 'cpt_a', percentage: 40, occurredAt: RECENT }],
      },
      NOW,
    );
    const state = result.cpt_a;
    expect(state?.evidence.quizAttempts).toBe(10);
    expect(state?.evidence.flashcardRetention).toBeCloseTo(0.9, 4);
    expect(state?.evidence.placementScore).toBeCloseTo(0.4, 4);
    expect(state?.weakSignals).toContain('quiz-low');
    expect(state?.weakSignals).toContain('placement-low');
    expect(state?.level).toBeDefined();
  });

  it('bỏ qua bằng chứng của khái niệm khác', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a'), concept('cpt_b')],
        quizEvidence: [{ conceptId: 'cpt_a', correct: 5, total: 5, occurredAt: RECENT }],
      },
      NOW,
    );
    expect(result.cpt_a?.evidence.quizAttempts).toBe(5);
    expect(result.cpt_b?.evidence.quizAttempts).toBe(0);
  });

  it('aggregateMastery tổng hợp số lượng theo mức', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a'), concept('cpt_b'), concept('cpt_c')],
        quizEvidence: [
          { conceptId: 'cpt_a', correct: 9, total: 10, occurredAt: RECENT },
          { conceptId: 'cpt_b', correct: 1, total: 10, occurredAt: RECENT },
        ],
        coverageEvidence: [{ conceptId: 'cpt_c', coverageRatio: 0.4, lastActivityAt: RECENT }],
      },
      NOW,
    );
    const summary = aggregateMastery(Object.values(result));
    expect(summary.strongCount + summary.learningCount + summary.weakCount + summary.notStartedCount).toBe(3);
    expect(summary.notStartedCount).toBe(0);
    expect(summary.level).toBeDefined();
    expect(summary.score).toBeGreaterThan(0);
  });

  it('có bảng màu cho cả bốn mức (UI không bao giờ chỉ dùng màu)', () => {
    expect(Object.keys(MASTERY_COLORS)).toEqual(['not-started', 'learning', 'strong', 'weak']);
  });
});

describe('mastery — bằng chứng từ bài code (mốc 5, mục 6)', () => {
  it('tỉ lệ bài code đã đạt trở thành một thành phần điểm', () => {
    const withCode = evidence({
      codeAttempts: 2,
      codeSolvedRatio: 1,
      lastActivityAt: RECENT,
    });
    const score = rawMasteryScore(withCode, NOW);
    expect(score).toBeGreaterThan(0);
    expect(hasActivity(withCode)).toBe(true);
    expect(classifyMastery(score, withCode)).not.toBe('not-started');
    expect(MASTERY.weights.codeSolved).toBeGreaterThan(0);
  });

  it('chỉ có bài code vẫn tính là "đang học" chứ không phải chưa học', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a')],
        codeEvidence: [
          { conceptId: 'cpt_a', attempts: 3, solved: 1, totalProblems: 4, solutionViewed: false, lastActivityAt: RECENT },
        ],
      },
      NOW,
    );
    expect(result.cpt_a?.evidence.codeAttempts).toBe(3);
    expect(result.cpt_a?.evidence.codeSolvedRatio).toBeCloseTo(0.25, 4);
    expect(result.cpt_a?.level).not.toBe('not-started');
  });

  it('xem lời giải làm giảm điểm so với tự làm ra bài', () => {
    const base = { codeAttempts: 2, codeSolvedRatio: 1 };
    const selfSolved = rawMasteryScore(evidence({ ...base, codeSolutionViewed: false, lastActivityAt: RECENT }), NOW);
    const copied = rawMasteryScore(evidence({ ...base, codeSolutionViewed: true, lastActivityAt: RECENT }), NOW);
    expect(copied).toBeLessThan(selfSolved);
  });

  it('tỉ lệ đạt thấp và xem lời giải sinh tín hiệu yếu riêng', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a')],
        codeEvidence: [
          { conceptId: 'cpt_a', attempts: 4, solved: 0, totalProblems: 3, solutionViewed: true, lastActivityAt: RECENT },
        ],
      },
      NOW,
    );
    expect(result.cpt_a?.weakSignals).toContain('code-low');
    expect(result.cpt_a?.weakSignals).toContain('solution-viewed');
  });

  it('không có bài code nào nhưng đã học môn đó ⇒ nhắc còn thiếu phần luyện code', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a')],
        quizEvidence: [{ conceptId: 'cpt_a', correct: 8, total: 10, occurredAt: RECENT }],
      },
      NOW,
    );
    expect(result.cpt_a?.weakSignals).toContain('code-missing');
    expect(result.cpt_a?.evidence.codeAttempts).toBe(0);
  });

  it('số bài đã đạt không vượt quá tổng số bài của khái niệm', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a')],
        codeEvidence: [
          { conceptId: 'cpt_a', attempts: 5, solved: 4, totalProblems: 2, solutionViewed: false, lastActivityAt: RECENT },
        ],
      },
      NOW,
    );
    expect(result.cpt_a?.evidence.codeSolvedRatio).toBe(1);
  });

  it('hoạt động code gần đây cũng được tính là mốc thời gian tương tác', () => {
    const result = computeMastery(
      {
        concepts: [concept('cpt_a')],
        codeEvidence: [
          { conceptId: 'cpt_a', attempts: 1, solved: 1, totalProblems: 1, solutionViewed: false, lastActivityAt: RECENT },
        ],
      },
      NOW,
    );
    expect(result.cpt_a?.evidence.lastActivityAt).toBe(RECENT);
  });
});
