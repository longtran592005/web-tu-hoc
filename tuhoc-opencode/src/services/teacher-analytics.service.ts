import { env } from '@/lib/env';
import { http } from './http-client';
import { mockTeacherAnalyticsService } from './mock/teacher-analytics.mock';
import type {
  ClassAnalyticsSummary,
  ClassActivityPoint,
  StudentEvaluationResult,
  StudentRiskItem,
} from '@/types';

export interface TeacherColleague {
  id: string;
  fullName: string;
  email?: string;
  code?: string;
}

/**
 * Hợp đồng REST của module **phân tích lớp học + cảnh báo sớm + đánh giá tác động
 * học tập** (mốc 7a). Chỉ giảng viên (theo lớp của mình) và admin được gọi.
 */
export interface TeacherAnalyticsService {
  /** Lấy danh sách lớp được phân công */
  getAssignedClasses(): Promise<string[]>;
  /** Danh sách đồng nghiệp giảng viên (dùng gán vé hỗ trợ, không bị 403) */
  getColleagues(): Promise<TeacherColleague[]>;
  /** Cảnh báo sớm: mức rủi ro + danh sách lý do cho từng sinh viên */
  listStudentRisks(query?: { className?: string }): Promise<StudentRiskItem[]>;
  /** Xem chi tiết cảnh báo sớm của sinh viên (ghi AuditLog) */
  getStudentRiskDetail(userId: string): Promise<{
    student: any;
    riskItem: StudentRiskItem;
    evaluation: StudentEvaluationResult;
  }>;
  /** Xuất danh sách cảnh báo sớm CSV có BOM UTF-8 */
  exportAtRiskCsv(query?: { className?: string }): Promise<string>;
  /** Tổng hợp phân tích lớp học (dashboard giảng viên 7b dùng) */
  getClassAnalytics(query?: { className?: string }): Promise<ClassAnalyticsSummary>;
  /** Đánh giá tác động học tập (trước/sau 7 ngày) cho từng sinh viên */
  getEvaluationReport(query?: { className?: string }): Promise<StudentEvaluationResult[]>;
  /** Chuỗi hoạt động lớp trong 14 ngày (biểu đồ 7b) */
  getClassActivity(query?: { className?: string }): Promise<ClassActivityPoint[]>;
}

export const httpTeacherAnalyticsService: TeacherAnalyticsService = {
  getAssignedClasses: () => http.get<string[]>('/analytics/assigned-classes'),
  getColleagues: () => http.get<TeacherColleague[]>('/teachers/colleagues'),
  listStudentRisks: (query) => http.get<StudentRiskItem[]>('/analytics/student-risks', { query }),
  getStudentRiskDetail: (userId) => http.get(`/analytics/student-risks/${userId}`),
  exportAtRiskCsv: (query) => http.get<string>('/analytics/student-risks/export-csv', { query }),
  getClassAnalytics: (query) => http.get<ClassAnalyticsSummary>('/analytics/class', { query }),
  getEvaluationReport: (query) => http.get<StudentEvaluationResult[]>('/analytics/evaluation', { query }),
  getClassActivity: (query) => http.get<ClassActivityPoint[]>('/analytics/class/activity', { query }),
};

export const teacherAnalyticsService: TeacherAnalyticsService = env.useMock
  ? mockTeacherAnalyticsService
  : httpTeacherAnalyticsService;

export { mockTeacherAnalyticsService };
