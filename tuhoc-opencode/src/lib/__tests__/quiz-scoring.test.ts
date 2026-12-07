import { describe, expect, it } from 'vitest';
import {
  buildQuestionResults,
  buildQuestionSet,
  correctnessRatio,
  createSeed,
  formatCountdown,
  isAnswerCorrect,
  mulberry32,
  remainingSeconds,
  scoreQuiz,
  shuffleWithSeed,
} from '@/lib/quiz-scoring';
import type { ExamConfig, QuizAnswer, QuizQuestion } from '@/types';

function makeQuestion(overrides: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id: 'q_1',
    quizId: 'bank_1',
    index: 1,
    type: 'single-choice',
    content: 'Câu hỏi mẫu?',
    options: [
      { id: 'o_1', label: 'A', isCorrect: true },
      { id: 'o_2', label: 'B', isCorrect: false },
      { id: 'o_3', label: 'C', isCorrect: false },
    ],
    explanation: 'Giải thích sẵn, không gọi AI.',
    difficulty: 'easy',
    topic: 'Độ phức tạp',
    conceptId: 'cpt_dsa_complexity',
    points: 1,
    suggestedSeconds: 60,
    createdBy: 'teacher',
    approved: true,
    ...overrides,
  };
}

function answer(questionId: string, selectedOptionIds: string[], extra: Partial<QuizAnswer> = {}): QuizAnswer {
  return { questionId, selectedOptionIds, timeSpentSeconds: 10, flagged: false, ...extra };
}

const CONFIG: ExamConfig = {
  mode: 'practice',
  questionCount: 5,
  difficulty: 'mixed',
  durationMinutes: 10,
  shuffleQuestions: true,
  shuffleOptions: true,
  showAnswerImmediately: true,
  passPercent: 60,
  seed: 42,
};

describe('quiz-scoring — sinh số ngẫu nhiên tất định', () => {
  it('mulberry32 lặp lại đúng cùng dãy với cùng hạt giống', () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    const firstValues = [first(), first(), first()];
    const secondValues = [second(), second(), second()];
    expect(firstValues).toEqual(secondValues);
  });

  it('hạt giống khác nhau cho dãy khác nhau', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('createSeed nhận chuỗi, số và giá trị rỗng', () => {
    expect(createSeed('crs_dsa')).toBe(createSeed('crs_dsa'));
    expect(createSeed('crs_dsa')).toBeGreaterThan(0);
    expect(createSeed(7)).toBe(7);
    expect(createSeed()).toBeGreaterThan(0);
  });
});

describe('quiz-scoring — xáo trộn', () => {
  it('shuffleWithSeed không sửa mảng gốc và giữ đủ phần tử', () => {
    const items = [1, 2, 3, 4, 5];
    const shuffled = shuffleWithSeed(items, 7);
    expect(items).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffled].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('cùng hạt giống cho cùng thứ tự', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(shuffleWithSeed(items, 99)).toEqual(shuffleWithSeed(items, 99));
  });
});

describe('quiz-scoring — sinh đề', () => {
  const pool: QuizQuestion[] = Array.from({ length: 12 }, (_, index) =>
    makeQuestion({
      id: `q_${index + 1}`,
      index: index + 1,
      difficulty: index % 3 === 0 ? 'easy' : index % 3 === 1 ? 'medium' : 'hard',
      conceptId: `cpt_${index % 4}`,
      topic: `Chủ đề ${index % 4}`,
    }),
  );

  it('tôn trọng số câu yêu cầu và tái lập được', () => {
    const first = buildQuestionSet(pool, CONFIG);
    const second = buildQuestionSet(pool, CONFIG);
    expect(first).toHaveLength(5);
    expect(first.map((question) => question.id)).toEqual(second.map((question) => question.id));
  });

  it('đánh số lại index từ 1 sau khi xáo', () => {
    const set = buildQuestionSet(pool, CONFIG);
    expect(set.map((question) => question.index)).toEqual([1, 2, 3, 4, 5]);
  });

  it('xáo đáp án nhưng không làm mất/mất dấu đáp án đúng', () => {
    const set = buildQuestionSet(pool, CONFIG);
    set.forEach((question) => {
      expect(question.options).toHaveLength(3);
      expect(question.options.filter((option) => option.isCorrect)).toHaveLength(1);
    });
  });

  it('lọc theo khái niệm khi cấu hình có conceptIds', () => {
    const set = buildQuestionSet(pool, { ...CONFIG, questionCount: 3, conceptIds: ['cpt_1'] });
    expect(set.every((question) => question.conceptId === 'cpt_1')).toBe(true);
  });

  it('độ khó cụ thể thì chỉ lấy câu đúng mức đó', () => {
    const set = buildQuestionSet(pool, { ...CONFIG, questionCount: 2, difficulty: 'hard' });
    expect(set.every((question) => question.difficulty === 'hard')).toBe(true);
  });
});

