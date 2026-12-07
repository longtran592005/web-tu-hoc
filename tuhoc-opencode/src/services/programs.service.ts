import { env } from '@/lib/env';
import { http } from '@/services/http-client';

export interface ProgramSummary {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string | null;
  institution: string;
  major: string;
  version: number;
  appliesToCohorts: string | null;
  status: string;
  sourceNote: string | null;
  inScopeCount: number;
}

export interface ProgramElectiveGroup {
  id: string;
  code: string;
  name: string;
  pickCount: number;
  creditsMin: number;
  creditsMax: number;
  note: string | null;
}

export interface ProgramCourseModule {
  moduleCode: string;
  coverage: 'full' | 'partial' | 'none' | string;
  note: string | null;
}

export interface ProgramCourse {
  id: string;
  courseCode: string;
  nameVi: string;
  nameEn: string | null;
  creditsTotal: number;
  creditsTheory: number;
  creditsPractice: number;
  creditsSelf: number;
  block: string;
  requirement: 'required' | 'elective' | 'alternative' | 'graduation' | string;
  electiveGroupId: string | null;
  electiveGroupCode: string | null;
  semesterSuggested: number | null;
  isInScope: boolean;
  isOptionalScope: boolean;
  ord: number;
  sourceNote: string | null;
  prerequisites: string[];
  modules: ProgramCourseModule[];
  contentStatus: 'ready' | 'pending' | string;
  contentBadge: string | null;
}

export interface ProgramDetail {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string | null;
  institution: string;
  major: string;
  version: number;
  appliesToCohorts: string | null;
  status: string;
  sourceNote: string | null;
  electiveGroups: ProgramElectiveGroup[];
  courses: ProgramCourse[];
}

export interface ProgramGraphNode {
  id: string;
  courseId: string;
  label: string;
  credits: number;
  semester: number;
  block: string;
  requirement: string;
  isSharedWithTrack: boolean;
  moduleCodes: string[];
}

export interface ProgramGraphEdge {
  source: string;
  target: string;
  kind: string;
}

export interface ProgramGraphData {
  programCode: string;
  nodes: ProgramGraphNode[];
  edges: ProgramGraphEdge[];
}

export interface ProgramEnrollment {
  id: string;
  programId: string;
  programCode: string;
  programName: string;
  cohort: string | null;
  learningMode: 'ctdt' | 'track' | 'both' | string;
  startSemester: number;
  currentSemester: number;
  status: string;
}

export interface MyProgramResponse {
  enrolled: boolean;
  suggestedSemester: number;
  enrollment: ProgramEnrollment | null;
}

export interface EnrollProgramPayload {
  programCode?: string;
  cohort?: string | null;
  learningMode: 'ctdt' | 'track' | 'both';
  startSemester?: number;
  currentSemester?: number;
}

export interface MyElectiveGroupSummary {
  groupId: string;
  code: string;
  name: string;
  pickCount: number;
  creditsMin: number;
  creditsMax: number;
  note: string | null;
  selectedCourseIds: string[];
}

export interface UpdateElectivesPayload {
  programCode?: string;
  groupId: string;
  courseIds: string[];
}

export interface UpdateElectivesResponse {
  programCode: string;
  groupId: string;
  selectedCourseIds: string[];
  totalCredits: number;
}

export interface ProgramSemesterProgress {
  semester: number;
  totalCredits: number;
  completedCredits: number;
  courseCount: number;
}

export interface ProgramCourseProgress {
  courseCode: string;
  nameVi: string;
  creditsTotal: number;
  semesterSuggested: number;
  progressPct: number;
  completed: boolean;
  unmetPrerequisites: string[];
  prerequisiteWarning: string | null;
}

export interface ProgramProgressResponse {
  programCode: string;
  totalCredits: number;
  completedCredits: number;
  progressPct: number;
  bySemester: ProgramSemesterProgress[];
  courses: ProgramCourseProgress[];
  electiveGroupCount: number;
}

export interface AdminProgramCourse extends ProgramCourse {
  excludeReason: string | null;
  canEdit: boolean;
}

export interface ProgramVersionSummary {
  id: string;
  version: number;
  note: string | null;
  createdAt: string | null;
}

export interface AdminProgramDetail extends Omit<ProgramDetail, 'courses'> {
  courses: AdminProgramCourse[];
  versions: ProgramVersionSummary[];
}

