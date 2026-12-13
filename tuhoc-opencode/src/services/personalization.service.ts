import { http } from '@/services/http-client';

export interface LearnerConceptStateDTO {
  conceptId: string;
  conceptName: string;
  courseId: string | null;
  pKnow: number;
  masteryPercent: number;
  eloRating: number;
  eloRd: number;
  confidence: number;
  confidenceLabel: 'low' | 'medium' | 'high';
  observationCount: number;
  sourceTypes: string[];
  stabilityDays: number;
  lastPracticedAt: string | null;
  modelVersion: string;
}

export interface LearnerBehaviorDTO {
  preferredHoursHist: number[];
  avgSessionMinutes: number;
  completionRate: number;
  avgResponseSeconds: number;
  abandonRate: number;
  modalityCompletion: Record<string, number>;
  activeDays30d: number;
  updatedAt: string | null;
}

export interface LearnerGoalDTO {
  id: string;
  goalType: 'pass_course' | 'internship' | 'job_role' | 'certificate' | 'custom';
  targetRole: string | null;
  targetTrackCode: string | null;
  targetCourseId: string | null;
  weeklyHours: number;
  deadlineDate: string | null;
  selfLevel: 'beginner' | 'intermediate' | 'advanced';
  preferredLanguage: 'vi' | 'en' | 'any';
  isActive: boolean;
  updatedAt: string | null;
}

export interface PersonalizationProfileDTO {
  modelVersion: string;
  totalTrackedConcepts: number;
  totalCatalogConcepts: number;
  confidentConceptsCount: number;
  averageMasteryPercent: number;
  concepts: LearnerConceptStateDTO[];
  behavior: LearnerBehaviorDTO;
  activeGoal: LearnerGoalDTO | null;
}

export interface ConceptHistoryEntryDTO {
  id: string;
  eventType: string;
  sourceId: string;
  observedCorrect: number;
  predictedPKnow: number;
  pKnowAfter: number;
  eloBefore: number;
  eloAfter: number;
  deltaReason: string | null;
  createdAt: string | null;
}

export interface UpsertGoalPayload {
  goalType: LearnerGoalDTO['goalType'];
  targetRole?: string | null;
  targetTrackCode?: string | null;
  targetCourseId?: string | null;
  weeklyHours: number;
  deadlineDate?: string | null;
  selfLevel: LearnerGoalDTO['selfLevel'];
  preferredLanguage: LearnerGoalDTO['preferredLanguage'];
}

export const personalizationService = {
  getProfile: () => http.get<PersonalizationProfileDTO>('/personalization/profile'),
  getConceptHistory: (conceptId: string) =>
    http.get<ConceptHistoryEntryDTO[]>(
      `/personalization/profile/concepts/${encodeURIComponent(conceptId)}/history`,
    ),
  getGoals: () => http.get<{ activeGoal: LearnerGoalDTO | null }>('/personalization/goals'),
  upsertGoal: (payload: UpsertGoalPayload) =>
    http.put<{ activeGoal: LearnerGoalDTO }>('/personalization/goals', payload),
  recompute: () =>
    http.post<{
      recomputed: boolean;
      quizObservationsIngested: number;
      behavior: LearnerBehaviorDTO;
    }>('/personalization/recompute'),
  exportData: () => http.get<Record<string, unknown>>('/personalization/data/export'),
  resetData: () => http.delete<{ reset: boolean }>('/personalization/data/reset', { body: { confirm: true } }),
};
