import { buildCareerMatches, confidenceLabel, topMatch } from '@/lib/career';
import { vnDateKey } from '@/lib/vn-date';
import { learningEventsService } from '@/services/learning-events.service';
import type { CareerMatchBundle, CareerService, CareerTrackDetail } from '@/services/career.service';
import type { CareerMatch, CareerSurvey, CareerTrackId, ID } from '@/types';
import { db } from './db';
import { REQUIRED_CONCEPTS_BY_TRACK, mockCareerSurveyQuestions, mockCareerTracks } from './data/career';
import { mockConcepts } from './data/concepts';
import { mockCourses } from './data/courses';
import { ensureLearningHydrated, makeId, masteryMap, persistLearning } from './learning-store';
import { learningMinutesIn } from './learning-events.mock';
import { MOCK_LATENCY, mockDelay } from './mock-utils';

/**
 * Bản mock của **cố vấn nghề nghiệp** (mốc 4, mục 6).
 *
 * Chấm điểm hoàn toàn bằng `lib/career.ts` (thuần) nên kết quả **tất định** và
 * không tốn lượt AI. Kết quả được lưu lại để dùng cho lộ trình và cho chế độ
 * "Tư vấn lộ trình và nghề nghiệp" của cố vấn AI (mốc 3) — lúc đó chỉ gửi bản
 * tóm tắt gọn, không gửi toàn bộ dữ liệu học tập.
 */

/** Hướng nghề ⇒ mục tiêu lộ trình tương ứng (dùng khi tạo lộ trình từ hướng nghề) */
const TRACK_TO_GOAL: Record<CareerTrackId, 'web-internship' | 'ai-data' | 'devops' | 'mobile' | 'security' | 'improve-gpa'> = {
  frontend: 'web-internship',
  backend: 'web-internship',
  fullstack: 'web-internship',
  mobile: 'mobile',
  'ai-ml': 'ai-data',
  'data-engineer': 'ai-data',
  devops: 'devops',
  testing: 'improve-gpa',
  security: 'security',
  'game-dev': 'improve-gpa',
  embedded: 'improve-gpa',
};

function currentSurvey(): CareerSurvey | null {
  return db.careerSurveys.find((survey) => survey.userId === db.currentUserId) ?? null;
}

function computeMatches(): CareerMatch[] {
  const survey = currentSurvey();
  const answers = survey?.answers ?? [];
  const metrics = {
    studyMinutes: learningMinutesIn(30),
    // Mốc 5 sẽ nối số bài luyện code thật; ở mốc 4 lấy 0 để không thổi phồng điểm năng lực
    codeSolved: 0,
  };

  return buildCareerMatches({
    questions: mockCareerSurveyQuestions,
    answers,
    tracks: mockCareerTracks,
    concepts: mockConcepts,
    requiredConceptsByTrack: REQUIRED_CONCEPTS_BY_TRACK,
    mastery: masteryMap(),
    metrics,
  });
}

function bundleOf(survey: CareerSurvey | null, matches: CareerMatch[]): CareerMatchBundle {
  return {
    matches,
    confidence: confidenceLabel(matches),
    surveyCompletedAt: survey?.completedAt,
  };
}

