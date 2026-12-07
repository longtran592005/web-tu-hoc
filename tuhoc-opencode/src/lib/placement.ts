import { PLACEMENT } from './constants';
import { isAnswerCorrect, scoreQuiz } from './quiz-scoring';
import type { DifficultyLevel, ID, QuizAnswer, QuizQuestion, QuizTopicScore } from '@/types';

/**
 * Bài kiểm tra đầu vào **thích ứng** (mốc 4, mục 3) — logic thuần, **không gọi AI**.
 *
 * Cách hoạt động:
 * 1. Bắt đầu ở độ khó trung bình.
 * 2. Trả lời đúng ⇒ câu sau khó hơn; trả lời sai ⇒ câu sau dễ hơn.
 * 3. Ưu tiên chọn câu thuộc chủ đề **chưa được hỏi** để bảo đảm phủ hết chủ đề
 *    của môn trước khi kết thúc.
 * 4. Dừng khi đủ số câu tối đa, hoặc đã đủ câu tối thiểu và phủ hết chủ đề.
 *
 * Mọi hàm nhận đủ dữ liệu qua tham số (bể câu hỏi + lịch sử trả lời) nên test
 * được mà không cần mock mạng, và backend thật có thể chạy đúng công thức này.
 */

export interface PlacementConfig {
  maxQuestions: number;
  minQuestions: number;
  topicCoverageTarget: number;
  startDifficulty: DifficultyLevel;
  ladder: DifficultyLevel[];
}

export const DEFAULT_PLACEMENT_CONFIG: PlacementConfig = {
  maxQuestions: PLACEMENT.maxQuestions,
  minQuestions: PLACEMENT.minQuestions,
  topicCoverageTarget: PLACEMENT.topicCoverageTarget,
  startDifficulty: PLACEMENT.startDifficulty,
  ladder: [...PLACEMENT.difficultyLadder],
};

export function resolvePlacementConfig(overrides: Partial<PlacementConfig> = {}): PlacementConfig {
  return { ...DEFAULT_PLACEMENT_CONFIG, ...overrides };
}

/** Bước tiếp theo trên thang độ khó */
export function stepDifficulty(
  current: DifficultyLevel,
  wasCorrect: boolean,
  ladder: DifficultyLevel[] = DEFAULT_PLACEMENT_CONFIG.ladder,
): DifficultyLevel {
  const index = Math.max(0, ladder.indexOf(current));
  const next = wasCorrect ? index + 1 : index - 1;
  return ladder[Math.min(ladder.length - 1, Math.max(0, next))] ?? 'medium';
}

/** Độ khó mục tiêu sau một chuỗi câu đã trả lời */
export function targetDifficultyFor(
  pool: QuizQuestion[],
  answers: QuizAnswer[],
  config: PlacementConfig,
): DifficultyLevel {
  let difficulty = config.startDifficulty;
  answers.forEach((answer) => {
    const question = pool.find((item) => item.id === answer.questionId);
    if (!question) return;
    difficulty = stepDifficulty(difficulty, isAnswerCorrect(question, answer), config.ladder);
  });
  return difficulty;
}

/** Chủ đề trong bể **chưa từng được hỏi** (đã hỏi 1 câu là coi như đã phủ) */
export function uncoveredTopics(pool: QuizQuestion[], answers: QuizAnswer[]): string[] {
  const askedIds = new Set(answers.map((answer) => answer.questionId));
  const visited = new Set<string>();
  pool.forEach((question) => {
    if (askedIds.has(question.id)) visited.add(question.topic);
  });
  const remaining = new Set<string>();
  pool.forEach((question) => {
    if (!visited.has(question.topic)) remaining.add(question.topic);
  });
  return [...remaining].sort((a, b) => a.localeCompare(b, 'vi'));
}

