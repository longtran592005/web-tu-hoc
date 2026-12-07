import { env } from '@/lib/env';
import { http } from './http-client';
import { mockCareerService } from './mock/career.mock';
import type {
  CareerMatch,
  CareerSurvey,
  CareerSurveyAnswer,
  CareerSurveyQuestion,
  CareerTrack,
  CareerTrackId,
  ID,
  LearningPath,
  SaveCareerSurveyAnswersPayload,
} from '@/types';

/**
 * **Cố vấn nghề nghiệp** (mốc 4, mục 6).
 *
 * Điểm phù hợp của mỗi hướng = kết hợp **sở thích** (từ bài khảo sát 12 câu) với
 * **năng lực thật** (mức thành thạo các khái niệm then chốt của hướng đó). Toàn bộ
 * chấm điểm nằm ở `lib/career.ts` (hàm thuần, có unit test) nên miễn phí và không
 * gọi AI. Giao diện phải nói rõ đây là **gợi ý tham khảo**, không phải kết luận.
 */
export interface CareerMatchBundle {
  matches: CareerMatch[];
  /** 'high' khi hướng dẫn đầu vượt trội, 'low' khi các hướng sát nhau */
  confidence: 'high' | 'medium' | 'low';
  surveyCompletedAt?: string;
}

export interface CareerTrackDetail {
  track: CareerTrack;
  match: CareerMatch | null;
  requiredConcepts: Array<{
    conceptId: ID;
    name: string;
    courseName: string;
    level: string;
    masteryScore: number;
    estimatedMinutes: number;
  }>;
  missingSkills: CareerMatch['missingSkills'];
  studyPlanMinutes: number;
}

export interface CareerService {
  listTracks(): Promise<CareerTrack[]>;
  getSurveyQuestions(): Promise<CareerSurveyQuestion[]>;
  getSurvey(): Promise<CareerSurvey | null>;
  /** Lưu tạm bài khảo sát (giữ qua F5) */
  saveSurvey(payload: SaveCareerSurveyAnswersPayload): Promise<CareerSurvey>;
  /** Nộp bài và chấm điểm bằng luật (miễn phí) */
  submitSurvey(payload: { surveyId?: ID; answers: CareerSurveyAnswer[] }): Promise<{
    survey: CareerSurvey;
    bundle: CareerMatchBundle;
  }>;
  getMatches(): Promise<CareerMatchBundle>;
  getTrackDetail(trackId: CareerTrackId): Promise<CareerTrackDetail>;
  /** Nút "Tạo lộ trình cho hướng này" (luật, miễn phí) */
  createRoadmapForTrack(payload: { trackId: CareerTrackId; weeklyMinutes?: number }): Promise<LearningPath>;
  resetSurvey(): Promise<void>;
  /**
   * Bản tóm tắt gọn để **cố vấn AI (mốc 3, chế độ nghề nghiệp)** đọc dữ liệu thật
   * thay vì dữ liệu giả: chỉ gồm vài hướng dẫn đầu, vài khái niệm yếu và tiến độ lộ trình.
   */
  getAdvisorSummary(): Promise<string>;
}

