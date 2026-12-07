import { QUIZ } from '@/lib/constants';
import {
  buildQuestionResults,
  buildQuestionSet,
  createSeed,
  scoreQuiz,
  shuffleQuestionOptions,
  shuffleWithSeed,
  timePerQuestion,
} from '@/lib/quiz-scoring';
import { learningEventsService } from '@/services/learning-events.service';
import type {
  AddWrongToFlashcardsResult,
  QuizBankFilters,
  QuizService,
  QuizStartPracticeInput,
} from '@/services/quiz.service';
import type {
  ExamConfig,
  ID,
  QuestionBank,
  QuestionBankConceptProgress,
  QuestionQualityStat,
  QuestionBankDetail,
  Quiz,
  QuizDraft,
  QuizHistoryItem,
  QuizQuestion,
  QuizResult,
  QuizSession,
  StartQuizSessionPayload,
  SubmitQuizPayload,
} from '@/types';
import { db } from './db';
import { conceptById, ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import { mockDocuments } from './data/documents';
import { MOCK_LATENCY, mockDelay, seeded } from './mock-utils';

/**
 * Bản mock của **luyện tập & thi trắc nghiệm** (mốc 4, mục 2).
 *
 * Toàn bộ chấm điểm/trộn đề dùng hàm thuần trong `lib/quiz-scoring.ts` nên số liệu
 * hiển thị giống hệt khi backend thật chạy cùng công thức. Giải thích đáp án luôn
 * có sẵn trong dữ liệu ⇒ xem lại KHÔNG tốn lượt AI.
 */

const CLASS_AVERAGE_PERCENT = 63;

function bankOf(bankId: ID): QuestionBank | undefined {
  return db.questionBanks.find((bank) => bank.id === bankId);
}

function questionsOfBank(bankId: ID): QuizQuestion[] {
  const bank = bankOf(bankId);
  if (!bank) return [];
  return db.questions.filter((question) => question.quizId === bankId);
}

function attemptStatsOf(courseId: ID): { attempts: number; accuracy: number; lastAttemptAt?: string } {
  const attempts = db.quizAttempts
    .filter((attempt) => attempt.courseId === courseId)
    .filter((attempt) => attempt.status === 'submitted')
    .sort((a, b) => new Date(b.submittedAt ?? b.startedAt).getTime() - new Date(a.submittedAt ?? a.startedAt).getTime());

  if (attempts.length === 0) return { attempts: 0, accuracy: 0 };
  const totalScore = attempts.reduce((sum, attempt) => sum + attempt.score, 0);
  const totalMax = attempts.reduce((sum, attempt) => sum + Math.max(1, attempt.maxScore), 0);
  return {
    attempts: attempts.length,
    accuracy: totalScore / totalMax,
    lastAttemptAt: attempts[0].submittedAt ?? attempts[0].startedAt,
  };
}

function conceptProgressOf(bankId: ID): QuestionBankConceptProgress[] {
  const questions = questionsOfBank(bankId);
  const conceptIds = [...new Set(questions.map((question) => question.conceptId).filter((id): id is ID => Boolean(id)))];

  return conceptIds.map((conceptId) => {
    const conceptQuestions = questions.filter((question) => question.conceptId === conceptId);
    const questionIds = new Set(conceptQuestions.map((question) => question.id));

    let correct = 0;
    let answered = 0;
    db.quizAttempts
      .filter((attempt) => attempt.status === 'submitted')
      .forEach((attempt) => {
        attempt.answers
          .filter((answer) => questionIds.has(answer.questionId))
          .forEach((answer) => {
            answered += 1;
            const question = db.questions.find((item) => item.id === answer.questionId);
            if (!question) return;
            const correctOptionIds = new Set(question.options.filter((option) => option.isCorrect).map((option) => option.id));
            const selected = new Set(answer.selectedOptionIds);
            const isRight =
              question.type === 'fill-blank'
                ? (answer.answerText ?? '').trim().toLowerCase() === (question.correctAnswerText ?? '').trim().toLowerCase()
                : selected.size === correctOptionIds.size && [...selected].every((id) => correctOptionIds.has(id));
            if (isRight) correct += 1;
          });
      });

    return {
      conceptId,
      name: conceptById.get(conceptId)?.name ?? 'Khái niệm',
      questionCount: conceptQuestions.length,
      correctPercent: answered > 0 ? Math.round((correct / answered) * 100) : null,
    };
  });
}

function toSession(params: {
  attemptId: ID;
  quizId: ID;
  quizTitle: string;
  courseId: ID;
  courseName: string;
  config: ExamConfig;
  questions: QuizQuestion[];
}): QuizSession {
  return {
    attemptId: params.attemptId,
    quizId: params.quizId,
    quizTitle: params.quizTitle,
    courseId: params.courseId,
    courseName: params.courseName,
    config: params.config,
    questions: params.questions,
    startedAt: new Date().toISOString(),
    durationSeconds: params.config.durationMinutes * 60,
    remainingSeconds: params.config.durationMinutes * 60,
  };
}

function buildRecommendations(courseId: ID, weakConceptIds: ID[]): QuizResult['recommendations'] {
  return weakConceptIds.slice(0, 4).map((conceptId) => {
    const concept = conceptById.get(conceptId);
    const document = mockDocuments.find((item) => concept?.documentIds.includes(item.id));
    return {
      title: concept ? `Ôn lại: ${concept.name}` : 'Ôn lại khái niệm còn yếu',
      href: document ? `/library/${document.id}` : `/knowledge-graph?concept=${conceptId}`,
      reason: concept
        ? `Bạn trả lời sai câu hỏi về "${concept.name}". Nên đọc lại tài liệu minh hoạ rồi luyện thẻ ghi nhớ.`
        : 'Khái niệm này xuất hiện trong các câu bạn trả lời sai.',
      minutes: concept?.estimatedMinutes ?? 30,
    };
  });
}

function weakConceptIdsOf(questions: QuizQuestion[], answers: QuizAnswerLike[]): ID[] {
  const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));
  const buckets = new Map<ID, { correct: number; total: number }>();

  questions.forEach((question) => {
    if (!question.conceptId) return;
    const answer = answerMap.get(question.id);
    const bucket = buckets.get(question.conceptId) ?? { correct: 0, total: 0 };
    bucket.total += 1;
    const correctOptionIds = new Set(question.options.filter((option) => option.isCorrect).map((option) => option.id));
    const selected = new Set(answer?.selectedOptionIds ?? []);
    const isRight =
      question.type === 'fill-blank'
        ? (answer?.answerText ?? '').trim().toLowerCase() === (question.correctAnswerText ?? '').trim().toLowerCase()
        : selected.size > 0 && selected.size === correctOptionIds.size && [...selected].every((id) => correctOptionIds.has(id));
    if (isRight) bucket.correct += 1;
    buckets.set(question.conceptId, bucket);
  });

  return [...buckets.entries()]
    .filter(([, bucket]) => bucket.correct / Math.max(1, bucket.total) < 0.5)
    .sort((a, b) => a[1].correct / Math.max(1, a[1].total) - b[1].correct / Math.max(1, b[1].total))
    .map(([conceptId]) => conceptId);
}

