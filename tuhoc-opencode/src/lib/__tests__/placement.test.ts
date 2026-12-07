import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLACEMENT_CONFIG,
  computePlacementOutcome,
  isPlacementFinished,
  placementLevel,
  selectNextQuestion,
  stepDifficulty,
  targetDifficultyFor,
  uncoveredTopics,
} from '@/lib/placement';
import type { QuizAnswer, QuizQuestion } from '@/types';

function makeQuestion(id: string, topic: string, difficulty: QuizQuestion['difficulty'], index = 1): QuizQuestion {
  return {
    id,
    quizId: 'bank_1',
    index,
    type: 'single-choice',
    content: `Câu ${id}`,
    options: [
      { id: 'o_right', label: 'Đúng', isCorrect: true },
      { id: 'o_wrong', label: 'Sai', isCorrect: false },
    ],
    explanation: 'Giải thích',
    difficulty,
    topic,
    conceptId: `cpt_${topic}`,
    points: 1,
    suggestedSeconds: 60,
    createdBy: 'teacher',
    approved: true,
  };
}

function correct(question: QuizQuestion): QuizAnswer {
  return { questionId: question.id, selectedOptionIds: ['o_right'], timeSpentSeconds: 20, flagged: false };
}

function wrong(question: QuizQuestion): QuizAnswer {
  return { questionId: question.id, selectedOptionIds: ['o_wrong'], timeSpentSeconds: 20, flagged: false };
}

describe('placement — điều chỉnh độ khó', () => {
  it('đúng thì khó hơn, sai thì dễ hơn, không vượt khỏi thang', () => {
    expect(stepDifficulty('medium', true)).toBe('hard');
    expect(stepDifficulty('medium', false)).toBe('easy');
    expect(stepDifficulty('hard', true)).toBe('hard');
    expect(stepDifficulty('easy', false)).toBe('easy');
  });

  it('độ khó mục tiêu sau chuỗi đúng liên tiếp là "hard"', () => {
    const pool = [
      makeQuestion('q1', 'A', 'easy', 1),
      makeQuestion('q2', 'A', 'medium', 2),
      makeQuestion('q3', 'A', 'hard', 3),
    ];
    const answers = [correct(pool[0]!), correct(pool[1]!)];
    expect(targetDifficultyFor(pool, answers, DEFAULT_PLACEMENT_CONFIG)).toBe('hard');
  });

  it('độ khó mục tiêu sau một câu sai là "easy"', () => {
    const pool = [makeQuestion('q1', 'A', 'medium', 1)];
    expect(targetDifficultyFor(pool, [wrong(pool[0]!)], DEFAULT_PLACEMENT_CONFIG)).toBe('easy');
  });
});

describe('placement — chọn câu hỏi', () => {
  const pool = [
    makeQuestion('q1', 'Độ phức tạp', 'easy', 1),
    makeQuestion('q2', 'Độ phức tạp', 'medium', 2),
    makeQuestion('q3', 'Độ phức tạp', 'hard', 3),
  ];

  it('câu đầu tiên là câu mức trung bình (điểm khởi đầu)', () => {
    const next = selectNextQuestion(pool, [], DEFAULT_PLACEMENT_CONFIG);
    expect(next?.id).toBe('q2');
  });

  it('ưu tiên chủ đề chưa được hỏi', () => {
    const mixed = [
      makeQuestion('a1', 'A', 'medium', 1),
      makeQuestion('a2', 'A', 'medium', 2),
      makeQuestion('b1', 'B', 'medium', 3),
    ];
    const next = selectNextQuestion(mixed, [correct(mixed[0]!)], DEFAULT_PLACEMENT_CONFIG);
    expect(next?.topic).toBe('B');
  });

  it('không lặp lại câu đã hỏi và trả null khi hết câu', () => {
    const asked = pool.map((question) => correct(question));
    expect(selectNextQuestion(pool, asked, DEFAULT_PLACEMENT_CONFIG)).toBeNull();
  });

  it('uncoveredTopics liệt kê đúng chủ đề chưa từng được hỏi', () => {
    expect(uncoveredTopics(pool, [correct(pool[0]!)])).toEqual([]);
    expect(uncoveredTopics(pool, [])).toEqual(['Độ phức tạp']);
  });
});

