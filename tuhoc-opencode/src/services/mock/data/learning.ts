import { computePlacementOutcome } from '@/lib/placement';
import { scoreQuiz, shuffleWithSeed } from '@/lib/quiz-scoring';
import { mockConcepts } from './concepts';
import { mockDocuments } from './documents';
import { mockQuestionsByCourse } from './questions';
import { dayOffset, seeded } from '../mock-utils';
import type {
  CareerSurvey,
  FlashcardPreferences,
  ID,
  LearningEvent,
  PlacementResult,
  QuizAnswer,
  QuizAttempt,
  QuizQuestion,
  QuizTopicScore,
} from '@/types';

/**
 * Dữ liệu mẫu cho **mốc 4** (học tập thích ứng): lượt trắc nghiệm đã làm, kết quả
 * kiểm tra đầu vào, nhật ký sự kiện học tập và tuỳ chọn ôn thẻ.
 *
 * Dữ liệu được sinh **tất định** theo hạt giống nên mọi lần tải lại đều giống
 * nhau — quan trọng để demo, ảnh chụp giao diện và test E2E ổn định.
 */

const iso = (days: number, hours = 20, minutes = 30): string => dayOffset(days, hours, minutes).toISOString();

/** Tuỳ chọn ôn thẻ mặc định của tài khoản demo */
export const defaultFlashcardPreferences: FlashcardPreferences = {
  newCardsPerDay: 20,
  maxCardsPerSession: 40,
  showHintBeforeAnswer: true,
  autoAdvanceSeconds: 0,
  dueFirst: true,
};

/* ============================ LƯỢT TRẮC NGHIỆM ĐÃ LÀM ============================ */

function answerFor(question: QuizQuestion, shouldBeCorrect: boolean, seconds: number): QuizAnswer {
  const base: QuizAnswer = {
    questionId: question.id,
    selectedOptionIds: [],
    timeSpentSeconds: seconds,
    flagged: false,
  };

  if (question.type === 'fill-blank' || question.type === 'code-output') {
    return {
      ...base,
      answerText: shouldBeCorrect ? question.correctAnswerText ?? '' : 'chưa nhớ',
    };
  }

  const option = shouldBeCorrect
    ? question.options.find((item) => item.isCorrect)
    : question.options.find((item) => !item.isCorrect) ?? question.options[0];
  return { ...base, selectedOptionIds: option ? [option.id] : [] };
}

function buildAttempt(params: {
  id: string;
  courseId: ID;
  quizId: string;
  quizTitle: string;
  accuracy: number;
  daysAgo: number;
  seed: number;
  questionCount?: number;
}): QuizAttempt {
  const pool = mockQuestionsByCourse[params.courseId] ?? [];
  const count = Math.min(params.questionCount ?? 8, pool.length);
  const chosen = shuffleWithSeed(pool, params.seed).slice(0, count);
  const random = seeded(params.seed);

  const answers = chosen.map((question) =>
    answerFor(question, random.next() < params.accuracy, 25 + Math.round(random.next() * 45)),
  );
  const breakdown = scoreQuiz(chosen, answers);
  const durationSeconds = answers.reduce((sum, answer) => sum + answer.timeSpentSeconds, 0) + 40;

  return {
    id: params.id,
    quizId: params.quizId,
    quizTitle: params.quizTitle,
    courseId: params.courseId,
    courseName: (pool[0] && mockConcepts.find((concept) => concept.id === chosen[0]?.conceptId)?.courseName) ?? 'Môn học',
    mode: 'practice',
    startedAt: iso(params.daysAgo, 20, 15),
    submittedAt: iso(params.daysAgo, 20, 30),
    durationSeconds,
    answers,
    score: breakdown.score,
    maxScore: breakdown.maxScore,
    correctCount: breakdown.correctCount,
    incorrectCount: breakdown.incorrectCount,
    skippedCount: breakdown.skippedCount,
    passed: breakdown.passed,
    xpEarned: 0,
    status: 'submitted',
  };
}

/** Vài lượt luyện tập gần đây, đủ để mức thành thạo và sơ đồ kiến thức "có sức sống" */
export const mockQuizAttempts: QuizAttempt[] = [
  buildAttempt({ id: 'att_dsa_01', courseId: 'crs_dsa', quizId: 'bank_crs_dsa', quizTitle: 'Luyện tập CTDL & GT', accuracy: 0.7, daysAgo: 9, seed: 21 }),
  buildAttempt({ id: 'att_db_01', courseId: 'crs_db', quizId: 'bank_crs_db', quizTitle: 'Luyện tập Cơ sở dữ liệu', accuracy: 0.55, daysAgo: 6, seed: 33 }),
  buildAttempt({ id: 'att_c_01', courseId: 'crs_c', quizId: 'bank_crs_c', quizTitle: 'Luyện tập Lập trình C', accuracy: 0.82, daysAgo: 4, seed: 45 }),
  buildAttempt({ id: 'att_web_01', courseId: 'crs_web', quizId: 'bank_crs_web', quizTitle: 'Luyện tập Lập trình Web', accuracy: 0.62, daysAgo: 2, seed: 57 }),
  buildAttempt({ id: 'att_dsa_02', courseId: 'crs_dsa', quizId: 'bank_crs_dsa', quizTitle: 'Luyện tập CTDL & GT', accuracy: 0.58, daysAgo: 1, seed: 63 }),
];

/* ============================ KẾT QUẢ KIỂM TRA ĐẦU VÀO ============================ */

