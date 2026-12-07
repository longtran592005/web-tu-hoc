export interface CurriculumTrack {
  id: string;
  code: string;
  title: string;
  description: string;
  roles: string[];
  learningOutcomes: string[];
  difficulty: number;
  prerequisites: string;
  standardWeeks: number;
  moduleCount: number;
  totalEstimatedHours: number;
  isSample?: boolean;
}

export interface CurriculumWeekObjective {
  id: string;
  weekNo: number;
  title: string;
  objectives: string[];
  estimatedHours: number;
  concepts: string[];
  itemsCount: number;
}

export interface CurriculumModuleDetail {
  id: string;
  code: string;
  title: string;
  description: string;
  isShared: boolean;
  isRequired: boolean;
  orderIndex: number;
  totalWeeks: number;
  weeks: CurriculumWeekObjective[];
}

export interface CurriculumTrackDetail extends CurriculumTrack {
  finalProject: {
    title: string;
    description: string;
    rubric: Array<{ criteria: string; weight: number }>;
  };
  modules: CurriculumModuleDetail[];
}

export interface CurriculumEnrollment {
  id: string;
  trackId: string;
  trackCode: string;
  trackTitle: string;
  status: 'active' | 'paused' | 'archived' | 'completed';
  weeklyHours: number;
  startDate: string;
  standardWeeks: number;
  savedWeeks: number;
  skippedModuleIds: string[];
  condensedModuleIds: string[];
  completedItemsCount: number;
  progressPercentage: number;
  currentWeek: number;
  createdAt: string;
}

export interface CurriculumContentSource {
  id: string;
  url: string;
  title: string;
  publisher: string;
  sourceType: string;
  license: string;
  status: string;
}

export interface CurriculumWeekItem {
  id: string;
  orderIndex: number;
  itemType: 'lecture' | 'flashcard_deck' | 'quiz' | 'code' | 'lab' | 'essay' | 'reading' | 'video';
  title: string;
  description: string;
  refType: string;
  refId: string;
  payload: Record<string, any>;
  status: 'not_started' | 'in_progress' | 'completed';
  score?: number | null;
  completedAt?: string | null;
  sources: CurriculumContentSource[];
}

export interface DynamicCurriculumBlockItem {
  id: string;
  itemId: string;
  title: string;
  itemType: string;
  blockType: 'learning' | 'practice';
  ord: number;
  dueDayOfWeek: number;
  unlockAt: string | null;
  isRequired: boolean;
  estimatedMinutes: number;
  customMetadata?: Record<string, any>;
  status: 'completed' | 'not_started';
}

export interface CurriculumWeekDetail {
  enrollmentId: string;
  globalWeekNo: number;
  moduleCode: string;
  moduleTitle: string;
  weekNoInModule: number;
  weekTitle: string;
  objectives: string[];
  concepts: string[];
  items: CurriculumWeekItem[];
  curriculumBlocks?: {
    learning: DynamicCurriculumBlockItem[];
    practice: DynamicCurriculumBlockItem[];
  };
  durations?: {
    learningMinutes: number;
    practiceMinutes: number;
    totalMinutes: number;
    learningRatio: number;
  };
  weekResources?: CurriculumWeekResource[];
  activeUnits?: ActiveWeekSourceInfo[];
  alternativeSources?: ActiveWeekSourceInfo[];
  preferences?: {
    videoSetId?: string | null;
    textbookSetId?: string | null;
  };
  totalWeeksInTrack: number;
}

export interface CurriculumWeekResource {
  id: string;
  locator: string;
  role: 'primary' | 'supplement';
  matchScore: number;
  matchedKeywords: string[];
  resource?: {
    id: string;
    kind: string;
    title: string;
    author?: string;
    url: string;
    license: string;
    language: string;
  };
}

export interface ModuleResourceItem {
  id: string;
  kind: 'textbook' | 'video_playlist' | 'doc' | 'cheatsheet';
  title: string;
  author?: string;
  url: string;
  license: string;
  language: string;
  httpStatus?: number;
}