export interface AdminCourseUpdatePayload {
  nameVi?: string;
  nameEn?: string | null;
  semesterSuggested?: number;
  creditsTotal?: number;
  creditsTheory?: number;
  creditsPractice?: number;
  creditsSelf?: number;
  requirement?: 'required' | 'elective' | 'alternative' | 'graduation' | string;
  electiveGroupId?: string | null;
  isInScope?: boolean;
  isOptionalScope?: boolean;
  excludeReason?: string | null;
  prerequisiteCodes?: string[];
  modules?: Array<{ moduleCode: string; coverage: string; note?: string | null }>;
}

export interface AdminElectiveGroupUpdatePayload {
  name?: string;
  pickCount?: number;
  creditsMin?: number;
  creditsMax?: number;
  note?: string | null;
}

export interface ProgramImportPreview {
  programCode: string;
  totalParsed: number;
  added: Array<{ courseCode: string; nameVi: string; creditsTotal: number }>;
  updated: Array<{ courseCode: string; nameVi: string; creditsTotal: number }>;
  unchangedCount: number;
}

export interface ProgramsService {
  listPrograms(): Promise<ProgramSummary[]>;
  getProgramDetail(code: string, q?: string): Promise<ProgramDetail>;
  getProgramGraph(code: string): Promise<ProgramGraphData>;
  getMyProgram(): Promise<MyProgramResponse>;
  enrollMyProgram(payload: EnrollProgramPayload): Promise<ProgramEnrollment>;
  getMyElectives(programCode?: string): Promise<MyElectiveGroupSummary[]>;
  updateMyElectives(payload: UpdateElectivesPayload): Promise<UpdateElectivesResponse>;
  getMyProgramProgress(programCode?: string): Promise<ProgramProgressResponse>;
  adminGetProgram(code: string): Promise<AdminProgramDetail>;
  adminUpdateCourse(code: string, courseId: string, payload: AdminCourseUpdatePayload): Promise<{ updated: boolean }>;
  adminUpdateElectiveGroup(code: string, groupId: string, payload: AdminElectiveGroupUpdatePayload): Promise<{ updated: boolean }>;
  adminPublishProgram(code: string, note?: string): Promise<{ published: boolean; version: number; warnings: string[] }>;
  adminRevertProgram(code: string, version: number): Promise<{ reverted: boolean; revertedTo: number; version: number }>;
  adminImportPreview(code: string, file: File): Promise<ProgramImportPreview>;
  adminImportApply(code: string, file: File): Promise<{ applied: boolean; addedCount: number; updatedCount: number }>;
  teacherGetProgram(code: string): Promise<AdminProgramDetail>;
  teacherUpdateCourse(code: string, courseId: string, payload: AdminCourseUpdatePayload): Promise<{ updated: boolean }>;
}

export const httpProgramsService: ProgramsService = {
  listPrograms: () => http.get<ProgramSummary[]>('/programs'),
  getProgramDetail: (code, q) =>
    http.get<ProgramDetail>(`/programs/${encodeURIComponent(code)}`, q ? { query: { q } } : undefined),
  getProgramGraph: (code) => http.get<ProgramGraphData>(`/programs/${encodeURIComponent(code)}/graph`),
  getMyProgram: () => http.get<MyProgramResponse>('/me/program'),
  enrollMyProgram: (payload) => http.post<ProgramEnrollment>('/me/program', payload),
  getMyElectives: (programCode = 'dhtb-cntt') =>
    http.get<MyElectiveGroupSummary[]>('/me/program/electives', { query: { programCode } }),
  updateMyElectives: (payload) => http.put<UpdateElectivesResponse>('/me/program/electives', payload),
  getMyProgramProgress: (programCode = 'dhtb-cntt') =>
    http.get<ProgramProgressResponse>('/me/program/progress', { query: { programCode } }),
  adminGetProgram: (code) => http.get<AdminProgramDetail>(`/admin/programs/${encodeURIComponent(code)}`),
  adminUpdateCourse: (code, courseId, payload) =>
    http.put<{ updated: boolean }>(`/admin/programs/${encodeURIComponent(code)}/courses/${encodeURIComponent(courseId)}`, payload),
  adminUpdateElectiveGroup: (code, groupId, payload) =>
    http.put<{ updated: boolean }>(`/admin/programs/${encodeURIComponent(code)}/elective-groups/${encodeURIComponent(groupId)}`, payload),
  adminPublishProgram: (code, note) =>
    http.post<{ published: boolean; version: number; warnings: string[] }>(`/admin/programs/${encodeURIComponent(code)}/publish`, { note }),
  adminRevertProgram: (code, version) =>
    http.post<{ reverted: boolean; revertedTo: number; version: number }>(`/admin/programs/${encodeURIComponent(code)}/revert/${version}`),
  adminImportPreview: (code, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return http.post<ProgramImportPreview>(`/admin/programs/${encodeURIComponent(code)}/import/preview`, fd);
  },
  adminImportApply: (code, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return http.post<{ applied: boolean; addedCount: number; updatedCount: number }>(`/admin/programs/${encodeURIComponent(code)}/import/apply`, fd);
  },
  teacherGetProgram: (code) => http.get<AdminProgramDetail>(`/teacher/programs/${encodeURIComponent(code)}`),
  teacherUpdateCourse: (code, courseId, payload) =>
    http.put<{ updated: boolean }>(`/teacher/programs/${encodeURIComponent(code)}/courses/${encodeURIComponent(courseId)}`, payload),
};