/** Đã kết thúc bài chưa? */
export function isPlacementFinished(
  pool: QuizQuestion[],
  answers: QuizAnswer[],
  config: PlacementConfig = DEFAULT_PLACEMENT_CONFIG,
): boolean {
  if (answers.length >= config.maxQuestions) return true;

  const remaining = pool.filter((question) => !answers.some((answer) => answer.questionId === question.id));
  if (remaining.length === 0) return true;

  if (answers.length < config.minQuestions) return false;

  const allTopics = new Set(pool.map((question) => question.topic));
  const askedTopics = new Set(
    answers
      .map((answer) => pool.find((question) => question.id === answer.questionId)?.topic)
      .filter((topic): topic is string => Boolean(topic)),
  );
  const coveredAll = [...allTopics].every((topic) => askedTopics.has(topic));
  const target = Math.min(config.topicCoverageTarget, allTopics.size);
  return coveredAll || askedTopics.size >= target;
}

/**
 * Chọn câu hỏi kế tiếp.
 * Ưu tiên: chủ đề chưa hỏi → đúng độ khó mục tiêu → mức trung bình → câu còn lại.
 * Tất định theo thứ tự trong bể nên hai lần chạy cùng dữ liệu cho cùng kết quả.
 */
export function selectNextQuestion(
  pool: QuizQuestion[],
  answers: QuizAnswer[],
  config: PlacementConfig = DEFAULT_PLACEMENT_CONFIG,
): QuizQuestion | null {
  const askedIds = new Set(answers.map((answer) => answer.questionId));
  const candidates = pool.filter((question) => !askedIds.has(question.id));
  if (candidates.length === 0) return null;

  const target = targetDifficultyFor(pool, answers, config);
  const uncovered = new Set(uncoveredTopics(pool, answers));

  const rank = (question: QuizQuestion): number => {
    const coverageRank = uncovered.has(question.topic) ? 0 : 1;
    const difficultyRank =
      question.difficulty === target ? 0 : question.difficulty === 'medium' ? 1 : 2;
    return coverageRank * 10 + difficultyRank;
  };

  return [...candidates].sort((a, b) => rank(a) - rank(b) || a.index - b.index)[0] ?? null;
}

/** Mức trình độ từ phần trăm điểm */
export function placementLevel(percentage: number): 'basic' | 'intermediate' | 'good' | 'advanced' {
  const { advanced, good, intermediate } = PLACEMENT.levels;
  if (percentage >= advanced) return 'advanced';
  if (percentage >= good) return 'good';
  if (percentage >= intermediate) return 'intermediate';
  return 'basic';
}

export interface PlacementWeakness {
  topic: string;
  conceptIds: ID[];
  percentage: number;
  correct: number;
  total: number;
}

export interface PlacementOutcome {
  score: number;
  maxScore: number;
  percentage: number;
  level: 'basic' | 'intermediate' | 'good' | 'advanced';
  topicScores: QuizTopicScore[];
  weakTopics: string[];
  strongTopics: string[];
  weaknesses: PlacementWeakness[];
  /** Tỉ lệ đúng 0-100 theo từng khái niệm (mốc 4 dùng cho mức thành thạo) */
  conceptScores: Record<ID, number>;
  estimatedTotalMinutes: number;
  recommendedWeeklyMinutes: number;
}

export interface PlacementOutcomeOptions {
  /** Số phút ước lượng cho mỗi khái niệm (lấy từ `data/concepts.ts`) */
  minutesByConcept?: Record<string, number>;
  /** Số phút mặc định nếu chưa biết */
  defaultMinutesPerConcept?: number;
  /** Số tuần dự kiến để hoàn thành phần bù kiến thức */
  weeks?: number;
}

/**
 * Tính kết quả bài kiểm tra đầu vào từ bể câu hỏi và lịch sử trả lời.
 * Điểm chỉ tính trên **các câu đã hỏi**, không tính câu chưa tới lượt.
 */