describe('placement — điều kiện dừng và bao phủ chủ đề', () => {
  const pool = [
    makeQuestion('q1', 'A', 'easy', 1),
    makeQuestion('q2', 'B', 'medium', 2),
    makeQuestion('q3', 'C', 'medium', 3),
    makeQuestion('q4', 'D', 'medium', 4),
    makeQuestion('q5', 'E', 'hard', 5),
  ];

  it('chưa đủ số câu tối thiểu thì chưa kết thúc', () => {
    expect(isPlacementFinished(pool, [correct(pool[0]!)], DEFAULT_PLACEMENT_CONFIG)).toBe(false);
  });

  it('hết câu trong bể thì kết thúc', () => {
    const asked = pool.map((question) => correct(question));
    expect(isPlacementFinished(pool, asked, DEFAULT_PLACEMENT_CONFIG)).toBe(true);
  });

  it('đủ câu tối thiểu và phủ hết chủ đề thì kết thúc', () => {
    const asked = pool.slice(0, 5).map((question) => correct(question));
    expect(isPlacementFinished(pool, asked, DEFAULT_PLACEMENT_CONFIG)).toBe(true);
  });

  it('đạt số câu tối đa thì kết thúc dù chưa phủ hết', () => {
    const asked = pool.map((question) => correct(question));
    expect(
      isPlacementFinished(pool, asked, { ...DEFAULT_PLACEMENT_CONFIG, maxQuestions: 3 }),
    ).toBe(true);
  });

  it('mô phỏng cả bài luôn bao phủ hết chủ đề của môn', () => {
    const bigPool = [
      ...Array.from({ length: 6 }, (_, index) => makeQuestion(`t1_${index}`, 'T1', index % 2 === 0 ? 'easy' : 'hard', index + 1)),
      ...Array.from({ length: 3 }, (_, index) => makeQuestion(`t2_${index}`, 'T2', 'medium', 10 + index)),
      ...Array.from({ length: 3 }, (_, index) => makeQuestion(`t3_${index}`, 'T3', 'medium', 20 + index)),
      ...Array.from({ length: 3 }, (_, index) => makeQuestion(`t4_${index}`, 'T4', 'medium', 30 + index)),
    ];
    const answers: QuizAnswer[] = [];
    let guard = 0;
    while (!isPlacementFinished(bigPool, answers, DEFAULT_PLACEMENT_CONFIG) && guard < 20) {
      const next = selectNextQuestion(bigPool, answers, DEFAULT_PLACEMENT_CONFIG);
      if (!next) break;
      answers.push(answerFor(next, answers.length));
      guard += 1;
    }
    const askedTopics = new Set(answers.map((item) => bigPool.find((question) => question.id === item.questionId)?.topic));
    expect(askedTopics.size).toBe(4);
    expect(answers.length).toBeLessThanOrEqual(DEFAULT_PLACEMENT_CONFIG.maxQuestions);

    function answerFor(question: QuizQuestion, position: number): QuizAnswer {
      // xen kẽ đúng/sai để kiểm tra cả hai nhánh điều chỉnh độ khó
      return position % 3 === 2 ? wrong(question) : correct(question);
    }
  });
});

describe('placement — xếp mức trình độ', () => {
  it('xếp mức theo ngưỡng cấu hình', () => {
    expect(placementLevel(20)).toBe('basic');
    expect(placementLevel(46)).toBe('intermediate');
    expect(placementLevel(70)).toBe('good');
    expect(placementLevel(90)).toBe('advanced');
  });
});

describe('placement — kết quả', () => {
  const pool = [
    makeQuestion('q1', 'Độ phức tạp', 'medium', 1),
    makeQuestion('q2', 'Độ phức tạp', 'medium', 2),
    makeQuestion('q3', 'Cây', 'medium', 3),
    makeQuestion('q4', 'Cây', 'medium', 4),
    makeQuestion('q5', 'Đồ thị', 'hard', 5),
  ];

  it('tính điểm trên các câu đã hỏi và liệt kê điểm yếu', () => {
    const answers = [correct(pool[0]!), correct(pool[1]!), wrong(pool[2]!), wrong(pool[3]!), correct(pool[4]!)];
    const outcome = computePlacementOutcome(pool, answers, { minutesByConcept: { cpt_Cây: 90 } });
    expect(outcome.maxScore).toBe(5);
    expect(outcome.score).toBe(3);
    expect(outcome.percentage).toBe(60);
    expect(outcome.level).toBe('intermediate');
    expect(outcome.weakTopics).toEqual(['Cây']);
    expect(outcome.strongTopics).toEqual(['Độ phức tạp', 'Đồ thị']);
    expect(outcome.weaknesses).toHaveLength(1);
    expect(outcome.weaknesses[0]?.conceptIds).toEqual(['cpt_Cây']);
    expect(outcome.estimatedTotalMinutes).toBe(90);
    expect(outcome.recommendedWeeklyMinutes).toBe(120);
  });

  it('không có câu trả lời nào thì không có điểm yếu và điểm bằng 0', () => {
    const outcome = computePlacementOutcome(pool, []);
    expect(outcome.percentage).toBe(0);
    expect(outcome.level).toBe('basic');
    expect(outcome.weaknesses).toEqual([]);
    expect(outcome.estimatedTotalMinutes).toBe(0);
  });

  it('điểm yếu được sắp theo mức chính xác tăng dần', () => {
    const fourPool = [
      makeQuestion('a1', 'A', 'medium', 1),
      makeQuestion('a2', 'A', 'medium', 2),
      makeQuestion('b1', 'B', 'medium', 3),
      makeQuestion('b2', 'B', 'medium', 4),
    ];
    const answers = [correct(fourPool[0]!), wrong(fourPool[1]!), wrong(fourPool[2]!), wrong(fourPool[3]!)];
    const outcome = computePlacementOutcome(fourPool, answers);
    expect(outcome.weaknesses.map((item) => item.topic)).toEqual(['B', 'A']);
  });
});