describe('quiz-scoring — chấm từng câu', () => {
  it('câu một đáp án: đúng hay sai', () => {
    const question = makeQuestion();
    expect(isAnswerCorrect(question, answer(question.id, ['o_1']))).toBe(true);
    expect(isAnswerCorrect(question, answer(question.id, ['o_2']))).toBe(false);
    expect(correctnessRatio(question, undefined)).toBe(0);
  });

  it('câu nhiều đáp án: tính điểm từng phần và trừ khi chọn sai', () => {
    const question = makeQuestion({
      id: 'q_multi',
      type: 'multiple-choice',
      options: [
        { id: 'o_1', label: 'A', isCorrect: true },
        { id: 'o_2', label: 'B', isCorrect: true },
        { id: 'o_3', label: 'C', isCorrect: false },
        { id: 'o_4', label: 'D', isCorrect: false },
      ],
    });
    expect(correctnessRatio(question, answer('q_multi', ['o_1', 'o_2']))).toBe(1);
    expect(correctnessRatio(question, answer('q_multi', ['o_1']))).toBe(0.5);
    // chọn 1 đúng + 1 sai = 0.5 - 0.5 = 0
    expect(correctnessRatio(question, answer('q_multi', ['o_1', 'o_3']))).toBe(0);
    expect(isAnswerCorrect(question, answer('q_multi', ['o_1']))).toBe(false);
  });

  it('câu điền khuyết bỏ qua khoảng trắng và hoa thường', () => {
    const question = makeQuestion({
      id: 'q_fill',
      type: 'fill-blank',
      options: [],
      correctAnswerText: 'Bảng băm',
    });
    expect(isAnswerCorrect(question, answer('q_fill', [], { answerText: '  bảng   BĂM ' }))).toBe(true);
    expect(isAnswerCorrect(question, answer('q_fill', [], { answerText: 'mảng' }))).toBe(false);
    expect(isAnswerCorrect(question, answer('q_fill', [], { answerText: '   ' }))).toBe(false);
  });
});

describe('quiz-scoring — chấm cả lượt làm bài', () => {
  const questions = [
    makeQuestion({ id: 'q_1', topic: 'Độ phức tạp', conceptId: 'cpt_1' }),
    makeQuestion({ id: 'q_2', topic: 'Độ phức tạp', conceptId: 'cpt_1', options: [{ id: 'o_1', label: 'A', isCorrect: true }, { id: 'o_2', label: 'B', isCorrect: false }] }),
    makeQuestion({ id: 'q_3', topic: 'Cây', conceptId: 'cpt_2', options: [{ id: 'o_1', label: 'A', isCorrect: true }, { id: 'o_2', label: 'B', isCorrect: false }] }),
    makeQuestion({ id: 'q_4', topic: 'Cây', conceptId: 'cpt_2', options: [{ id: 'o_1', label: 'A', isCorrect: true }, { id: 'o_2', label: 'B', isCorrect: false }] }),
  ];

  it('tính điểm, phần trăm, số câu đúng/sai/bỏ trống', () => {
    const answers: QuizAnswer[] = [
      answer('q_1', ['o_1']), // đúng
      answer('q_2', ['o_2']), // sai
      answer('q_3', ['o_1']), // đúng
      // q_4 bỏ trống
    ];
    const result = scoreQuiz(questions, answers);
    expect(result.score).toBe(2);
    expect(result.maxScore).toBe(4);
    expect(result.percentage).toBe(50);
    expect(result.correctCount).toBe(2);
    expect(result.incorrectCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.passed).toBe(false);
  });

  it('tổng hợp điểm theo chủ đề và khái niệm, phát hiện chủ đề yếu', () => {
    const answers: QuizAnswer[] = [
      answer('q_1', ['o_1']),
      answer('q_2', ['o_1']),
      answer('q_3', ['o_2']),
      answer('q_4', ['o_2']),
    ];
    const result = scoreQuiz(questions, answers);
    expect(result.percentage).toBe(50);
    expect(result.topicScores.find((topic) => topic.topic === 'Độ phức tạp')?.percentage).toBe(100);
    expect(result.topicScores.find((topic) => topic.topic === 'Cây')?.percentage).toBe(0);
    expect(result.weakTopics).toEqual(['Cây']);
    expect(result.conceptScores).toContainEqual({ conceptId: 'cpt_1', correct: 2, total: 2, percentage: 100 });
    expect(result.weakConceptIds).toEqual(['cpt_2']);
  });

  it('điểm nhiều đáp án được cộng theo tỉ lệ', () => {
    const multi = makeQuestion({
      id: 'q_m',
      type: 'multiple-choice',
      points: 2,
      options: [
        { id: 'o_1', label: 'A', isCorrect: true },
        { id: 'o_2', label: 'B', isCorrect: true },
        { id: 'o_3', label: 'C', isCorrect: false },
        { id: 'o_4', label: 'D', isCorrect: false },
      ],
    });
    const result = scoreQuiz([multi], [answer('q_m', ['o_1'])]);
    expect(result.score).toBe(1);
    expect(result.maxScore).toBe(2);
  });
});

describe('quiz-scoring — xem lại đáp án và tiện ích', () => {
  it('buildQuestionResults liệt kê đáp án người học và đáp án đúng', () => {
    const question = makeQuestion({ id: 'q_1' });
    const results = buildQuestionResults([question], [answer('q_1', ['o_2'])]);
    expect(results[0]?.isCorrect).toBe(false);
    expect(results[0]?.userAnswerLabels).toEqual(['B']);
    expect(results[0]?.correctAnswerLabels).toEqual(['A']);
    expect(results[0]?.tooSlow).toBe(false);
  });

  it('cảnh báo câu trả lời quá chậm', () => {
    const question = makeQuestion({ id: 'q_1' });
    const results = buildQuestionResults([question], [answer('q_1', ['o_1'], { timeSpentSeconds: 500 })]);
    expect(results[0]?.tooSlow).toBe(true);
  });

  it('formatCountdown và remainingSeconds', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(65)).toBe('01:05');
    expect(formatCountdown(600)).toBe('10:00');
    expect(remainingSeconds(600, 120)).toBe(480);
    expect(remainingSeconds(600, 900)).toBe(0);
  });
});
