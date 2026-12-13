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
  getNextActions: () => http.get<{ actions: NextBestActionDTO[] }>('/personalization/next-actions'),
  respondRecommendation: (recId: string, decision: 'accepted' | 'dismissed' | 'snoozed', note?: string) =>
    http.post<{ id: string; status: string }>(`/personalization/recommendations/${encodeURIComponent(recId)}/respond`, {
      decision,
      note,
    }),
  getRoadmapProposals: (enrollmentId: string) =>
    http.get<{ proposals: RoadmapProposalDTO[] }>(`/personalization/roadmap/${encodeURIComponent(enrollmentId)}/proposals`),
  respondRoadmapProposal: (proposalId: string, decision: 'applied' | 'rejected') =>
    http.post<{ id: string; status: string }>(`/personalization/roadmap/proposals/${encodeURIComponent(proposalId)}/respond`, {
      decision,
    }),
  previewBackwardPlan: (payload: BackwardPlanPayload) =>
    http.post<BackwardPlanResultDTO>('/personalization/plan/backward', payload),
  getZpdQuestions: (limit = 5) =>
    http.get<{ userElo: number; items: ZpdQuestionDTO[] }>('/personalization/zpd-questions', { query: { limit } }),
  getInterleavedReview: (maxItems = 6) =>
    http.get<{ items: InterleavedReviewItemDTO[] }>('/personalization/interleaved-review', {
      query: { max_items: maxItems },
    }),
  getErrorPatterns: () =>
    http.get<{ patterns: ErrorPatternDTO[] }>('/personalization/error-patterns'),
  generateVerifiedVariant: (targetDifficulty: 'easy' | 'medium' | 'hard' = 'medium') =>
    http.post<GeneratedVariantDTO>('/personalization/variants/generate', { targetDifficulty }),
  getAdvisorContext: (codeStep = 1) =>
    http.get<AdvisorContextDTO>('/personalization/advisor-context', { query: { codeStep } }),
  getWeeklyReflection: () => http.get<WeeklyReflectionDTO>('/personalization/weekly-reflection'),
  saveWeeklyReflection: (userNote: string) =>
    http.post<{ weekStart: string; userNote: string }>('/personalization/weekly-reflection', { userNote }),
  getDailyQuests: () => http.get<DailyQuestsDTO>('/personalization/daily-quests'),
  getPeerBenchmark: () => http.get<PeerBenchmarkDTO>('/personalization/peer-benchmark'),
  getEvaluationSummary: () => http.get<EvaluationSummaryDTO>('/personalization/evaluation/summary'),
};

export interface AdvisorContextDTO {
  goal: LearnerGoalDTO | null;
  weakConcepts: Array<{ name: string; masteryPercent: number; confidenceLabel: string }>;
  errorPatterns: Array<{ errorCode: string; label: string; count: number }>;
  nextActions: string[];
  tier0Summary: string;
  codeHint: { step: number; hint: string; matchedErrorCode: string | null };
}

export interface WeeklyReflectionDTO {
  weekStart: string;
  summary: {
    weekStart: string;
    eventsThisWeek: number;
    accuracyPercent: number;
    focusNextWeek: Array<{ conceptId: string; name: string; masteryPercent: number }>;
  };
  userNote: string | null;
}

export interface DailyQuestsDTO {
  quests: Array<{ id: string; title: string; reason: string; xpReward: number; href: string }>;
  smartReminder: { recommendedHour: number; intervalDays: number; suppressed: boolean };
}

export interface PeerBenchmarkDTO {
  available: boolean;
  sampleSize: number;
  minRequired: number;
  percentile: number | null;
  message: string;
}

export interface EvaluationSummaryDTO {
  realObservationsCount: number;
  offlineMetrics: { rocAuc: number | null; brierScore: number | null; logLoss: number | null };
  prePost: { sampleSize: number; avgPre: number | null; avgPost: number | null; avgGain: number | null };
  experimentArms: Record<string, number>;
  syntheticExcluded: boolean;
}

export interface ZpdQuestionDTO {
  itemId: string;
  title: string;
  conceptId: string | null;
  difficulty: string;
  itemElo: number;
  predictedSuccess: number;
  inZpd: boolean;
  fitScore: number;
}

export interface InterleavedReviewItemDTO {
  order: number;
  modality: 'flashcard' | 'quiz' | 'code' | string;
  itemId: string;
  title: string;
  conceptId: string | null;
  priority: number;
  href: string;
}

export interface ErrorPatternDTO {
  id: string;
  domain: string;
  errorCode: string;
  label: string;
  remediationTip: string | null;
  count: number;
  conceptId: string | null;
  lastSeenAt: string | null;
}

export interface GeneratedVariantDTO {
  id: string;
  targetDifficulty: string;
  verifierStatus: string;
  verifierLog: string | null;
  content: {
    prompt: string;
    options: Array<{ key: string; text: string }>;
    correctOption: string;
    explanation: string;
  };
}

export interface NextBestActionDTO {
  id: string;
  kind: string;
  targetType: string;
  targetId: string;
  title: string;
  href: string;
  priorityScore: number;
  reasonText: string;
  reasonFactors: {
    weakness: number;
    importance: number;
    urgency: number;
    zpdFit: number;
  };
}

export interface RoadmapProposalDTO {
  id: string;
  adaptationType: 'dynamic_skip' | 'insert_prerequisite' | 'deadline_shift' | string;
  reasonText: string;
  beforeSnapshot: Record<string, unknown>;
  afterSnapshot: Record<string, unknown>;
  status: string;
}

export interface BackwardPlanPayload {
  totalHoursNeeded: number;
  weeklyHours: number;
  deadlineDate: string;
  optionalHours?: number;
}

export interface BackwardPlanResultDTO {
  feasible: boolean;
  daysLeft: number;
  weeksAvailable: number;
  totalHoursNeeded: number;
  weeklyHours: number;
  capacityHours: number;
  shortfallHours: number;
  requiredWeeklyHours: number;
  warning: string | null;
  options: Array<{ code: string; label: string; recommendedWeeklyHours?: number; suggestedDeadline?: string }>;
  schedule: Array<{ weekIndex: number; startDate: string; endDate: string; plannedHours: number }>;
}