let mockEnrollment: ProgramEnrollment | null = null;
const mockElectiveSelections: Record<string, string[]> = {};

export const mockProgramsService: ProgramsService = {
  listPrograms: async () => [
    {
      id: 'prog_dhtb_cntt',
      code: 'dhtb-cntt',
      nameVi: 'Công nghệ thông tin',
      nameEn: 'Information Technology',
      institution: 'Trường Đại học Thái Bình',
      major: 'Công nghệ thông tin',
      version: 1,
      appliesToCohorts: 'K23–K26',
      status: 'published',
      sourceNote: null,
      inScopeCount: 31,
    },
  ],
  getProgramDetail: async (code) => ({
    id: 'prog_dhtb_cntt',
    code,
    nameVi: 'Công nghệ thông tin',
    nameEn: 'Information Technology',
    institution: 'Trường Đại học Thái Bình',
    major: 'Công nghệ thông tin',
    version: 1,
    appliesToCohorts: 'K23–K26',
    status: 'published',
    sourceNote: null,
    electiveGroups: [],
    courses: [],
  }),
  getProgramGraph: async (code) => ({ programCode: code, nodes: [], edges: [] }),
  getMyProgram: async () => ({
    enrolled: mockEnrollment !== null,
    suggestedSemester: 1,
    enrollment: mockEnrollment,
  }),
  enrollMyProgram: async (payload) => {
    mockEnrollment = {
      id: 'enr_mock_1',
      programId: 'prog_dhtb_cntt',
      programCode: payload.programCode || 'dhtb-cntt',
      programName: 'Công nghệ thông tin',
      cohort: payload.cohort ?? null,
      learningMode: payload.learningMode,
      startSemester: payload.startSemester ?? 1,
      currentSemester: payload.currentSemester ?? 1,
      status: 'active',
    };
    return mockEnrollment;
  },
  getMyElectives: async () => [],
  updateMyElectives: async (payload) => {
    mockElectiveSelections[payload.groupId] = payload.courseIds;
    return {
      programCode: payload.programCode || 'dhtb-cntt',
      groupId: payload.groupId,
      selectedCourseIds: payload.courseIds,
      totalCredits: 0,
    };
  },
  getMyProgramProgress: async (programCode = 'dhtb-cntt') => ({
    programCode,
    totalCredits: 62,
    completedCredits: 0,
    progressPct: 0,
    bySemester: [],
    courses: [],
    electiveGroupCount: 2,
  }),
  adminGetProgram: async (code) => ({
    id: 'prog_dhtb_cntt',
    code,
    nameVi: 'Công nghệ thông tin',
    nameEn: 'Information Technology',
    institution: 'Trường Đại học Thái Bình',
    major: 'Công nghệ thông tin',
    version: 1,
    appliesToCohorts: 'K23–K26',
    status: 'published',
    sourceNote: null,
    electiveGroups: [],
    courses: [],
    versions: [],
  }),
  adminUpdateCourse: async () => ({ updated: true }),
  adminUpdateElectiveGroup: async () => ({ updated: true }),
  adminPublishProgram: async () => ({ published: true, version: 2, warnings: [] }),
  adminRevertProgram: async (_code, version) => ({ reverted: true, revertedTo: version, version: 3 }),
  adminImportPreview: async (code) => ({ programCode: code, totalParsed: 0, added: [], updated: [], unchangedCount: 0 }),
  adminImportApply: async () => ({ applied: true, addedCount: 0, updatedCount: 0 }),
  teacherGetProgram: async (code) => mockProgramsService.adminGetProgram(code),
  teacherUpdateCourse: async () => ({ updated: true }),
};

export const programsService: ProgramsService = env.useMock ? mockProgramsService : httpProgramsService;