export const mockCareerService: CareerService = {
  async listTracks() {
    await mockDelay(MOCK_LATENCY.instant);
    return mockCareerTracks;
  },

  async getSurveyQuestions() {
    await mockDelay(MOCK_LATENCY.instant);
    return mockCareerSurveyQuestions;
  },

  async getSurvey() {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return currentSurvey();
  },

  async saveSurvey(payload) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();

    const existing = currentSurvey();
    const survey: CareerSurvey = {
      id: payload.surveyId ?? existing?.id ?? makeId('csur'),
      userId: db.currentUserId,
      questions: mockCareerSurveyQuestions,
      answers: payload.answers,
      status: payload.complete === true ? 'completed' : 'in-progress',
      currentQuestionIndex: payload.currentQuestionIndex,
      startedAt: existing?.startedAt ?? new Date().toISOString(),
      completedAt: payload.complete === true ? new Date().toISOString() : undefined,
      updatedAt: new Date().toISOString(),
    };

    db.careerSurveys = [survey, ...db.careerSurveys.filter((item) => item.id !== survey.id)];
    persistLearning();
    return survey;
  },

  async submitSurvey(payload) {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();

    const existing = currentSurvey();
    const survey: CareerSurvey = {
      id: payload.surveyId ?? existing?.id ?? makeId('csur'),
      userId: db.currentUserId,
      questions: mockCareerSurveyQuestions,
      answers: payload.answers,
      status: 'completed',
      currentQuestionIndex: mockCareerSurveyQuestions.length,
      startedAt: existing?.startedAt ?? new Date().toISOString(),
      completedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.careerSurveys = [survey, ...db.careerSurveys.filter((item) => item.id !== survey.id)];

    const matches = computeMatches();
    db.careerMatches = matches;

    const best = topMatch(matches);
    await learningEventsService.emit({
      type: 'career-survey-complete',
      minutes: 8,
      payload: {
        surveyId: survey.id,
        topTrackId: best?.trackId ?? '',
        topFitScore: best?.fitScore ?? 0,
      },
    });

    persistLearning();
    return { survey, bundle: bundleOf(survey, matches) };
  },

  async getMatches(): Promise<CareerMatchBundle> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const survey = currentSurvey();
    const matches = db.careerMatches.length > 0 ? db.careerMatches : computeMatches();
    if (survey?.status === 'completed' && db.careerMatches.length === 0) {
      db.careerMatches = matches;
      persistLearning();
    }
    return bundleOf(survey, matches);
  },

  async getTrackDetail(trackId): Promise<CareerTrackDetail> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();

    const track = mockCareerTracks.find((item) => item.id === trackId);
    if (!track) throw new Error('Không tìm thấy hướng nghề.');

    const mastery = masteryMap();
    const requiredConcepts = (REQUIRED_CONCEPTS_BY_TRACK[trackId] ?? [])
      .map((conceptId) => mockConcepts.find((concept) => concept.id === conceptId))
      .filter((concept): concept is (typeof mockConcepts)[number] => Boolean(concept))
      .map((concept) => ({
        conceptId: concept.id,
        name: concept.name,
        courseName: mockCourses.find((course) => course.id === concept.courseId)?.name ?? 'Môn học',
        level: mastery[concept.id]?.level ?? 'not-started',
        masteryScore: mastery[concept.id]?.score ?? 0,
        estimatedMinutes: concept.estimatedMinutes,
      }));

    const match = (db.careerMatches.length > 0 ? db.careerMatches : computeMatches()).find((item) => item.trackId === trackId) ?? null;

    return {
      track,
      match,
      requiredConcepts,
      missingSkills: match?.missingSkills ?? [],
      studyPlanMinutes: requiredConcepts
        .filter((concept) => concept.level !== 'strong')
        .reduce((sum, concept) => sum + concept.estimatedMinutes, 0),
    };
  },

  async createRoadmapForTrack(payload) {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();

    const track = mockCareerTracks.find((item) => item.id === payload.trackId);
    if (!track) throw new Error('Không tìm thấy hướng nghề.');

    const goal = TRACK_TO_GOAL[payload.trackId];
    const { roadmapService } = await import('@/services/roadmap.service');
    const path = await roadmapService.generate({
      goal,
      courseIds: [],
      weeklyMinutes: payload.weeklyMinutes ?? 420,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });

    path.title = `${track.name} · ${path.milestones.length} tuần`;
    path.tuneNote = `Sinh từ cố vấn nghề nghiệp (hướng phù hợp ${Math.round(topMatch(computeMatches())?.fitScore ?? 0)}%).`;

    // Ghi lại lộ trình kèm phần ghi chú của hướng nghề
    const stored = db.learningPaths.find((item) => item.id === path.id);
    if (stored) {
      stored.title = path.title;
      stored.tuneNote = path.tuneNote;
    }
    persistLearning();
    return stored ?? path;
  },

  async resetSurvey(): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    db.careerSurveys = db.careerSurveys.filter((survey) => survey.userId !== db.currentUserId);
    db.careerMatches = [];
    persistLearning();
  },

  async getAdvisorSummary(): Promise<string> {
    await mockDelay(MOCK_LATENCY.instant);
    return buildCareerAdvisorSummary();
  },
};

/**
 * Bản tóm tắt gọn hồ sơ nghề nghiệp **dùng dữ liệu thật** (khảo sát, mức thành thạo
 * theo khái niệm, lộ trình đang học) để chế độ "Tư vấn lộ trình và nghề nghiệp" của
 * cố vấn AI (mốc 3) đọc thay vì dữ liệu giả riêng.
 *
 * Hàm **đồng bộ** để `ai.mock.ts` gọi được ngay trong luồng xử lý câu hỏi; chỉ gửi
 * bản tóm tắt ngắn này (không gửi điểm số chi tiết, email hay dữ liệu cá nhân khác).
 */
export function buildCareerAdvisorSummary(): string {
  ensureLearningHydrated();

  const survey = currentSurvey();
  const matches = db.careerMatches.length > 0 ? db.careerMatches : computeMatches();
  const top = matches.slice(0, 3);
  const mastery = masteryMap();
  const weakConcepts = Object.values(mastery)
    .filter((item) => item.level === 'weak')
    .sort((a, b) => a.score - b.score)
    .slice(0, 5)
    .map((item) => mockConcepts.find((concept) => concept.id === item.conceptId)?.name ?? item.conceptId);

  const activePath = db.learningPaths.find((path) => path.status === 'active');
  const lines = [
    `Hồ sơ nghề nghiệp (dữ liệu thật của sinh viên):`,
    `- Khảo sát: ${survey?.status === 'completed' ? `đã làm ngày ${survey.completedAt?.slice(0, 10)}` : 'chưa làm'}.`,
    `- Hướng phù hợp nhất: ${top
      .map((match) => `${match.track.name} ${Math.round(match.fitScore)}% (sở thích ${Math.round(match.interestScore)}%, năng lực ${Math.round(
        match.masteryScore,
      )}%)`)
      .join('; ')}.`,
    `- Khái niệm còn yếu: ${weakConcepts.length > 0 ? weakConcepts.join(', ') : 'không có'}.`,
    `- Lộ trình đang học: ${activePath ? `${activePath.title} (${activePath.progressPercent}% hoàn thành)` : 'chưa có'}.`,
  ];
  return lines.join('\n');
}
