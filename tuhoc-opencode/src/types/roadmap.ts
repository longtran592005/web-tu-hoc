import type { DifficultyLevel, ID, ISODateString } from './common';

/** Mục tiêu đầu ra khi tạo lộ trình */
export type RoadmapGoal =
  | 'pass-course'
  | 'web-internship'
  | 'ai-data'
  | 'devops'
  | 'mobile'
  | 'security'
  | 'improve-gpa';

export type RoadmapItemType = 'document' | 'video' | 'quiz' | 'flashcard' | 'code' | 'essay' | 'project' | 'revision';

export interface RoadmapItem {
  id: ID;
  milestoneId: ID;
  order: number;
  type: RoadmapItemType;
  title: string;
  description: string;
  courseId?: ID;
  courseName?: string;
  resourceId?: ID;
  estimatedMinutes: number;
  completed: boolean;
  completedAt?: ISODateString;
  /** Bắt buộc hay tùy chọn */
  required: boolean;
  difficulty: DifficultyLevel;
  /** Kỹ năng mà mục này mang lại */
  skills: string[];
  /** Khái niệm chuẩn mà mục này luyện (mốc 4) — dùng để kiểm tra thứ tự tiên quyết */
  conceptId?: ID;
  /** Bài code gắn với mục này (mốc 5) — tự đánh dấu hoàn thành khi bài đạt */
  problemId?: ID;
  /** Bài tự luận gắn với mục này (mốc 5) */
  essayId?: ID;
  /** Đường dẫn đích đã tính sẵn (nếu có) */
  href?: string;
  /** Mục này bổ sung cho điểm yếu nào (từ bài kiểm tra đầu vào) */
  addressesWeakness?: string;
  /** Vì sao hệ thống đề xuất (dựa trên luật) */
  reason: string;
}

export interface RoadmapMilestone {
  id: ID;
  pathId: ID;
  index: number;
  title: string;
  description: string;
  weekStart: number;
  weekEnd: number;
  targetMinutes: number;
  completedMinutes: number;
  progressPercent: number;
  status: 'locked' | 'in-progress' | 'completed';
  items: RoadmapItem[];
  /** Mốc kiểm tra kiến thức kết thúc giai đoạn */
  checkpointQuizId?: ID;
  checkpointPassed?: boolean;
}

export interface LearningPath {
  id: ID;
  userId: ID;
  title: string;
  goal: RoadmapGoal;
  goalLabel: string;
  courseIds: ID[];
  weeklyMinutes: number;
  startDate: ISODateString;
  targetEndDate: ISODateString;
  totalMinutes: number;
  totalItems: number;
  completedItems: number;
  progressPercent: number;
  status: 'active' | 'paused' | 'completed' | 'archived';
  createdAt: ISODateString;
  updatedAt: ISODateString;
  /** Sinh bằng luật (miễn phí) hay tinh chỉnh bởi AI (tốn lượt) */
  generatedBy: 'rules' | 'ai-tuned';
  aiTunedAt?: ISODateString;
  /** Lý do điều chỉnh gần nhất */
  tuneNote?: string;
  milestones: RoadmapMilestone[];
  skills: string[];
}

export interface GenerateRoadmapPayload {
  goal: RoadmapGoal;
  courseIds: ID[];
  weeklyMinutes: number;
  startDate: string;
  targetEndDate?: string;
  /** Có dùng kết quả bài kiểm tra đầu vào để cá nhân hóa */
  usePlacementResult: boolean;
  /** Kỳ vọng của người học theo từng môn (từ 1 đến 5) */
  confidenceByCourse?: Record<ID, number>;
}

export interface TuneRoadmapPayload {
  pathId: ID;
  instruction: string;
  /** Người dùng xác nhận tốn 1 lượt AI */
  confirmCost: boolean;
}

export interface ReorderRoadmapPayload {
  pathId: ID;
  milestoneId: ID;
  orderedItemIds: ID[];
}

export interface RoadmapProgressSummary {
  pathId: ID;
  title: string;
  goalLabel: string;
  progressPercent: number;
  completedItems: number;
  totalItems: number;
  currentMilestoneTitle: string;
  currentMilestoneIndex: number;
  totalMilestones: number;
  nextItem: RoadmapItem | null;
  estimatedFinishDate: ISODateString;
  onTrack: boolean;
  behindByItems: number;
  studyMinutesThisWeek: number;
  weeklyMinutes: number;
}

