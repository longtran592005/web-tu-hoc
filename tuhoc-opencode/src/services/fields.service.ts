import { env } from '@/lib/env';
import { http } from '@/services/http-client';

export interface FieldSummary {
  id: string;
  code: string;
  title: string;
  nameEn: string | null;
  description: string;
  icon: string | null;
  status: 'active' | 'hidden' | string;
  orderIndex: number;
  standardWeeks: number;
  moduleCount: number;
  studentCount: number;
  canEditAll: boolean;
}

export interface FieldModuleItem {
  id: string;
  moduleId: string;
  moduleCode: string;
  title: string;
  totalWeeks: number;
  orderIndex: number;
  role: 'foundation' | 'core' | 'elective' | string;
  isRequired: boolean;
  tier: 'A' | 'B' | string;
  canEdit: boolean;
}

export interface FieldDetail {
  id: string;
  code: string;
  title: string;
  nameEn: string | null;
  description: string;
  icon: string | null;
  status: string;
  orderIndex: number;
  standardWeeks: number;
  studentCount: number;
  canEditAll: boolean;
  modules: FieldModuleItem[];
  prerequisites: Array<{ sourceModuleCode: string; targetModuleCode: string }>;
  versions: Array<{ id: string; version: number; status: string; note: string | null; createdAt: string }>;
  onboardingSettings: {
    maxFieldsPerStudent: number;
    placementSkipThresholdPct: number;
    requireFoundationBeforeCore: boolean;
  };
  catalogModules: Array<{ code: string; title: string; totalWeeks: number }>;
}

export interface FieldStudentRow {
  userId: string;
  studentCode: string;
  fullName: string;
  status: string;
  weeklyHours: number;
  progressPct: number;
  overrides: Array<{ moduleCode: string; action: string; reason: string | null; createdAt: string }>;
}

export interface FieldAnalytics {
  trackCode: string;
  enrollmentCount: number;
  completedCount: number;
  avgWeeklyHours: number;
  moduleBreakdown: Array<{ moduleCode: string; title: string; totalWeeks: number }>;
}

export interface FieldsService {
  listFields(): Promise<FieldSummary[]>;
  getFieldDetail(code: string): Promise<FieldDetail>;
  updateField(code: string, payload: Partial<FieldSummary>): Promise<{ updated: boolean }>;
  addModule(
    code: string,
    payload: { moduleCode: string; role: string; isRequired: boolean; tier: string },
  ): Promise<{ added: boolean }>;
  removeModule(code: string, moduleCode: string): Promise<{ removed: boolean }>;
  reorderModules(code: string, moduleCodes: string[]): Promise<{ reordered: boolean }>;
  updatePrerequisites(
    code: string,
    edges: Array<{ sourceModuleCode: string; targetModuleCode: string }>,
  ): Promise<{ updated: boolean }>;
  updateOnboardingSettings(payload: {
    maxFieldsPerStudent: number;
    placementSkipThresholdPct: number;
    requireFoundationBeforeCore: boolean;
  }): Promise<unknown>;
  listFieldStudents(code: string, q?: string): Promise<FieldStudentRow[]>;
  getFieldAnalytics(code: string): Promise<FieldAnalytics>;
  overrideStudentPath(
    userId: string,
    payload: { trackCode: string; moduleCode: string; action: string; reason?: string },
  ): Promise<{ overrideId: string }>;
  publishField(code: string, note?: string): Promise<{ published: boolean; version: number; affectedStudentsCount: number }>;
  revertField(code: string, version: number): Promise<{ reverted: boolean; revertedTo: number }>;
}

export const httpFieldsService: FieldsService = {
  listFields: () => http.get<FieldSummary[]>('/admin/fields'),
  getFieldDetail: (code) => http.get<FieldDetail>(`/admin/fields/${encodeURIComponent(code)}`),
  updateField: (code, payload) => http.put<{ updated: boolean }>(`/admin/fields/${encodeURIComponent(code)}`, payload),
  addModule: (code, payload) =>
    http.post<{ added: boolean }>(`/admin/fields/${encodeURIComponent(code)}/modules`, payload),
  removeModule: (code, moduleCode) =>
    http.delete<{ removed: boolean }>(`/admin/fields/${encodeURIComponent(code)}/modules/${encodeURIComponent(moduleCode)}`),
  reorderModules: (code, moduleCodes) =>
    http.post<{ reordered: boolean }>(`/admin/fields/${encodeURIComponent(code)}/reorder`, { moduleCodes }),
  updatePrerequisites: (code, edges) =>
    http.put<{ updated: boolean }>(`/admin/fields/${encodeURIComponent(code)}/prerequisites`, { edges }),
  updateOnboardingSettings: (payload) => http.put('/admin/onboarding-settings', payload),
  listFieldStudents: (code, q) =>
    http.get<FieldStudentRow[]>(`/admin/fields/${encodeURIComponent(code)}/students`, q ? { query: { q } } : undefined),
  getFieldAnalytics: (code) => http.get<FieldAnalytics>(`/admin/fields/${encodeURIComponent(code)}/analytics`),
  overrideStudentPath: (userId, payload) =>
    http.post<{ overrideId: string }>(`/admin/students/${encodeURIComponent(userId)}/path-overrides`, payload),
  publishField: (code, note) =>
    http.post<{ published: boolean; version: number; affectedStudentsCount: number }>(
      `/admin/fields/${encodeURIComponent(code)}/publish`,
      { note },
    ),
  revertField: (code, version) =>
    http.post<{ reverted: boolean; revertedTo: number }>(`/admin/fields/${encodeURIComponent(code)}/revert/${version}`),
};

export const mockFieldsService: FieldsService = {
  listFields: async () => [],
  getFieldDetail: async (code) => ({
    id: code,
    code,
    title: code,
    nameEn: null,
    description: '',
    icon: null,
    status: 'active',
    orderIndex: 0,
    standardWeeks: 20,
    studentCount: 0,
    canEditAll: true,
    modules: [],
    prerequisites: [],
    versions: [],
    onboardingSettings: {
      maxFieldsPerStudent: 2,
      placementSkipThresholdPct: 75,
      requireFoundationBeforeCore: false,
    },
    catalogModules: [],
  }),
  updateField: async () => ({ updated: true }),
  addModule: async () => ({ added: true }),
  removeModule: async () => ({ removed: true }),
  reorderModules: async () => ({ reordered: true }),
  updatePrerequisites: async () => ({ updated: true }),
  updateOnboardingSettings: async (p) => p,
  listFieldStudents: async () => [],
  getFieldAnalytics: async (code) => ({
    trackCode: code,
    enrollmentCount: 0,
    completedCount: 0,
    avgWeeklyHours: 0,
    moduleBreakdown: [],
  }),
  overrideStudentPath: async () => ({ overrideId: 'mock' }),
  publishField: async () => ({ published: true, version: 1, affectedStudentsCount: 0 }),
  revertField: async (_c, v) => ({ reverted: true, revertedTo: v }),
};

export const fieldsService: FieldsService = env.useMock ? mockFieldsService : httpFieldsService;
