import { PLACEMENT } from '@/lib/constants';
import { computePlacementOutcome, isPlacementFinished, resolvePlacementConfig, selectNextQuestion } from '@/lib/placement';
import { learningEventsService } from '@/services/learning-events.service';
import type { PlacementService, PlacementSubmitResult } from '@/services/placement.service';
import type { ID, PlacementTest, PlacementTestSession, QuizAnswer, QuizQuestion } from '@/types';
import { db } from './db';
import { conceptById, clearPlacementDraft, ensureLearningHydrated, makeId, persistLearning, upsertPlacementDraft } from './learning-store';
import { mockDocuments } from './data/documents';
import { MOCK_LATENCY, mockDelay } from './mock-utils';

/**
 * Bản mock của **bài kiểm tra đầu vào thích ứng** (mốc 4, mục 3).
 *
 * - Bể câu hỏi lấy theo môn; việc chọn câu kế tiếp do `lib/placement.ts` quyết định
 *   (thuần, tất định, test được) nên demo hành xử y hệt backend thật.
 * - Tiến độ lưu ở `db.placementDrafts` (`alh:learning-state:<userId>`) ⇒ F5 không mất bài.
 * - Kết quả suy ra điểm theo chủ đề, mức tổng quát và danh sách điểm yếu kèm tài liệu
 *   gợi ý — đây là dữ liệu đầu vào cho lộ trình, sơ đồ kiến thức và cố vấn nghề nghiệp.
 */

function testById(testId: ID): PlacementTest | undefined {
  return db.placementTests.find((test) => test.id === testId);
}

function poolOfTest(test: PlacementTest): QuizQuestion[] {
  return db.questions.filter((question) => question.quizId === `bank_${test.courseId}`);
}

function minutesByConcept(): Record<ID, number> {
  const map: Record<ID, number> = {};
  conceptById.forEach((concept, conceptId) => {
    map[conceptId] = concept.estimatedMinutes;
  });
  return map;
}

function deductPlacementStartLevel(percentage: number): PlacementTest['suggestedStartLevel'] {
  if (percentage >= 80) return 'advanced';
  if (percentage >= 45) return 'intermediate';
  return 'basic';
}

