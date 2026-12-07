import { hashCode } from './id';
import { QUIZ } from './constants';
import type {
  DifficultyLevel,
  ExamConfig,
  QuizAnswer,
  QuizQuestion,
  QuizQuestionResult,
  QuizTopicScore,
} from '@/types';

/**
 * Chấm điểm trắc nghiệm + xáo trộn tái lập được (mốc 4, mục 2).
 *
 * Hai yêu cầu quan trọng:
 * 1. **Tái lập**: cùng một hạt giống (`seed`) luôn cho đúng thứ tự câu hỏi và
 *    đáp án như lần làm trước ⇒ giảng viên và sinh viên xem lại bài thấy giống nhau.
 * 2. **Thuần tuý**: không đọc `Math.random()`, không đọc đồng hồ hệ thống.
 *
 * Toàn bộ logic tính điểm nằm ở đây để unit test và backend thật dùng chung.
 */

/* ================================ SINH SỐ NGẪU NHIÊN ================================ */

/** Bộ sinh số giả ngẫu nhiên nhỏ, tất định (mulberry32) */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Biến một chuỗi/bố cục bất kỳ thành hạt giống số nguyên dương */
export function createSeed(input?: string | number): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return Math.abs(Math.floor(input)) % QUIZ.seedRange;
  }
  if (typeof input === 'string' && input.length > 0) {
    // hashCode trả về chuỗi base36 ⇒ đọc lại theo base36 rồi ép vào phạm vi hạt giống
    const value = Number.parseInt(hashCode(input), 36);
    return (Number.isFinite(value) ? value : 1) % QUIZ.seedRange;
  }
  return Math.floor(Math.random() * QUIZ.seedRange) + 1;
}

/** Xáo trộn Fisher–Yates tất định; trả về mảng MỚI, không sửa mảng gốc */
export function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const random = mulberry32(seed);
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = result[index] as T;
    result[index] = result[swap] as T;
    result[swap] = current;
  }
  return result;
}

/** Xáo trộn đáp án của một câu hỏi (giữ nguyên `id` nên vẫn chấm đúng) */
export function shuffleQuestionOptions(question: QuizQuestion, seed: number): QuizQuestion {
  if (question.type === 'fill-blank' || question.type === 'code-output') return question;
  return { ...question, options: shuffleWithSeed(question.options, seed) };
}

/* ================================ CHỌN CÂU HỎI ================================ */

/**
 * Lọc bể câu hỏi theo cấu hình đề (thuần).
 *
 * Tầng dịch vụ đã lọc theo môn/chương trước khi gọi (vì `QuizQuestion` chỉ lưu
 * `conceptId` chứ không lưu `courseId`), nên ở đây chỉ siết theo khái niệm,
 * độ khó và trạng thái duyệt.
 */
export function filterQuestions(pool: QuizQuestion[], config: ExamConfig): QuizQuestion[] {
  return pool.filter((question) => {
    if (config.conceptIds && config.conceptIds.length > 0 && question.conceptId) {
      if (!config.conceptIds.includes(question.conceptId)) return false;
    }
    if (config.mode === 'exam' && !question.approved) return false;
    return true;
  });
}

function pickSome(questions: QuizQuestion[], count: number, seed: number): QuizQuestion[] {
  if (count >= questions.length) return shuffleWithSeed(questions, seed);
  return shuffleWithSeed(questions, seed).slice(0, count);
}

/** Chọn câu theo độ khó: `mixed` chia đều ba mức, thiếu thì bù từ mức còn lại */
export function selectQuestionsByDifficulty(
  pool: QuizQuestion[],
  count: number,
  difficulty: DifficultyLevel | 'mixed',
  seed: number,
): QuizQuestion[] {
  if (difficulty !== 'mixed') {
    return pickSome(pool.filter((question) => question.difficulty === difficulty), count, seed);
  }

  const levels: DifficultyLevel[] = ['easy', 'medium', 'hard'];
  const perLevel = Math.floor(count / levels.length);
  const remainder = count % levels.length;
  const picked: QuizQuestion[] = [];

  levels.forEach((level, index) => {
    const quota = perLevel + (index < remainder ? 1 : 0);
    if (quota <= 0) return;
    const bucket = pool.filter((question) => question.difficulty === level);
    picked.push(...pickSome(bucket, quota, seed + index * 7_919));
  });

  // Bù cho đủ số lượng nếu một mức không có đủ câu
  if (picked.length < count) {
    const used = new Set(picked.map((question) => question.id));
    const rest = pool.filter((question) => !used.has(question.id));
    picked.push(...pickSome(rest, count - picked.length, seed + 104_729));
  }

  return shuffleWithSeed(picked, seed);
}

