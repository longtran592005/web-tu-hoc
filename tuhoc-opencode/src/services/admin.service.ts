import { env } from '@/lib/env';
import type {
  AdminUser,
  AdminCourse,
  AdminJob,
  AiCostAnalytics,
  RagEvaluationRun,
  SusSurveyResponse,
  SusAnalytics,
  AuditLogEntry,
  AuditLogFilters,
  UserRole,
} from '@/types';
import type { AiConfig } from '@/types/ai';
import { http } from './http-client';
import { mockAdminService } from './mock/admin.mock';

export interface DataHealthTableRow {
  table: string;
  rows: number;
  category: string;
  min_rows: number;
  group: string;
  status: string;
}

export interface DataHealthGroupSummary {
  group: string;
  totalRows: number;
  tables: number;
  warnings: number;
}

export interface AdminDataHealth {
  contentVersion: string;
  lastSeededAt: string | null;
  ragMode: string;
  embeddingsCount: number;
  totalTables: number;
  contentTableCount: number;
  warningCount: number;
  warnings: DataHealthTableRow[];
  groups: DataHealthGroupSummary[];
  tables: DataHealthTableRow[];
}

export interface RestoreSnapshot {
  snapshotId: string;
  sha256: string;
  createdAt: string;
  appCommit?: string | null;
  alembicRevision: string;
  postgresVersion?: string | null;
  extensions?: Record<string, string>;
  assetCount?: number;
}

export interface RestoreSnapshotsResponse {
  enabled: boolean;
  snapshots: RestoreSnapshot[];
}

export interface RestoreJob {
  jobId: string;
  status: string;
  phase: string;
  percent: number;
  createdAt: string | null;
  updatedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  backupReference: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
}

export interface StartRestoreResponse {
  jobId: string;
  status: string;
}

export interface AdminService {
  // Users
  listUsers(query?: { search?: string; role?: string; status?: string }): Promise<AdminUser[]>;
  importUsersCsv(fileContent: string): Promise<{
    imported: number;
    failed: number;
    errors: Array<{ row: number; code?: string; reason: string }>;
    users: AdminUser[];
  }>;
  toggleUserStatus(userId: string): Promise<AdminUser>;
  updateUserRole(userId: string, newRole: UserRole): Promise<AdminUser>;
  assignTeacher(userId: string, payload: { courseIds: string[]; classIds: string[] }): Promise<AdminUser>;
  resetUserPassword(userId: string): Promise<{ notice: string }>;

  // Courses
  listCourses(): Promise<AdminCourse[]>;
  deleteCourse(courseId: string): Promise<{ success: boolean; reason?: string }>;
  assignCourseConcepts(courseId: string, conceptNames: string[]): Promise<AdminCourse>;

  // AI Cost & Analytics
  getAiCostAnalytics(): Promise<AiCostAnalytics>;
  revealUserRealName(userId: string): Promise<string>;

  // AI Configuration
  getAiConfig(): Promise<AiConfig>;
  saveAiConfig(config: AiConfig): Promise<AiConfig>;
  restoreDefaultAiConfig(): Promise<AiConfig>;
  estimateConfigImpact(config: AiConfig): Promise<{
    estimatedTokenReductionPercent: number;
    estimatedCostSavedUsd: number;
  }>;

  // RAG Evaluation
  runRagEvaluation(): Promise<RagEvaluationRun>;
  listRagEvaluationRuns(): Promise<RagEvaluationRun[]>;
  exportRagEvaluation(runId: string, format: 'json' | 'csv'): Promise<string>;

  // SUS Survey
  submitSusSurvey(responses: number[]): Promise<SusSurveyResponse>;
  getSusAnalytics(): Promise<SusAnalytics>;

  // Jobs & Logs
  listJobs(status?: string): Promise<AdminJob[]>;
  triggerJob(jobId: string): Promise<AdminJob>;
  retryJob(jobId: string): Promise<AdminJob>;
  cancelJob(jobId: string): Promise<AdminJob>;
  listAuditLogs(filters?: AuditLogFilters): Promise<AuditLogEntry[]>;
  exportAuditLogsCsv(filters?: AuditLogFilters): Promise<string>;
  // System Logs & Status
  getYouTubeStatus(): Promise<{ apiKeyConfigured: boolean; ytDlpAvailable: boolean; lastSuccessAt: string | null }>;
  exportSystemLogsCsv(): Promise<string>;