export const mockPlacementService: PlacementService = {
  async listTests(): Promise<PlacementTest[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    return db.placementTests.map((test) => {
      const result = db.placementResults.find((item) => item.testId === test.id);
      return {
        ...test,
        status: result ? 'completed' : db.placementDrafts[test.id] ? 'in-progress' : 'not-started',
        lastScore: result?.percentage,
        lastCompletedAt: result?.completedAt,
        suggestedStartLevel: result ? deductPlacementStartLevel(result.percentage) : test.suggestedStartLevel,
      };
    });
  },

  async getTest(testId: ID): Promise<PlacementTest> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const test = testById(testId);
    if (!test) throw new Error('Không tìm thấy bài kiểm tra đầu vào.');
    const result = db.placementResults.find((item) => item.testId === test.id);
    return {
      ...test,
      status: result ? 'completed' : db.placementDrafts[test.id] ? 'in-progress' : 'not-started',
      lastScore: result?.percentage,
      lastCompletedAt: result?.completedAt,
      suggestedStartLevel: result ? deductPlacementStartLevel(result.percentage) : test.suggestedStartLevel,
    };
  },

  async startTest(payload): Promise<PlacementTestSession> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    const test = testById(payload.testId);
    if (!test) throw new Error('Không tìm thấy bài kiểm tra đầu vào.');

    const draft = db.placementDrafts[test.id];
    const attemptId = draft?.attemptId ?? makeId('pla');
    const answers = draft?.answers ?? [];

    const session: PlacementTestSession = {
      attemptId,
      test,
      questions: poolOfTest(test),
      startedAt: draft?.startedAt ?? new Date().toISOString(),
      remainingSeconds: draft?.remainingSeconds ?? test.durationMinutes * 60,
      history: answers,
    };

    upsertPlacementDraft({
      testId: test.id,
      attemptId,
      answers,
      startedAt: session.startedAt,
      remainingSeconds: session.remainingSeconds,
      updatedAt: new Date().toISOString(),
    });
    persistLearning();
    return session;
  },

  async nextQuestion(payload): Promise<QuizQuestion | null> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();

    const draft = Object.values(db.placementDrafts).find((item) => item.attemptId === payload.attemptId);
    const test = draft ? testById(draft.testId) : undefined;
    if (!test) return null;

    const pool = poolOfTest(test);
    const config = resolvePlacementConfig({ maxQuestions: test.questionCount });
    if (isPlacementFinished(pool, payload.answers, config)) return null;
    return selectNextQuestion(pool, payload.answers, config);
  },

  async saveProgress(payload): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const draft = Object.values(db.placementDrafts).find((item) => item.attemptId === payload.attemptId);
    if (!draft) return;
    upsertPlacementDraft({
      ...draft,
      answers: payload.answers,
      remainingSeconds: payload.remainingSeconds,
      updatedAt: new Date().toISOString(),
    });
    persistLearning();
  },

  async submit(payload): Promise<PlacementSubmitResult> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();

    const draft = Object.values(db.placementDrafts).find((item) => item.attemptId === payload.attemptId);
    const test = draft ? testById(draft.testId) : undefined;
    if (!test) throw new Error('Phiên kiểm tra đầu vào không tồn tại.');

    const pool = poolOfTest(test);
    const outcome = computePlacementOutcome(pool, payload.answers, { minutesByConcept: minutesByConcept() });

    const result = {
      testId: test.id,
      courseId: test.courseId,
      courseName: test.courseName,
      score: outcome.score,
      maxScore: outcome.maxScore,
      percentage: outcome.percentage,
      level: outcome.level,
      completedAt: new Date().toISOString(),
      topicScores: outcome.topicScores,
      weakTopics: outcome.weakTopics,
      strongTopics: outcome.strongTopics,
      weaknesses: outcome.weaknesses.map((weakness) => ({
        topic: weakness.topic,
        percentage: weakness.percentage,
        reason: `Đúng ${weakness.correct}/${weakness.total} câu về "${weakness.topic}".`,
        conceptIds: weakness.conceptIds,
        suggestedDocuments: weakness.conceptIds
          .flatMap((conceptId) => conceptById.get(conceptId)?.documentIds ?? [])
          .map((documentId) => mockDocuments.find((document) => document.id === documentId))
          .filter((document): document is (typeof mockDocuments)[number] => Boolean(document))
          .slice(0, 3)
          .map((document) => ({ id: document.id, title: document.title, minutes: document.estimatedMinutes })),
      })),
      conceptScores: outcome.conceptScores,
      estimatedTotalMinutes: outcome.estimatedTotalMinutes,
      recommendedWeeklyMinutes: outcome.recommendedWeeklyMinutes,
    };

    db.placementResults = [...db.placementResults.filter((item) => item.testId !== test.id), result];
    clearPlacementDraft(test.id);

    const weakConceptIds = Object.entries(outcome.conceptScores)
      .filter(([, percentage]) => percentage < 50)
      .map(([conceptId]) => conceptId);

    await learningEventsService.emit({
      type: 'placement-complete',
      courseId: test.courseId,
      conceptIds: weakConceptIds,
      minutes: Math.max(1, Math.round(payload.durationSeconds / 60)),
      payload: {
        testId: test.id,
        percentage: outcome.percentage,
        level: outcome.level,
        weakTopicCount: outcome.weakTopics.length,
      },
    });

    persistLearning();
    return { result, generatedBy: 'rules' };
  },

  async getResult(testId: ID) {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.placementResults.find((item) => item.testId === testId) ?? null;
  },

  async listResults() {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return [...db.placementResults].sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
    );
  },
};

/** Số câu tối đa của bài kiểm tra đầu vào (dùng cho thanh tiến độ ở giao diện) */
export const PLACEMENT_MAX_QUESTIONS = PLACEMENT.maxQuestions;

export type { QuizAnswer };