/**
 * Sinh bộ câu hỏi cuối cùng của một lượt làm bài: chọn câu theo cấu hình rồi
 * xáo thứ tự câu và thứ tự đáp án bằng cùng một hạt giống.
 */
export function buildQuestionSet(pool: QuizQuestion[], config: ExamConfig): QuizQuestion[] {
  const filtered = filterQuestions(pool, config);
  const count = Math.max(1, Math.min(config.questionCount, QUIZ.maxQuestionCount));
  const selected = selectQuestionsByDifficulty(filtered, count, config.difficulty, config.seed);

  const ordered = config.shuffleQuestions ? selected : [...selected].sort((a, b) => a.index - b.index);
  if (!config.shuffleOptions) {
    return ordered.map((question, index) => ({ ...question, index: index + 1 }));
  }
  return ordered.map((question, index) => ({
    ...shuffleQuestionOptions(question, config.seed + index * 1_013),
    index: index + 1,
  }));
}

/* ================================ CHẤM ĐIỂM ================================ */

/** Câu hỏi đã được trả lời chưa */
export function isAnswered(question: QuizQuestion, answer: QuizAnswer | undefined): boolean {
  if (!answer) return false;
  if (question.type === 'fill-blank' || question.type === 'code-output') {
    return (answer.answerText ?? '').trim().length > 0;
  }
  return answer.selectedOptionIds.length > 0;
}

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/["'`]/g, '');
}

/**
 * Tỉ lệ đúng của một câu (0-1).
 * Câu nhiều đáp án được tính điểm từng phần: đúng bao nhiêu phần trừ đi chọn sai.
 */
export function correctnessRatio(question: QuizQuestion, answer: QuizAnswer | undefined): number {
  if (!isAnswered(question, answer)) return 0;

  if (question.type === 'fill-blank' || question.type === 'code-output') {
    const expected = normalizeText(question.correctAnswerText ?? '');
    const actual = normalizeText(answer?.answerText ?? '');
    return actual.length > 0 && actual === expected ? 1 : 0;
  }

  const correctIds = question.options.filter((option) => option.isCorrect).map((option) => option.id);
  const selected = answer?.selectedOptionIds ?? [];
  if (correctIds.length === 0) return 0;

  const chosenCorrect = selected.filter((id) => correctIds.includes(id));
  if (question.type === 'single-choice' || question.type === 'true-false') {
    return chosenCorrect.length === correctIds.length && selected.length === correctIds.length ? 1 : 0;
  }

  const wrongIds = question.options.filter((option) => !option.isCorrect).map((option) => option.id);
  const chosenWrong = selected.filter((id) => wrongIds.includes(id));
  const ratio = chosenCorrect.length / correctIds.length - chosenWrong.length / Math.max(1, wrongIds.length);
  return Math.max(0, Number(ratio.toFixed(4)));
}

/** Câu trả lời có đúng hoàn toàn không */
export function isAnswerCorrect(question: QuizQuestion, answer: QuizAnswer | undefined): boolean {
  return correctnessRatio(question, answer) === 1;
}

/** Điểm thô của một câu (đã nhân trọng số `points` và điểm từng phần) */
export function questionScore(question: QuizQuestion, answer: QuizAnswer | undefined): number {
  return Number((question.points * correctnessRatio(question, answer)).toFixed(4));
}

export interface QuizScoreBreakdown {
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  passed: boolean;
  topicScores: QuizTopicScore[];
  conceptScores: Array<{ conceptId: string; correct: number; total: number; percentage: number }>;
  weakTopics: string[];
  weakConceptIds: string[];
}

function groupScores(
  questions: QuizQuestion[],
  answers: Map<string, QuizAnswer>,
  keyOf: (question: QuizQuestion) => string | undefined,
): Array<{ key: string; correct: number; total: number; percentage: number }> {
  const buckets = new Map<string, { correct: number; total: number }>();
  questions.forEach((question) => {
    const key = keyOf(question);
    if (!key) return;
    const bucket = buckets.get(key) ?? { correct: 0, total: 0 };
    bucket.total += 1;
    if (isAnswerCorrect(question, answers.get(question.id))) bucket.correct += 1;
    buckets.set(key, bucket);
  });
  return [...buckets.entries()].map(([key, value]) => ({
    key,
    correct: value.correct,
    total: value.total,
    percentage: value.total === 0 ? 0 : Math.round((value.correct / value.total) * 100),
  }));
}