interface QuizAnswerLike {
  questionId: ID;
  selectedOptionIds: ID[];
  answerText?: string;
}

/* Mốc 7b.1: hash ổn định từ questionId → seed cố định cho thống kê mô phỏng */
function hashString(value: string): number {
  let hash = 7;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 2147483647;
  }
  return hash || 1;
}

/* ============================ DỊCH VỤ ============================ */

export const mockQuizService: QuizService = {
  async listBanks(filters?: QuizBankFilters): Promise<QuestionBank[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    return db.questionBanks
      .filter((bank) => (filters?.courseId && filters.courseId !== 'all' ? bank.courseId === filters.courseId : true))
      .filter((bank) =>
        filters?.search
          ? `${bank.title} ${bank.description} ${bank.tags.join(' ')}`
              .toLowerCase()
              .includes(filters.search.trim().toLowerCase())
          : true,
      )
      .map((bank) => {
        const stats = attemptStatsOf(bank.courseId);
        return { ...bank, attemptsByUser: stats.attempts, accuracyPercent: stats.accuracy, lastAttemptAt: stats.lastAttemptAt };
      })
      .sort((a, b) => a.courseName.localeCompare(b.courseName, 'vi'));
  },

  async getBank(bankId: ID): Promise<QuestionBankDetail> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const bank = bankOf(bankId);
    if (!bank) throw new Error('Không tìm thấy ngân hàng câu hỏi.');
    const stats = attemptStatsOf(bank.courseId);
    return {
      ...bank,
      attemptsByUser: stats.attempts,
      accuracyPercent: stats.accuracy,
      lastAttemptAt: stats.lastAttemptAt,
      concepts: conceptProgressOf(bankId),
    };
  },

  async listExams(filters?: { courseId?: ID | 'all' }): Promise<Quiz[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.courseExams
      .filter((exam) => (filters?.courseId && filters.courseId !== 'all' ? exam.courseId === filters.courseId : true))
      .map(({ config, ...quiz }) => quiz)
      .sort((a, b) => a.courseName.localeCompare(b.courseName, 'vi'));
  },

  async getExam(examId: ID): Promise<Quiz> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const exam = db.courseExams.find((item) => item.id === examId);
    if (!exam) throw new Error('Không tìm thấy đề thi.');
    const { config, ...quiz } = exam;
    return quiz;
  },

  async startSession(payload: StartQuizSessionPayload): Promise<QuizSession> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    const exam = payload.quizId ? db.courseExams.find((item) => item.id === payload.quizId) : undefined;
    const bank = payload.bankId ? bankOf(payload.bankId) : undefined;
    const pool = exam ? questionsOfBank(`bank_${exam.courseId}`) : bank ? questionsOfBank(bank.id) : [];

    if (pool.length === 0) throw new Error('Bể câu hỏi trống — không thể tạo đề.');

    const config: ExamConfig = { ...(exam?.config ?? payload.config), ...payload.config, ...(exam ? { seed: exam.config.seed } : {}) };
    const questions = buildQuestionSet(pool, config);
    const session = toSession({
      attemptId: makeId('att'),
      quizId: exam?.id ?? bank?.id ?? 'custom',
      quizTitle: exam?.title ?? bank?.title ?? 'Luyện tập',
      courseId: exam?.courseId ?? bank?.courseId ?? '',
      courseName: exam?.courseName ?? bank?.courseName ?? 'Môn học',
      config,
      questions,
    });

    db.quizSessions = [...db.quizSessions, session];
    return session;
  },

  async startPractice(input: QuizStartPracticeInput): Promise<QuizSession> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    const bank = bankOf(input.bankId);
    if (!bank) throw new Error('Không tìm thấy ngân hàng câu hỏi.');

    const seed = input.seed ?? createSeed(`${bank.id}_${Date.now()}`);
    const config: ExamConfig = {
      mode: 'practice',
      courseId: bank.courseId,
      chapterId: input.chapterId ?? 'all',
      conceptIds: input.conceptId ? [input.conceptId] : undefined,
      questionCount: input.questionCount,
      difficulty: input.difficulty,
      durationMinutes: Math.max(1, Math.ceil((input.questionCount * QUIZ.minutesPerQuestion * 60) / 60)),
      shuffleQuestions: true,
      shuffleOptions: true,
      showAnswerImmediately: input.showAnswerImmediately ?? true,
      passPercent: QUIZ.passPercent,
      seed,
    };

    const questions = buildQuestionSet(questionsOfBank(bank.id), config);
    const session = toSession({
      attemptId: makeId('att'),
      quizId: bank.id,
      quizTitle: `Luyện tập ${bank.courseShortName}`,
      courseId: bank.courseId,
      courseName: bank.courseName,
      config,
      questions,
    });

    db.quizSessions = [...db.quizSessions, session];
    return session;
  },

  async getSession(attemptId: ID): Promise<QuizSession | null> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.quizSessions.find((session) => session.attemptId === attemptId) ?? null;
  },

  async saveDraft(draft: QuizDraft): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    db.quizDrafts = { ...db.quizDrafts, [draft.attemptId]: { ...draft, savedAt: new Date().toISOString() } };
    persistLearning();
  },

  async getDraft(attemptId: ID): Promise<QuizDraft | null> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.quizDrafts[attemptId] ?? null;
  },

  async clearDraft(attemptId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const next = { ...db.quizDrafts };
    delete next[attemptId];
    db.quizDrafts = next;
    persistLearning();
  },

  async submitAttempt(payload: SubmitQuizPayload): Promise<QuizResult> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();

    const session = db.quizSessions.find((item) => item.attemptId === payload.attemptId);
    if (!session) throw new Error('Phiên làm bài không tồn tại hoặc đã nộp.');

    const questions = session.questions;
    const breakdown = scoreQuiz(questions, payload.answers, session.config.passPercent);
    const weakConceptIds = weakConceptIdsOf(questions, payload.answers);

    const attempt = {
      id: session.attemptId,
      quizId: session.quizId,
      quizTitle: session.quizTitle,
      courseId: session.courseId,
      courseName: session.courseName,
      mode: session.config.mode,
      startedAt: session.startedAt,
      submittedAt: new Date().toISOString(),
      durationSeconds: payload.durationSeconds,
      answers: payload.answers,
      score: breakdown.score,
      maxScore: breakdown.maxScore,
      correctCount: breakdown.correctCount,
      incorrectCount: breakdown.incorrectCount,
      skippedCount: breakdown.skippedCount,
      passed: breakdown.passed,
      xpEarned: 0,
      status: 'submitted' as const,
    };

    const result: QuizResult = {
      ...attempt,
      questionResults: buildQuestionResults(questions, payload.answers),
      topicScores: breakdown.topicScores,
      weakTopics: breakdown.topicScores.filter((topic) => topic.percentage < 60).map((topic) => topic.topic),
      strongTopics: breakdown.topicScores.filter((topic) => topic.percentage >= 80).map((topic) => topic.topic),
      comparedToClassAverage: breakdown.percentage - CLASS_AVERAGE_PERCENT,
      recommendations: buildRecommendations(session.courseId, weakConceptIds),
      timePerQuestion: timePerQuestion(questions, payload.answers),
    };

    db.quizAttempts = [...db.quizAttempts, attempt];
    db.quizResults = [...db.quizResults.filter((item) => item.id !== result.id), result];
    db.quizSessions = db.quizSessions.filter((item) => item.attemptId !== payload.attemptId);
    const remainingDrafts = { ...db.quizDrafts };
    delete remainingDrafts[payload.attemptId];
    db.quizDrafts = remainingDrafts;

    await learningEventsService.emit({
      type: 'quiz-submit',
      courseId: session.courseId,
      conceptIds: weakConceptIds,
      minutes: Math.max(1, Math.round(payload.durationSeconds / 60)),
      payload: {
        attemptId: attempt.id,
        percentage: breakdown.percentage,
        passed: breakdown.passed,
        autoSubmitted: payload.autoSubmitted ?? false,
        incorrectCount: breakdown.incorrectCount,
      },
    });

    persistLearning();
    return result;
  },

  async getResult(attemptId: ID): Promise<QuizResult | null> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.quizResults.find((result) => result.id === attemptId) ?? null;
  },

  async listHistory(limit = 20): Promise<QuizHistoryItem[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const submitted = db.quizAttempts
      .filter((attempt) => attempt.status === 'submitted')
      .sort((a, b) => new Date(b.submittedAt ?? b.startedAt).getTime() - new Date(a.submittedAt ?? a.startedAt).getTime());

    return submitted.slice(0, limit).map((attempt, index) => {
      const previous = submitted[index + 1];
      const percentage = Math.round((attempt.score / Math.max(1, attempt.maxScore)) * 100);
      const previousPercentage = previous ? Math.round((previous.score / Math.max(1, previous.maxScore)) * 100) : undefined;
      const result = db.quizResults.find((item) => item.id === attempt.id);
      return {
        ...attempt,
        percentage,
        deltaPercent: previousPercentage !== undefined ? percentage - previousPercentage : undefined,
        weakTopicCount: result?.weakTopics.length ?? 0,
      };
    });
  },

  async abandonAttempt(attemptId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    db.quizSessions = db.quizSessions.filter((session) => session.attemptId !== attemptId);
    const remaining = { ...db.quizDrafts };
    delete remaining[attemptId];
    db.quizDrafts = remaining;
    persistLearning();
  },

  async addWrongToFlashcards(attemptId: ID, questionIds: ID[]): Promise<AddWrongToFlashcardsResult> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    const result = db.quizResults.find((item) => item.id === attemptId);
    const questions = db.questions.filter((question) => questionIds.includes(question.id));
    const courseId =
      result?.courseId ?? db.questionBanks.find((item) => item.id === questions[0]?.quizId)?.courseId ?? '';
    const bank = db.questionBanks.find((item) => item.courseId === courseId);

    let deck = db.decks.find((item) => item.id === `deck_wrong_${courseId}`);
    if (!deck) {
      deck = {
        id: `deck_wrong_${courseId}`,
        name: `Câu sai — ${bank?.courseShortName ?? 'Môn học'}`,
        description: 'Thẻ được tạo tự động từ các câu trả lời sai khi luyện tập/thi thử.',
        courseId,
        courseName: bank?.courseName ?? 'Môn học',
        courseShortName: bank?.courseShortName ?? 'Môn',
        colorHex: '#dc2626',
        ownerId: db.currentUserId,
        isPublic: false,
        isShared: false,
        tags: ['câu sai', 'ôn lại'],
        cardCount: 0,
        dueCount: 0,
        newCount: 0,
        learningCount: 0,
        masteredCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        fromSharedLibrary: false,
      };
      db.decks = [deck, ...db.decks];
    }

    let created = 0;
    let skipped = 0;
    questions.forEach((question) => {
      const correctLabels = question.options.filter((option) => option.isCorrect).map((option) => option.label);
      const front = question.content;
      if (db.flashcards.some((card) => card.deckId === deck!.id && card.front === front)) {
        skipped += 1;
        return;
      }
      db.flashcards = [
        ...db.flashcards,
        {
          id: makeId('card'),
          deckId: deck!.id,
          front,
          back: correctLabels.length > 0 ? correctLabels.join(' / ') : question.correctAnswerText ?? '',
          hint: question.codeSnippet ? 'Xem lại đoạn mã trong câu hỏi gốc.' : undefined,
          extra: question.explanation,
          tags: ['câu sai', question.topic],
          difficulty: question.difficulty,
          sm2: {
            easeFactor: 2.5,
            repetitions: 0,
            intervalDays: 0,
            lastReviewedAt: null,
            dueDate: null,
            lapses: 0,
            totalReviews: 0,
            correctReviews: 0,
          },
          createdBy: 'user',
          isAiGenerated: false,
          suspended: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];
      created += 1;
    });

    persistLearning();
    return { deckId: deck.id, deckName: deck.name, created, skipped };
  },

  async addToReviewList(questionIds: ID[]): Promise<ID[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    db.quizReviewList = [...new Set([...db.quizReviewList, ...questionIds])];
    persistLearning();
    return db.quizReviewList;
  },

  async removeFromReviewList(questionIds: ID[]): Promise<ID[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    db.quizReviewList = db.quizReviewList.filter((id) => !questionIds.includes(id));
    persistLearning();
    return db.quizReviewList;
  },

  async getReviewList(): Promise<QuizQuestion[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.questions.filter((question) => db.quizReviewList.includes(question.id));
  },

  async createQuestion(payload: Partial<QuizQuestion>): Promise<QuizQuestion> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const id = payload.id || `q_${Date.now()}`;
    const question: QuizQuestion = {
      id,
      quizId: payload.quizId || 'quiz_db_01',
      index: db.questions.length + 1,
      type: payload.type || 'single-choice',
      content: payload.content || 'Nội dung câu hỏi',
      options: payload.options || [
        { id: 'opt_1', label: 'Phương án A', isCorrect: true },
        { id: 'opt_2', label: 'Phương án B', isCorrect: false },
      ],
      explanation: payload.explanation || 'Giải thích đáp án',
      difficulty: payload.difficulty || 'medium',
      topic: payload.topic || 'Kiến thức chung',
      points: 1,
      suggestedSeconds: 60,
      createdBy: (payload.createdBy as any) || 'teacher',
      approved: payload.approved !== undefined ? payload.approved : true,
    };
    db.questions.push(question);
    persistLearning();
    return question;
  },

  async listAiGeneratedQuestions(): Promise<QuizQuestion[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.questions.filter((q) => q.createdBy === 'ai' && !q.approved);
  },

  async reviewAiQuestion(questionId: ID, approved: boolean): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const q = db.questions.find((item) => item.id === questionId);
    if (!q) throw new Error('Không tìm thấy câu hỏi.');
    if (approved) {
      q.approved = true;
    } else {
      db.questions = db.questions.filter((item) => item.id !== questionId);
    }
    persistLearning();
  },

  async removeBank(bankId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    db.questionBanks = db.questionBanks.filter((b: QuestionBank) => b.id !== bankId);
    persistLearning();
  },

  /**
   * Mốc 7b.1: thống kê tỉ lệ đúng từng câu hỏi để phát hiện câu hỏi tệ.
   *
   * Nguồn dữ liệu (7c.0):
   * - Số liệu được tính từ các lượt làm thật trong `db.quizAttempts` (đã nộp).
   * - Chỉ khi một câu chưa đủ ngưỡng mẫu (mặc định 8 lượt) mới dùng dữ liệu
   *   MÔ PHỎNG seed cố định; mỗi dòng ghi rõ `dataSource` + ghi chú để giảng viên
   *   không nhầm số mô phỏng với số thật.
   */
  async getQuestionQualityStats(courseId?: ID): Promise<{ items: QuestionQualityStat[]; simulatedNote: string }> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    const MIN_REAL_SAMPLE = 8;
    const banks = db.questionBanks.filter((bank) =>
      courseId && courseId !== 'all' ? bank.courseId === courseId : true,
    );
    /* Lượt làm thật trong kho QuizAttempt (không trộn dữ liệu mô phỏng) */
    const realByQuestion = new Map<ID, { attempts: number; correct: number }>();
    db.quizAttempts.forEach((attempt) => {
      if (attempt.status !== 'submitted') return;
      attempt.answers.forEach((answer) => {
        const entry = realByQuestion.get(answer.questionId) ?? { attempts: 0, correct: 0 };
        entry.attempts += 1;
        const question = db.questions.find((q) => q.id === answer.questionId);
        const isCorrect = question
          ? (question.options
              .filter((option) => option.isCorrect)
              .map((option) => option.id)
              .sort()
              .join('|') === [...answer.selectedOptionIds].sort().join('|')) ||
            (question.correctAnswerText !== undefined && answer.answerText === question.correctAnswerText)
          : false;
        if (isCorrect) entry.correct += 1;
        realByQuestion.set(answer.questionId, entry);
      });
    });

    const items: QuestionQualityStat[] = [];
    banks.forEach((bank) => {
      db.questions
        .filter((question) => question.quizId === bank.id)
        .forEach((question) => {
          const real = realByQuestion.get(question.id);
          const realAttempts = real?.attempts ?? 0;
          const useReal = realAttempts >= MIN_REAL_SAMPLE;

          let attempts: number;
          let correctCount: number;
          if (useReal) {
            attempts = realAttempts;
            correctCount = real!.correct;
          } else {
            /* Seed cố định từ questionId ⇒ cùng một câu luôn ra cùng thống kê mô phỏng */
            const rng = seeded(hashString(question.id));
            attempts = 4 + Math.floor(rng.next() * 26); // 4..29
            const simCorrectRate = rng.next();
            correctCount = Math.round(attempts * simCorrectRate);
          }

          const correctPercent = Math.round((correctCount / Math.max(1, attempts)) * 100);
          let suspicion: QuestionQualityStat['suspicion'] = 'none';
          if (attempts >= MIN_REAL_SAMPLE && correctPercent < 35) suspicion = 'suspected-bad';
          else if (attempts >= MIN_REAL_SAMPLE && correctPercent > 95) suspicion = 'too-easy';
          items.push({
            questionId: question.id,
            content: question.content,
            bankId: bank.id,
            bankName: bank.title,
            createdBy: question.createdBy,
            approved: question.approved,
            attempts,
            correctCount,
            correctPercent,
            suspectedBad: suspicion === 'suspected-bad',
            suspicion,
            dataSource: useReal ? 'real' : 'simulated',
            realAttempts,
            minimumSampleSize: MIN_REAL_SAMPLE,
            dataSourceNote: useReal
              ? `Dữ liệu thật từ ${realAttempts} lượt làm bài (≥ ${MIN_REAL_SAMPLE}).`
              : `Mô phỏng seed cố định — mới có ${realAttempts}/${MIN_REAL_SAMPLE} lượt làm thật.`,
          });
        });
    });
    /* Câu nghi ngờ nổi lên trước */
    items.sort((a, b) => {
      const rankOf = (item: QuestionQualityStat) => (item.suspectedBad ? 0 : item.suspicion === 'too-easy' ? 1 : 2);
      return rankOf(a) - rankOf(b) || a.correctPercent - b.correctPercent;
    });
    const realCount = items.filter((item) => item.dataSource === 'real').length;
    const simulatedCount = items.length - realCount;
    return {
      items,
      simulatedNote: `Nguồn: ${realCount} câu đủ mẫu thật (≥ ${MIN_REAL_SAMPLE} lượt từ QuizAttempt); ${simulatedCount} câu chưa đủ mẫu nên dùng dữ liệu MÔ PHỎNG SEED CỐ ĐỊNH và được gắn nhãn rõ.`,
    };
  },
};

/** Xuất vài hàm thuần để test nhanh ở tầng mock */
export const quizMockInternals = { weakConceptIdsOf, conceptProgressOf, shuffleWithSeed, shuffleQuestionOptions };