/* ============================ CỐ VẤN NGHỀ NGHIỆP ============================ */

export type CareerTrackId =
  | 'frontend'
  | 'backend'
  | 'fullstack'
  | 'mobile'
  | 'ai-ml'
  | 'data-engineer'
  | 'devops'
  | 'testing'
  | 'security'
  | 'game-dev'
  | 'embedded';

export interface CareerTrack {
  id: CareerTrackId;
  name: string;
  description: string;
  icon: string;
  colorHex: string;
  coreSkills: string[];
  salaryRange: string;
  demandLevel: 'very-high' | 'high' | 'medium';
  typicalRoles: string[];
}

export interface CareerSurveyQuestion {
  id: ID;
  question: string;
  type: 'single' | 'multiple' | 'scale';
  options: Array<{ value: string; label: string; weight: Partial<Record<CareerTrackId, number>> }>;
  helperText?: string;
}

export interface CareerSurveyAnswer {
  questionId: ID;
  values: string[];
  scale?: number;
}

export interface CareerRecommendation {
  trackId: CareerTrackId;
  track: CareerTrack;
  /** Mức phù hợp 0-100 dựa trên sở thích + điểm môn học + thời gian đã học */
  fitScore: number;
  reasons: string[];
  strengths: Array<{ skill: string; score: number; evidence: string }>;
  missingSkills: Array<{ skill: string; gapLevel: 'low' | 'medium' | 'high'; courseIds: ID[]; resourceIds: ID[] }>;
  suggestedCourses: Array<{ courseId: ID; name: string; reason: string }>;
  suggestedProjects: Array<{ title: string; description: string; skills: string[]; weeks: number }>;
  roadmapSuggestion: { goal: RoadmapGoal; weeklyMinutes: number };
}

export interface CareerAdviceResult {
  generatedAt: ISODateString;
  basedOn: {
    surveyCompletedAt?: ISODateString;
    courseScores: Array<{ courseName: string; score: number }>;
    studyMinutes: number;
    codeSolved: number;
    preferredStyle?: string;
  };
  recommendations: CareerRecommendation[];
  topTrackId: CareerTrackId;
  /** Kết quả sinh bằng luật (miễn phí) hay có tinh chỉnh AI */
  generatedBy: 'rules' | 'ai-tuned';
  aiNote?: string;
}

/* ============================ BÀI KHẢO SÁT NGHỀ NGHIỆP ============================ */

export interface CareerSurvey {
  id: ID;
  userId: ID;
  questions: CareerSurveyQuestion[];
  answers: CareerSurveyAnswer[];
  status: 'not-started' | 'in-progress' | 'completed';
  currentQuestionIndex: number;
  startedAt?: ISODateString;
  completedAt?: ISODateString;
  updatedAt: ISODateString;
}

export interface SaveCareerSurveyAnswersPayload {
  surveyId: ID;
  answers: CareerSurveyAnswer[];
  currentQuestionIndex: number;
  complete?: boolean;
}

/** Một hướng nghề nghiệp đã chấm điểm (hiển thị trên biểu đồ mức phù hợp) */
export interface CareerMatch {
  trackId: CareerTrackId;
  track: CareerTrack;
  /** 0-100: kết hợp sở thích (khảo sát) với mức thành thạo khái niệm yêu cầu */
  fitScore: number;
  /** 0-100: thuần từ câu trả lời khảo sát (sở thích, phong cách làm việc) */
  interestScore: number;
  /** 0-100: thuần từ mức thành thạo khái niệm + điểm môn học + thời gian học */
  masteryScore: number;
  reasons: string[];
  missingSkills: Array<{ skill: string; gapLevel: 'low' | 'medium' | 'high'; conceptIds: ID[] }>;
}

/* ============================ BÍ DANH THEO ĐẶC TẢ MỐC 4 ============================ */

/** Bí danh theo đặc tả (`LearningGoal` = `RoadmapGoal`) */
export type LearningGoal = RoadmapGoal;
/** Bí danh theo đặc tả (`RoadmapPlan` = `LearningPath`) */
export type RoadmapPlan = LearningPath;