export interface ModulePrerequisiteItem {
  fromModuleCode: string;
  fromModuleTitle: string;
  kind: 'requires' | 'recommended';
}

export interface ModuleResourcesData {
  moduleCode: string;
  moduleTitle: string;
  description: string;
  totalWeeks: number;
  sets?: ResourceSetItem[];
  resources: ModuleResourceItem[];
  prerequisites: ModulePrerequisiteItem[];
}

export interface ResourceUnitItem {
  id: string;
  ord: number;
  kind: 'video' | 'chapter' | 'page' | 'section';
  title: string;
  locator: string;
  durationSeconds: number;
  verified: boolean;
  embeddable: boolean;
}

export interface ResourceSetItem {
  id: string;
  kind: 'video_series' | 'textbook' | 'docs' | 'system_textbook';
  title: string;
  creator: string;
  publisher?: string | null;
  url?: string | null;
  language: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  license?: string | null;
  editionYear?: string | null;
  isDefault: boolean;
  numUnits: number;
  totalDurationSeconds: number;
  embeddableRatio: number;
  qualityNote?: string | null;
  weeksCovered: number[];
  httpStatus: number;
  units?: ResourceUnitItem[];
}

export interface ActiveWeekSourceInfo {
  setId: string;
  kind: string;
  title: string;
  creator: string;
  publisher?: string | null;
  url?: string | null;
  language: string;
  license?: string | null;
  role: string;
  rationale: string;
  units: ResourceUnitItem[];
  isSelected: boolean;
}

export interface UserModulePreferences {
  enrollmentId: string;
  moduleCode: string;
  videoSetId?: string | null;
  textbookSetId?: string | null;
  videoSet?: {
    id: string;
    title: string;
    creator: string;
    language: string;
  } | null;
  textbookSet?: {
    id: string;
    title: string;
    creator: string;
    kind: string;
    language: string;
  } | null;
  updatedAt?: string | null;
}

export interface EnrollmentGraphNode {
  id: string;
  code: string;
  title: string;
  description: string;
  orderIndex: number;
  isRequired: boolean;
  totalWeeks: number;
  estimatedHours: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'skipped';
  completedItems: number;
  totalItems: number;
  progressPercent: number;
}

export interface EnrollmentGraphEdge {
  id: string;
  source: string;
  target: string;
  fromCode: string;
  toCode: string;
  kind: 'requires' | 'recommended';
}

export interface EnrollmentGraphData {
  enrollmentId: string;
  trackCode: string;
  trackTitle: string;
  nodes: EnrollmentGraphNode[];
  edges: EnrollmentGraphEdge[];
}

export interface CurriculumEnrollmentWeekSummary {
  globalWeekNo: number;
  moduleCode: string;
  moduleTitle: string;
  isShared: boolean;
  weekNo: number;
  weekTitle: string;
  totalItems: number;
  completedItems: number;
  status: 'available' | 'completed' | 'skipped' | 'locked';
  isSkipped: boolean;
  isCondensed: boolean;
}

export interface CurriculumPlacementQuestion {
  id: string;
  moduleCode: string;
  moduleTitle: string;
  difficulty: 'basic' | 'advanced';
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

export interface CurriculumModuleRadar {
  moduleCode: string;
  moduleTitle: string;
  mastery: number;
  status: 'skipped' | 'condensed' | 'full';
  savedWeeks: number;
  standardWeeks: number;
}

export interface CurriculumPlacementEvaluation {
  trackCode: string;
  trackTitle: string;
  weeklyHours: number;
  standardWeeks: number;
  effectiveWeeks: number;
  savedWeeks: number;
  radar: CurriculumModuleRadar[];
  skippedModules: string[];
  condensedModules: string[];
  fullModules: string[];
}

export interface CurriculumOverallProgress {
  hasActiveRoadmap: boolean;
  activeEnrollmentsCount: number;
  totalCompletedItems: number;
  tracks: Array<{
    enrollmentId: string;
    trackCode: string;
    trackTitle: string;
    status: string;
    weeklyHours: number;
    savedWeeks: number;
    completedItems: number;
  }>;
}