function suggestedDocumentsFor(conceptIds: ID[], limit = 3): Array<{ id: ID; title: string; minutes: number }> {
  const documentIds = [...new Set(conceptIds.flatMap((conceptId) => mockConcepts.find((concept) => concept.id === conceptId)?.documentIds ?? []))];
  return documentIds
    .slice(0, limit)
    .map((documentId) => mockDocuments.find((document) => document.id === documentId))
    .filter((document): document is (typeof mockDocuments)[number] => Boolean(document))
    .map((document) => ({ id: document.id, title: document.title, minutes: document.estimatedMinutes }));
}

function buildPlacementResult(params: {
  courseId: ID;
  daysAgo: number;
  seed: number;
  accuracy: number;
}): PlacementResult | null {
  const pool = mockQuestionsByCourse[params.courseId] ?? [];
  if (pool.length === 0) return null;

  const random = seeded(params.seed);
  const chosen = shuffleWithSeed(pool, params.seed).slice(0, Math.min(12, pool.length));
  const answers = chosen.map((question) => answerFor(question, random.next() < params.accuracy, 40));
  const outcome = computePlacementOutcome(chosen, answers, {
    minutesByConcept: Object.fromEntries(mockConcepts.map((concept) => [concept.id, concept.estimatedMinutes])),
  });

  const test = { id: `plt_${params.courseId}` };
  const course = mockConcepts.find((concept) => concept.courseId === params.courseId);

  return {
    testId: test.id,
    courseId: params.courseId,
    courseName: course?.courseName ?? 'Môn học',
    score: outcome.score,
    maxScore: outcome.maxScore,
    percentage: outcome.percentage,
    level: outcome.level,
    completedAt: iso(params.daysAgo, 21, 0),
    topicScores: outcome.topicScores as QuizTopicScore[],
    weakTopics: outcome.weakTopics,
    strongTopics: outcome.strongTopics,
    weaknesses: outcome.weaknesses.map((weakness) => ({
      topic: weakness.topic,
      percentage: weakness.percentage,
      reason: `Đúng ${weakness.correct}/${weakness.total} câu về "${weakness.topic}".`,
      suggestedDocuments: suggestedDocumentsFor(weakness.conceptIds),
      conceptIds: weakness.conceptIds,
    })),
    conceptScores: outcome.conceptScores,
    estimatedTotalMinutes: outcome.estimatedTotalMinutes,
    recommendedWeeklyMinutes: outcome.recommendedWeeklyMinutes,
  };
}

/** Kết quả kiểm tra đầu vào mẫu cho hai môn (để sơ đồ kiến thức có dữ liệu đối chiếu) */
export const mockPlacementResults: PlacementResult[] = [
  buildPlacementResult({ courseId: 'crs_dsa', daysAgo: 12, seed: 71, accuracy: 0.6 }),
  buildPlacementResult({ courseId: 'crs_db', daysAgo: 11, seed: 83, accuracy: 0.5 }),
].filter((result): result is PlacementResult => Boolean(result));

/* ============================ NHẬT KÝ SỰ KIỆN HỌC TẬP ============================ */

/** Sự kiện học tập gần đây — mốc 6 sẽ đọc để cộng XP (mốc 4 chỉ ghi lại) */
export const mockLearningEvents: LearningEvent[] = [
  {
    id: 'lev_seed_01',
    type: 'flashcard-session-complete',
    userId: 'usr_student_01',
    courseId: 'crs_dsa',
    conceptIds: ['cpt_dsa_bst', 'cpt_dsa_hash'],
    minutes: 12,
    payload: { reviewedCards: 18, correctRate: 0.72 },
    occurredAt: iso(-1, 21, 10),
    processed: false,
  },
  {
    id: 'lev_seed_02',
    type: 'quiz-submit',
    userId: 'usr_student_01',
    courseId: 'crs_dsa',
    conceptIds: ['cpt_dsa_graph', 'cpt_dsa_shortest_path'],
    minutes: 14,
    payload: { percentage: 58, passed: false },
    occurredAt: iso(-1, 20, 30),
    processed: false,
  },
  {
    id: 'lev_seed_03',
    type: 'placement-complete',
    userId: 'usr_student_01',
    courseId: 'crs_db',
    conceptIds: ['cpt_db_normalization', 'cpt_db_transaction', 'cpt_db_index'],
    minutes: 20,
    payload: { percentage: 50, level: 'intermediate' },
    occurredAt: iso(-11, 21, 0),
    processed: false,
  },
  {
    id: 'lev_seed_04',
    type: 'roadmap-generated',
    userId: 'usr_student_01',
    courseId: 'crs_dsa',
    conceptIds: ['cpt_dsa_graph'],
    payload: { generatedBy: 'rules', items: 9 },
    occurredAt: iso(-8, 19, 0),
    processed: false,
  },
  {
    id: 'lev_seed_05',
    type: 'career-survey-complete',
    userId: 'usr_student_01',
    conceptIds: [],
    payload: { answers: 12 },
    occurredAt: iso(-5, 22, 5),
    processed: false,
  },
];

/* ============================ KHẢO SÁT NGHỀ NGHIỆP ============================ */

/** Khảo sát đã hoàn thành một lần (người học có thể làm lại bất cứ lúc nào) */
export const mockCareerSurveys: CareerSurvey[] = [
  {
    id: 'cs_seed_01',
    userId: 'usr_student_01',
    questions: [],
    answers: [],
    status: 'not-started',
    currentQuestionIndex: 0,
    updatedAt: iso(-5, 22, 5),
  },
];