function normalizeMatch(raw: any, trackMap: Record<string, any> = {}): CareerMatch {
  const trackId = (raw?.trackId ?? raw?.track_id ?? '') as CareerTrackId;
  const trackFromMap = trackMap[trackId];
  const rawTrack = raw?.track ?? {};
  const track: CareerTrack = {
    id: trackId,
    name: rawTrack.name ?? raw?.trackName ?? trackFromMap?.name ?? trackId,
    description: rawTrack.description ?? raw?.description ?? trackFromMap?.description ?? '',
    icon: rawTrack.icon ?? raw?.icon ?? trackFromMap?.icon ?? 'briefcase',
    colorHex: rawTrack.colorHex ?? raw?.colorHex ?? trackFromMap?.colorHex ?? '#2563eb',
    coreSkills: Array.isArray(rawTrack.coreSkills) ? rawTrack.coreSkills : (Array.isArray(raw?.coreSkills) ? raw.coreSkills : (trackFromMap?.coreSkills ?? [])),
    salaryRange: rawTrack.salaryRange ?? raw?.salaryRange ?? trackFromMap?.salaryRange ?? '',
    demandLevel: (rawTrack.demandLevel ?? raw?.demandLevel ?? trackFromMap?.demandLevel ?? 'high') as 'high' | 'medium' | 'very-high',
    typicalRoles: Array.isArray(rawTrack.typicalRoles) ? rawTrack.typicalRoles : (trackFromMap?.typicalRoles ?? []),
  };

  const missingSkills = (raw?.missingSkills ?? []).map((ms: any) => {
    if (typeof ms === 'string') {
      return { skill: ms, gapLevel: 'medium' as const, courseIds: [], resourceIds: [] };
    }
    return {
      skill: ms?.skill ?? '',
      gapLevel: (ms?.gapLevel ?? ms?.gap_level ?? 'medium') as 'low' | 'medium' | 'high',
      courseIds: ms?.courseIds ?? [],
      resourceIds: ms?.resourceIds ?? [],
    };
  });

  return {
    trackId,
    track,
    fitScore: Number(raw?.fitScore ?? raw?.fit_score ?? 0),
    interestScore: Number(raw?.interestScore ?? raw?.interest_score ?? 0),
    masteryScore: Number(raw?.masteryScore ?? raw?.mastery_score ?? 0),
    reasons: Array.isArray(raw?.reasons) ? raw.reasons : [],
    missingSkills,
  };
}

export const httpCareerService: CareerService = {
  listTracks: () => http.get<CareerTrack[]>('/career/tracks'),
  getSurveyQuestions: () => http.get<CareerSurveyQuestion[]>('/career/survey/questions'),
  getSurvey: async () => {
    const survey = await http.get<any>('/career/survey');
    if (!survey) return null;
    return {
      ...survey,
      answers: (survey.answers ?? []).map((raw: any) => ({
        questionId: raw?.questionId ?? raw?.question_id ?? '',
        values: Array.isArray(raw?.values) ? raw.values.map(String) : (raw?.selectedOption ? [String(raw.selectedOption)] : (raw?.value !== undefined ? [String(raw.value)] : [])),
        scale: typeof raw?.scale === 'number' ? raw.scale : undefined,
        selectedOption: raw?.selectedOption ?? (raw?.values?.[0] || ''),
      })),
    };
  },
  saveSurvey: (payload) => http.put<CareerSurvey>('/career/survey', payload),
  submitSurvey: async (payload) => {
    const res = await http.post<{ survey: CareerSurvey; bundle: any }>('/career/survey/submit', payload);
    const bundle = res.bundle;
    return {
      survey: res.survey,
      bundle: {
        matches: (bundle?.matches ?? []).map((m: any) => normalizeMatch(m)),
        confidence: bundle?.confidence ?? 'medium',
        surveyCompletedAt: bundle?.surveyCompletedAt,
      },
    };
  },
  getMatches: async () => {
    const [bundle, tracks] = await Promise.all([
      http.get<any>('/career/matches'),
      http.get<CareerTrack[]>('/career/tracks').catch(() => []),
    ]);
    const trackMap = Object.fromEntries((tracks || []).map((t) => [t.id, t]));
    return {
      matches: (bundle?.matches ?? []).map((m: any) => normalizeMatch(m, trackMap)),
      confidence: bundle?.confidence ?? 'medium',
      surveyCompletedAt: bundle?.surveyCompletedAt,
    };
  },
  getTrackDetail: (trackId) => http.get<CareerTrackDetail>(`/career/tracks/${trackId}`),
  createRoadmapForTrack: (payload) => http.post<LearningPath>(`/career/tracks/${payload.trackId}/roadmap`, payload),
  resetSurvey: () => http.delete<void>('/career/survey'),
  getAdvisorSummary: () => http.get<string>('/career/advisor-summary'),
};

export const careerService: CareerService = env.useMock ? mockCareerService : httpCareerService;

export { mockCareerService };