/**
 * Chấm cả lượt làm bài.
 * `answers` có thể thiếu (câu bỏ trống) — mọi câu trong đề đều được tính vào mẫu số.
 */
export function scoreQuiz(
  questions: QuizQuestion[],
  answers: QuizAnswer[],
  passPercent: number = QUIZ.passPercent,
): QuizScoreBreakdown {
  const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));

  let score = 0;
  let maxScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;

  questions.forEach((question) => {
    const answer = answerMap.get(question.id);
    maxScore += question.points;
    score += questionScore(question, answer);
    if (!isAnswered(question, answer)) {
      skippedCount += 1;
    } else if (isAnswerCorrect(question, answer)) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }
  });

  score = Number(score.toFixed(2));
  maxScore = Number(maxScore.toFixed(2));
  const percentage = maxScore === 0 ? 0 : Math.round((score / maxScore) * 100);

  const topicBuckets = groupScores(questions, answerMap, (question) => question.topic);
  const topicScores: QuizTopicScore[] = topicBuckets.map((bucket) => ({
    topic: bucket.key,
    correct: bucket.correct,
    total: bucket.total,
    percentage: bucket.percentage,
  }));

  const conceptBuckets = groupScores(questions, answerMap, (question) => question.conceptId);

  return {
    score,
    maxScore,
    percentage,
    correctCount,
    incorrectCount,
    skippedCount,
    passed: percentage >= passPercent,
    topicScores,
    conceptScores: conceptBuckets.map((bucket) => ({
      conceptId: bucket.key,
      correct: bucket.correct,
      total: bucket.total,
      percentage: bucket.percentage,
    })),
    weakTopics: topicScores.filter((topic) => topic.percentage < 60).map((topic) => topic.topic),
    weakConceptIds: conceptBuckets
      .filter((bucket) => bucket.percentage < 60)
      .map((bucket) => bucket.key),
  };
}

/** Chi tiết từng câu sau khi nộp (dùng cho màn xem lại đáp án) */
export function buildQuestionResults(
  questions: QuizQuestion[],
  answers: QuizAnswer[],
): QuizQuestionResult[] {
  const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));
  return questions.map((question, index) => {
    const answer = answerMap.get(question.id);
    const selectedIds = new Set(answer?.selectedOptionIds ?? []);
    const labelOf = (id: string) => question.options.find((option) => option.id === id)?.label ?? id;
    const timeSpent = answer?.timeSpentSeconds ?? 0;
    return {
      questionId: question.id,
      index: index + 1,
      content: question.content,
      userAnswerLabels:
        question.type === 'fill-blank' || question.type === 'code-output'
          ? [answer?.answerText ?? '']
          : question.options.filter((option) => selectedIds.has(option.id)).map((option) => option.label),
      correctAnswerLabels:
        question.type === 'fill-blank' || question.type === 'code-output'
          ? [question.correctAnswerText ?? '']
          : question.options.filter((option) => option.isCorrect).map((option) => option.label),
      isCorrect: isAnswerCorrect(question, answer),
      explanation: question.explanation,
      topic: question.topic,
      timeSpentSeconds: timeSpent,
      tooSlow: timeSpent > QUIZ.slowAnswerSeconds,
    };
  });
}

/** Thời gian mỗi câu, dùng cho biểu đồ nhịp độ làm bài */
export function timePerQuestion(
  questions: QuizQuestion[],
  answers: QuizAnswer[],
): Array<{ questionId: string; seconds: number; correct: boolean }> {
  const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));
  return questions.map((question) => ({
    questionId: question.id,
    seconds: answerMap.get(question.id)?.timeSpentSeconds ?? 0,
    correct: isAnswerCorrect(question, answerMap.get(question.id)),
  }));
}

/** Số giây còn lại sau khi trôi `elapsedSeconds` */
export function remainingSeconds(totalSeconds: number, elapsedSeconds: number): number {
  return Math.max(0, totalSeconds - Math.max(0, elapsedSeconds));
}

/** Định dạng đồng hồ đếm ngược mm:ss */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