export function computePlacementOutcome(
  pool: QuizQuestion[],
  answers: QuizAnswer[],
  options: PlacementOutcomeOptions = {},
): PlacementOutcome {
  const askedIds = new Set(answers.map((answer) => answer.questionId));
  const asked = pool.filter((question) => askedIds.has(question.id));
  const breakdown = scoreQuiz(asked, answers, 0);

  const topicBuckets = new Map<string, { correct: number; total: number; conceptIds: Set<string> }>();
  asked.forEach((question) => {
    const bucket = topicBuckets.get(question.topic) ?? { correct: 0, total: 0, conceptIds: new Set<string>() };
    bucket.total += 1;
    if (question.conceptId) bucket.conceptIds.add(question.conceptId);
    const answer = answers.find((item) => item.questionId === question.id);
    if (isAnswerCorrect(question, answer)) bucket.correct += 1;
    topicBuckets.set(question.topic, bucket);
  });

  const weaknesses: PlacementWeakness[] = [];
  const weakTopics: string[] = [];
  const strongTopics: string[] = [];

  topicBuckets.forEach((bucket, topic) => {
    const percentage = bucket.total === 0 ? 0 : Math.round((bucket.correct / bucket.total) * 100);
    if (percentage >= 80) {
      strongTopics.push(topic);
    }
    if (percentage < 70) {
      weakTopics.push(topic);
      weaknesses.push({
        topic,
        conceptIds: [...bucket.conceptIds],
        percentage,
        correct: bucket.correct,
        total: bucket.total,
      });
    }
  });

  weaknesses.sort((a, b) => a.percentage - b.percentage || a.topic.localeCompare(b.topic, 'vi'));

  const defaultMinutes = options.defaultMinutesPerConcept ?? 50;
  const estimatedTotalMinutes = weaknesses.reduce((total, weakness) => {
    const perConcept = weakness.conceptIds.reduce(
      (sum, conceptId) => sum + (options.minutesByConcept?.[conceptId] ?? defaultMinutes),
      0,
    );
    return total + (perConcept > 0 ? perConcept : defaultMinutes);
  }, 0);

  const weeks = Math.max(1, options.weeks ?? 4);

  return {
    score: breakdown.score,
    maxScore: breakdown.maxScore,
    percentage: breakdown.percentage,
    level: placementLevel(breakdown.percentage),
    topicScores: breakdown.topicScores,
    weakTopics,
    strongTopics,
    weaknesses,
    conceptScores: conceptScoresOf(asked, answers),
    estimatedTotalMinutes: Math.round(estimatedTotalMinutes),
    recommendedWeeklyMinutes: Math.max(120, Math.min(900, Math.round(estimatedTotalMinutes / weeks))),
  };
}

/**
 * Tỉ lệ đúng (0-100) theo **từng khái niệm** của một lượt trắc nghiệm.
 *
 * Dùng chung cho: mức thành thạo (`lib/mastery.ts`), sơ đồ kiến thức và lộ trình.
 * Chỉ tính trên các câu đã hỏi nên không phạt khái niệm chưa xuất hiện.
 */
export function conceptScoresOf(pool: QuizQuestion[], answers: QuizAnswer[]): Record<ID, number> {
  const askedIds = new Set(answers.map((answer) => answer.questionId));
  const buckets = new Map<ID, { correct: number; total: number }>();

  pool
    .filter((question) => askedIds.has(question.id) && question.conceptId)
    .forEach((question) => {
      const conceptId = question.conceptId as ID;
      const bucket = buckets.get(conceptId) ?? { correct: 0, total: 0 };
      bucket.total += 1;
      if (isAnswerCorrect(question, answers.find((answer) => answer.questionId === question.id))) {
        bucket.correct += 1;
      }
      buckets.set(conceptId, bucket);
    });

  const scores: Record<ID, number> = {};
  buckets.forEach((bucket, conceptId) => {
    scores[conceptId] = Math.round((bucket.correct / Math.max(1, bucket.total)) * 100);
  });
  return scores;
}