  // Search — phạm vi do backend suy từ phiên đăng nhập, không nhận teacherId
  searchStudents(query: string): Promise<AdminUser[]>;
  getDataHealth(): Promise<AdminDataHealth>;
  listRestoreSnapshots(): Promise<RestoreSnapshotsResponse>;
  startRestore(snapshotId: string, confirmation: string): Promise<StartRestoreResponse>;
  getRestoreJob(jobId: string): Promise<RestoreJob>;
}

export const httpAdminService: AdminService = {
  listUsers: (query) => http.get<AdminUser[]>('/admin/users', { query }),
  importUsersCsv: (fileContent) => http.post('/admin/users/import-csv', { fileContent }),
  toggleUserStatus: (userId) => http.post<AdminUser>(`/admin/users/${userId}/toggle-status`),
  updateUserRole: (userId, newRole) => http.patch<AdminUser>(`/admin/users/${userId}/role`, { role: newRole }),
  assignTeacher: (userId, payload) => http.post<AdminUser>(`/admin/users/${userId}/assign`, payload),

  resetUserPassword: (userId) => http.post<{ notice: string }>(`/admin/users/${userId}/reset-password`),
  listCourses: () => http.get<AdminCourse[]>('/admin/courses'),
  deleteCourse: (courseId) => http.delete(`/admin/courses/${courseId}`),
  assignCourseConcepts: (courseId, concepts) =>
    http.post<AdminCourse>(`/admin/courses/${courseId}/concepts`, { concepts }),

  getAiCostAnalytics: () => http.get<AiCostAnalytics>('/admin/ai/cost-analytics'),
  revealUserRealName: (userId) =>
    http.post<{ realName: string }>(`/admin/ai/users/${userId}/reveal`).then((r) => r.realName),

  getAiConfig: () => http.get<AiConfig>('/admin/ai/config'),
  saveAiConfig: (config) => http.put<AiConfig>('/admin/ai/config', config),
  restoreDefaultAiConfig: () => http.post<AiConfig>('/admin/ai/config/restore-defaults'),
  estimateConfigImpact: (config) =>
    http.post<{ estimatedTokenReductionPercent: number; estimatedCostSavedUsd: number }>(
      '/admin/ai/config/impact',
      config,
    ),

  runRagEvaluation: () => http.post<RagEvaluationRun>('/admin/evaluation/run'),
  listRagEvaluationRuns: () => http.get<RagEvaluationRun[]>('/admin/evaluation/runs'),
  exportRagEvaluation: (runId, format) =>
    http.get<string>(`/admin/evaluation/runs/${runId}/export`, { query: { format } }),

  submitSusSurvey: (responses) => http.post<SusSurveyResponse>('/sus', { responses }),
  getSusAnalytics: () => http.get<SusAnalytics>('/admin/evaluation/sus'),

  listJobs: (status) => http.get<AdminJob[]>('/admin/jobs', { query: { status } }),
  triggerJob: (jobId) => http.post<AdminJob>(`/admin/jobs/${jobId}/trigger`),
  retryJob: (jobId) => http.post<AdminJob>(`/admin/jobs/${jobId}/retry`),
  cancelJob: (jobId) => http.post<AdminJob>(`/admin/jobs/${jobId}/cancel`),
  listAuditLogs: (filters) => http.get<AuditLogEntry[]>('/admin/audit', { query: { ...filters } }),
  exportAuditLogsCsv: (filters) =>
    http.get<string>('/admin/audit/export.csv', { query: { ...filters } }),
  getYouTubeStatus: () =>
    http.get<{ apiKeyConfigured: boolean; ytDlpAvailable: boolean; lastSuccessAt: string | null }>(
      '/admin/system/youtube-status',
    ),
  exportSystemLogsCsv: () => http.get<string>('/admin/logs/export.csv'),
  searchStudents: (query) => http.get<AdminUser[]>('/admin/search/students', { query: { query } }),
  getDataHealth: () => http.get<AdminDataHealth>('/admin/data-health'),
  listRestoreSnapshots: () => http.get<RestoreSnapshotsResponse>('/admin/data-restore/snapshots'),
  startRestore: (snapshotId, confirmation) =>
    http.post<StartRestoreResponse>('/admin/data-restore/jobs', { snapshotId, confirmation }),
  getRestoreJob: (jobId) => http.get<RestoreJob>(`/admin/data-restore/jobs/${jobId}`),
};

export const adminService: AdminService = env.useMock ? mockAdminService : httpAdminService;

export { mockAdminService };
