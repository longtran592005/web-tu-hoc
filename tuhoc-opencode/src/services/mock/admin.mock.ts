/**
 * Mock AdminService — dữ liệu demo trong bộ nhớ cho module Quản trị (Mốc 7c).
 * Mọi thao tác ghi tác động lên db để nhất quán trong phiên demo.
 */
import { db } from './db';
import { mockDelay as delay, seeded } from './mock-utils';
import type { AdminService } from '../admin.service';
import type { AdminUser, AdminCourse, AdminJob, AiCostAnalytics, RagEvaluationRun, SusSurveyResponse, SusAnalytics, AuditLogFilters } from '@/types/admin';
import type { AiConfig } from '@/types/ai';
import type { UserRole } from '@/types';
import { estimateSavings } from '@/lib/ai-savings';
import { buildAiCostAnalytics as computeAiCostAnalytics } from '@/lib/ai-cost-analytics';
import { classFromStudentCode } from '@/lib/school';

/* ------------------------------------------------------------------ */
/* Dữ liệu seed                                                         */
/* ------------------------------------------------------------------ */

const MOCK_USERS: AdminUser[] = [
  { id: 'usr_admin_01', code: 'AD0001', fullName: 'Lê Quốc Bảo', email: 'admin@alh.edu.vn', role: 'admin', status: 'active', createdAt: '2024-09-01T00:00:00Z' },
  { id: 'usr_teacher_01', code: 'GV0219', fullName: 'TS. Nguyễn Thị Hồng Nhung', email: 'giangvien@alh.edu.vn', role: 'teacher', status: 'active', assignedCourses: ['crs_dsa', 'crs_db'], assignedClasses: ['DH12-CNTT', 'DH13-CNTT'], createdAt: '2024-09-01T00:00:00Z' },
  { id: 'usr_student_01', code: '2300273', fullName: 'Trần Văn Long', email: 'sinhvien@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh12', className: 'DH12-CNTT', createdAt: '2024-09-05T08:00:00Z' },
  { id: 'usr_student_02', code: '2300312', fullName: 'Nguyễn Thị Mai', email: 'nguyen.mai@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh12', className: 'DH12-CNTT', createdAt: '2024-09-05T08:15:00Z' },
  { id: 'usr_student_03', code: '2300401', fullName: 'Phạm Quang Minh', email: 'pham.minh@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh12', className: 'DH12-CNTT', createdAt: '2024-09-06T09:00:00Z' },
  { id: 'usr_student_04', code: '2200198', fullName: 'Lê Thị Hương', email: 'le.huong@alh.edu.vn', role: 'student', status: 'locked', classId: 'cls_dh11', className: 'DH11-CNTT', createdAt: '2023-09-05T08:00:00Z' },
  { id: 'usr_student_05', code: '2300578', fullName: 'Đinh Công Sơn', email: 'dinh.son@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh12', className: 'DH12-CNTT', createdAt: '2024-09-05T08:30:00Z' },
  { id: 'usr_teacher_02', code: 'GV0312', fullName: 'ThS. Trần Anh Dũng', email: 'trandung@alh.edu.vn', role: 'teacher', status: 'active', assignedCourses: ['crs_web', 'crs_ai'], assignedClasses: ['DH12-CNTT', 'DH14-CNTT'], createdAt: '2024-09-01T00:00:00Z' },
  { id: 'usr_student_06', code: '2400052', fullName: 'Vũ Minh Tuấn', email: 'vu.tuan@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh13', className: 'DH13-CNTT', createdAt: '2025-09-05T08:00:00Z' },
  { id: 'usr_student_07', code: '2400103', fullName: 'Trịnh Thị Lan', email: 'trinh.lan@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh13', className: 'DH13-CNTT', createdAt: '2025-09-05T08:10:00Z' },
  { id: 'usr_student_08', code: '2500246', fullName: 'Phan Nhật Tân', email: 'nhatan@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh14', className: 'DH14-CNTT', createdAt: '2026-09-05T08:20:00Z' },
  { id: 'usr_student_09', code: '2600310', fullName: 'Lê Gia Bảo', email: 'giabao@alh.edu.vn', role: 'student', status: 'active', classId: 'cls_dh15', className: 'DH15-CNTT', createdAt: '2026-09-05T08:25:00Z' },
];

let adminUsers: AdminUser[] = [...MOCK_USERS];

const MOCK_COURSES: AdminCourse[] = [
  { id: 'crs_dsa', code: 'CSC10004', name: 'Cấu trúc dữ liệu và Giải thuật', shortName: 'DSA', term: 'Học kỳ 1, 2026-2027', credit: 4, department: 'Khoa CNTT', studentCount: 145, documentCount: 28, quizCount: 12, problemCount: 35, essayCount: 4, conceptCount: 6, concepts: ['Danh sách liên kết', 'Cây nhị phân', 'Đồ thị', 'Bảng băm', 'Giải thuật sắp xếp', 'Quy hoạch động'] },
  { id: 'crs_db', code: 'CSC14002', name: 'Cơ sở dữ liệu', shortName: 'DB', term: 'Học kỳ 1, 2026-2027', credit: 3, department: 'Khoa CNTT', studentCount: 132, documentCount: 22, quizCount: 9, problemCount: 18, essayCount: 3, conceptCount: 5, concepts: ['Đại số quan hệ', 'Mô hình ER', 'Chuẩn hoá 3NF/BCNF', 'Khoá chính & Khoá ngoại', 'Transaction ACID'] },
  { id: 'crs_web', code: 'CSC14003', name: 'Lập trình Web', shortName: 'Web', term: 'Học kỳ 2, 2026-2027', credit: 3, department: 'Khoa CNTT', studentCount: 98, documentCount: 18, quizCount: 7, problemCount: 24, essayCount: 2, conceptCount: 4, concepts: ['DOM & Event Loop', 'REST API', 'React Hooks', 'SSR & CSR'] },
  { id: 'crs_ai', code: 'CSC14025', name: 'Trí tuệ nhân tạo', shortName: 'AI', term: 'Học kỳ 2, 2026-2027', credit: 3, department: 'Khoa CNTT', studentCount: 87, documentCount: 15, quizCount: 6, problemCount: 12, essayCount: 5, conceptCount: 4, concepts: ['Tìm kiếm A*', 'Minimax Alpha-Beta', 'Hồi quy tuyến tính', 'Mạng nơ-ron'] },
  { id: 'crs_os', code: 'CSC10006', name: 'Hệ điều hành', shortName: 'OS', term: 'Học kỳ 1, 2026-2027', credit: 4, department: 'Khoa CNTT', studentCount: 120, documentCount: 20, quizCount: 8, problemCount: 10, essayCount: 2, conceptCount: 4, concepts: ['Tiến trình & Luồng', 'Đồng bộ hoá Semaphore', 'Bộ nhớ ảo Paging', 'Deadlock Banker'] },
];

let adminCourses: AdminCourse[] = [...MOCK_COURSES];

const MOCK_DOCUMENT_JOBS: AdminJob[] = [
  {
    id: 'job_doc_01',
    documentId: 'doc_dsa_trees',
    documentTitle: 'Chương 4: Cây nhị phân và Cây AVL.pdf',
    courseName: 'Cấu trúc dữ liệu và Giải thuật (DSA)',
    fileSize: '4.8 MB',
    uploadedBy: 'TS. Nguyễn Thị Hồng Nhung',
    status: 'ready',
    progress: 100,
    processingTimeMs: 4250,
    createdAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 3600_000 * 3 + 4250).toISOString(),
  },
  {
    id: 'job_doc_02',
    documentId: 'doc_db_sql_tuning',
    documentTitle: 'Toán tử Đại số quan hệ & Tối ưu hoá truy vấn SQL.pdf',
    courseName: 'Cơ sở dữ liệu (DB)',
    fileSize: '6.2 MB',
    uploadedBy: 'TS. Nguyễn Thị Hồng Nhung',
    status: 'embedding',
    progress: 75,
    processingTimeMs: 3100,
    createdAt: new Date(Date.now() - 600_000).toISOString(),
    updatedAt: new Date(Date.now() - 60_000).toISOString(),
  },
  {
    id: 'job_doc_03',
    documentId: 'doc_os_sync',
    documentTitle: 'Đồng bộ hoá tiến trình & Bài toán Deadlock.pdf',
    courseName: 'Hệ điều hành (OS)',
    fileSize: '3.1 MB',
    uploadedBy: 'ThS. Trần Anh Dũng',
    status: 'extracting',
    progress: 35,
    processingTimeMs: 1400,
    createdAt: new Date(Date.now() - 120_000).toISOString(),
    updatedAt: new Date(Date.now() - 20_000).toISOString(),
  },
  {
    id: 'job_doc_04',
    documentId: 'doc_ai_heuristic',
    documentTitle: 'Giải thuật A-Star và Tối ưu Heuristic.pdf',
    courseName: 'Trí tuệ nhân tạo (AI)',
    fileSize: '8.4 MB',
    uploadedBy: 'ThS. Trần Anh Dũng',
    status: 'queued',
    progress: 0,
    processingTimeMs: 0,
    createdAt: new Date(Date.now() - 30_000).toISOString(),
    updatedAt: new Date(Date.now() - 30_000).toISOString(),
  },
  {
    id: 'job_doc_05',
    documentId: 'doc_web_nextjs',
    documentTitle: 'Kiến trúc Next.js App Router & Server Components.pdf',
    courseName: 'Lập trình Web',
    fileSize: '12.6 MB',
    uploadedBy: 'TS. Nguyễn Thị Hồng Nhung',
    status: 'failed',
    progress: 45,
    processingTimeMs: 8900,
    error: 'OCR parser timeout: trang 48 bị lỗi định dạng font nhúng',
    createdAt: new Date(Date.now() - 3600_000 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 3600_000 * 5 + 8900).toISOString(),
  },
];

let adminJobs: AdminJob[] = [...MOCK_DOCUMENT_JOBS];

let ragRuns: RagEvaluationRun[] = [
  { id: 'rag_run_001', timestamp: new Date(Date.now() - 7 * 24 * 3600_000).toISOString(), totalQuestions: 40, accuracy: 0.825, citationPrecision: 0.78, correctRefusalRate: 0.875, falseRefusalRate: 0.043, cacheHitRate: 0.46, avgLatencyMs: 1120, baselineAccuracy: 0.71, baselineAvgLatencyMs: 2340, simulated: true },
  { id: 'rag_run_002', timestamp: new Date(Date.now() - 3 * 24 * 3600_000).toISOString(), totalQuestions: 40, accuracy: 0.85, citationPrecision: 0.81, correctRefusalRate: 0.9, falseRefusalRate: 0.038, cacheHitRate: 0.48, avgLatencyMs: 1080, baselineAccuracy: 0.71, baselineAvgLatencyMs: 2340, simulated: true },
];

let susResponses: SusSurveyResponse[] = [];

const DEFAULT_AI_CONFIG: AiConfig = {
  enabled: true,
  defaultQuotaByRole: { student: 30, teacher: 150, admin: 300 },
  cacheSimilarityThreshold: 0.92,
  documentRetrievalThreshold: 0.75,
  faqSimilarityThreshold: 0.88,
  forumSimilarityThreshold: 0.82,
  maxInputCharacters: 2000,
  monthlySpendLimitUsd: 150,
  warnAtPercent: 80,
  models: { small: 'gemini-2.0-flash', strong: 'gemini-2.5-pro', embedding: 'text-embedding-004' },
  routing: { faqFirst: true, cacheFirst: true, forumFallback: true, escalateToTeacher: true, allowGeneralKnowledge: false },
  features: { summary: true, flashcard: true, quizGeneration: true, codeExplain: true, essayFeedback: true, roadmapTuning: true, careerAdvice: true },
  updatedAt: new Date(Date.now() - 14 * 24 * 3600_000).toISOString(),
};

let currentAiConfig: AiConfig = { ...DEFAULT_AI_CONFIG };

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function csvEscape(v: string | number | boolean | undefined): string {
  const s = String(v ?? '');
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

function normalizedAdminUsers(): AdminUser[] {
  const users = new Map<string, AdminUser>();

  for (const user of adminUsers) {
    if (user.role === 'student') {
      const className = classFromStudentCode(user.code) ?? undefined;
      users.set(user.id, { ...user, className, classId: className ? `cls_${className.slice(0, 4).toLowerCase()}` : user.classId });
      continue;
    }
    users.set(user.id, { ...user });
  }

  for (const user of db.users ?? []) {
    if (users.has(user.id)) continue;
    const isStudent = Boolean(user.studentProfile);
    const className = isStudent ? classFromStudentCode(user.code) ?? user.studentProfile?.className : undefined;
    users.set(user.id, {
      id: user.id,
      code: user.code,
      fullName: user.fullName,
      email: user.email ?? `${user.code.toLowerCase()}@student.alh.edu.vn`,
      role: isStudent ? 'student' : ((user as { role?: UserRole }).role ?? 'student'),
      status: 'active',
      className,
      classId: className ? `cls_${className.slice(0, 4).toLowerCase()}` : undefined,
      createdAt: new Date().toISOString(),
    });
  }

  return Array.from(users.values());
}

function buildAiCostAnalytics(): AiCostAnalytics {
  const logs = [...(db.aiUsageLogs ?? []), ...(db.aiUsageArchive ?? [])];
  return computeAiCostAnalytics(logs, {
    budgetLimitUsd: currentAiConfig.monthlySpendLimitUsd,
    users: normalizedAdminUsers(),
  });
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') { current += '"'; i++; }
      else inQuote = !inQuote;
    } else if (ch === ',' && !inQuote) {
      fields.push(current); current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/* ------------------------------------------------------------------ */
/* Mock implementation                                                  */
/* ------------------------------------------------------------------ */

export const mockAdminService: AdminService = {
  /* ---------- Users ---------- */
  listUsers: async (query) => {
    await delay(300);
    let users = [...adminUsers];
    if (query?.search) {
      const q = query.search.toLowerCase();
      users = users.filter((u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q)
      );
    }
    if (query?.role) users = users.filter((u) => u.role === query.role);
    if (query?.status) users = users.filter((u) => u.status === query.status);
    return users;
  },

  importUsersCsv: async (fileContent) => {
    await delay(600);
    const lines = fileContent.trim().split('\n');
    const header = parseCsvRow(lines[0]).map((h) => h.trim().toLowerCase());
    const codeIdx = header.indexOf('mã số');
    const nameIdx = header.indexOf('họ tên');
    const emailIdx = header.indexOf('email');
    const roleIdx = header.indexOf('vai trò');
    const classIdx = header.indexOf('lớp');

    if (codeIdx === -1 || nameIdx === -1 || emailIdx === -1) {
      return {
        imported: 0, failed: lines.length - 1,
        errors: [{ row: 0, reason: 'Thiếu cột bắt buộc: Mã số, Họ tên, Email' }],
        users: [],
      };
    }

    const imported: AdminUser[] = [];
    const errors: Array<{ row: number; code?: string; reason: string }> = [];
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const STUDENT_CODE_RE = /^(23|24|25|26)\d{5}$/;

    for (let i = 1; i < lines.length; i++) {
      const row = parseCsvRow(lines[i]).map((v) => v.trim());
      const code = row[codeIdx];
      const fullName = row[nameIdx];
      const email = row[emailIdx];
      const role = (roleIdx >= 0 ? row[roleIdx] : 'student') as UserRole;
      let className = classIdx >= 0 ? row[classIdx] : undefined;

      if (!code) { errors.push({ row: i + 1, reason: 'Thiếu Mã số' }); continue; }
      if (!fullName) { errors.push({ row: i + 1, code, reason: 'Thiếu Họ tên' }); continue; }
      if (!EMAIL_RE.test(email)) { errors.push({ row: i + 1, code, reason: `Email không hợp lệ: ${email}` }); continue; }
      if (!['student', 'teacher', 'admin'].includes(role)) { errors.push({ row: i + 1, code, reason: `Vai trò không hợp lệ: ${role}` }); continue; }

      if (role === 'student') {
        if (!STUDENT_CODE_RE.test(code)) {
          errors.push({ row: i + 1, code, reason: `Mã SV không đúng định dạng ^(23|24|25|26)\\d{5}: ${code}` });
          continue;
        }
        if (!className) {
          const prefix = code.slice(0, 2);
          const yearMap: Record<string, string> = { '23': 'DH12-CNTT', '24': 'DH13-CNTT', '25': 'DH14-CNTT', '26': 'DH15-CNTT' };
          className = yearMap[prefix] ?? 'DH12-CNTT';
        }
      }

      if (adminUsers.some((u) => u.code === code)) { errors.push({ row: i + 1, code, reason: 'Mã số đã tồn tại' }); continue; }
      if (adminUsers.some((u) => u.email === email)) { errors.push({ row: i + 1, code, reason: 'Email đã tồn tại' }); continue; }

      const newUser: AdminUser = {
        id: `usr_import_${Date.now()}_${i}`,
        code, fullName, email, role, status: 'active', className,
        createdAt: new Date().toISOString(),
      };
      adminUsers.push(newUser);
      imported.push(newUser);
    }

    return { imported: imported.length, failed: errors.length, errors, users: imported };
  },

  toggleUserStatus: async (userId) => {
    await delay(300);
    const user = adminUsers.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    user.status = user.status === 'active' ? 'locked' : 'active';
    return { ...user };
  },

  updateUserRole: async (userId, newRole) => {
    await delay(300);
    const user = adminUsers.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    const oldRole = user.role;
    user.role = newRole;
    db.auditLogs?.push({
      id: `audit_role_${Date.now()}`,
      actorId: db.currentUserId,
      actorName: 'Lê Quốc Bảo',
      actorRole: 'admin',
      action: 'user.change_role',
      targetType: 'User',
      description: `Đổi vai trò người dùng ${user.fullName} (${user.code}) từ ${oldRole} sang ${newRole}`,
      ip: '127.0.0.1',
      userAgent: 'Browser',
      level: 'warn',
      createdAt: new Date().toISOString(),
    });
    return { ...user };
  },

  assignTeacher: async (userId, payload) => {
    await delay(300);
    const user = adminUsers.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    user.assignedCourses = payload.courseIds;
    user.assignedClasses = payload.classIds;
    return { ...user };
  },

  resetUserPassword: async (userId) => {
    await delay(300);
    const user = adminUsers.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    db.auditLogs?.push({
      id: `audit_pwd_${Date.now()}`,
      actorId: db.currentUserId,
      actorName: 'Lê Quốc Bảo',
      actorRole: 'admin',
      action: 'user.reset_password',
      targetType: 'User',
      targetLabel: `${user.fullName} (${user.code})`,
      description: `Gửi liên kết đặt lại mật khẩu cho tài khoản ${user.fullName} (${user.code}) qua kênh an toàn`,
      ip: '127.0.0.1',
      userAgent: 'Browser',
      level: 'warn',
      createdAt: new Date().toISOString(),
    });
    return {
      notice:
        'Đã gửi liên kết đặt lại mật khẩu tới email cá nhân của người dùng. Mật khẩu tạm không hiển thị cho quản trị viên.',
    };
  },

  /* ---------- Courses ---------- */
  listCourses: async () => {
    await delay(300);
    return [...adminCourses];
  },

  assignCourseConcepts: async (courseId, conceptNames) => {
    await delay(300);
    const course = adminCourses.find((c) => c.id === courseId);
    if (!course) throw new Error('Course not found');
    course.concepts = conceptNames;
    course.conceptCount = conceptNames.length;
    db.auditLogs?.push({
      id: `audit_concept_${Date.now()}`,
      actorId: db.currentUserId,
      actorName: 'Lê Quốc Bảo',
      actorRole: 'admin',
      action: 'course.assign_concepts',
      targetType: 'Course',
      description: `Gán ${conceptNames.length} khái niệm cho học phần ${course.name} (${course.shortName})`,
      ip: '127.0.0.1',
      userAgent: 'Browser',
      level: 'info',
      createdAt: new Date().toISOString(),
    });
    return { ...course };
  },

  deleteCourse: async (courseId) => {
    await delay(400);
    const idx = adminCourses.findIndex((c) => c.id === courseId);
    if (idx === -1) return { success: false, reason: 'Không tìm thấy học phần' };
    const course = adminCourses[idx];
    if (course.studentCount > 0) {
      return { success: false, reason: `Không thể xoá học phần đang có ${course.studentCount} sinh viên đang theo học.` };
    }
    if (course.documentCount > 0 || course.quizCount > 0) {
      return { success: false, reason: `Không thể xoá học phần còn chứa tài liệu (${course.documentCount}) hoặc câu hỏi quiz (${course.quizCount}).` };
    }
    adminCourses.splice(idx, 1);
    return { success: true };
  },

  /* ---------- AI Cost ---------- */
  getAiCostAnalytics: async () => {
    await delay(400);
    return buildAiCostAnalytics();
  },

  revealUserRealName: async (userId) => {
    await delay(200);
    const user = adminUsers.find((u) => u.id === userId);
    db.auditLogs?.push({
      id: `audit_reveal_${Date.now()}`,
      actorId: db.currentUserId,
      actorName: 'Lê Quốc Bảo',
      actorRole: 'admin',
      action: 'ai.reveal_real_name',
      targetType: 'User',
      description: `Mở xem danh tính thật của top người dùng AI: ${user?.fullName ?? userId} (${user?.code ?? 'N/A'})`,
      ip: '127.0.0.1',
      userAgent: 'Browser',
      level: 'warn',
      createdAt: new Date().toISOString(),
    });
    return user?.fullName ?? 'Ẩn danh';
  },

  /* ---------- AI Config ---------- */
  getAiConfig: async () => {
    await delay(200);
    if (db.aiConfig) {
      currentAiConfig = { ...currentAiConfig, ...db.aiConfig };
    }
    return { ...currentAiConfig };
  },

  saveAiConfig: async (config) => {
    await delay(500);
    currentAiConfig = { ...config, updatedAt: new Date().toISOString() };
    db.aiConfig = currentAiConfig;
    db.auditLogs?.push({
      id: `audit_ai_cfg_${Date.now()}`,
      actorId: db.currentUserId,
      actorName: 'Lê Quốc Bảo',
      actorRole: 'admin',
      action: 'ai_config.update',
      targetType: 'AiConfig',
      description: 'Cập nhật cấu hình AI (ngưỡng, model, tính năng)',
      ip: '127.0.0.1',
      userAgent: 'Browser',
      level: 'info',
      createdAt: new Date().toISOString(),
    });
    return { ...currentAiConfig };
  },

  restoreDefaultAiConfig: async () => {
    await delay(400);
    currentAiConfig = { ...DEFAULT_AI_CONFIG, updatedAt: new Date().toISOString() };
    db.aiConfig = currentAiConfig;
    return { ...currentAiConfig };
  },

  estimateConfigImpact: async (config) => {
    const quotaReduction =
      (DEFAULT_AI_CONFIG.defaultQuotaByRole.student - config.defaultQuotaByRole.student) /
      DEFAULT_AI_CONFIG.defaultQuotaByRole.student;
    const cacheBoost =
      (config.cacheSimilarityThreshold - DEFAULT_AI_CONFIG.cacheSimilarityThreshold) /
      DEFAULT_AI_CONFIG.cacheSimilarityThreshold;
    const pct = Math.min(Math.max((quotaReduction * 40 + cacheBoost * 60) * 100, 0), 60);
    // Tính từ chi phí thực tế trong nhật ký (không dùng số gõ cứng)
    const logs = [...(db.aiUsageLogs ?? []), ...(db.aiUsageArchive ?? [])];
    const { actualCostUsd } = estimateSavings(logs);
    const baseForEstimate = actualCostUsd > 0 ? actualCostUsd : 1; // tránh chia 0
    return {
      estimatedTokenReductionPercent: Math.round(pct * 10) / 10,
      estimatedCostSavedUsd: parseFloat(((pct / 100) * baseForEstimate).toFixed(2)),
    };
  },

  /* ---------- RAG Evaluation ---------- */
  runRagEvaluation: async () => {
    await delay(1800);
    const prev = ragRuns[ragRuns.length - 1];
    const newRun: RagEvaluationRun = {
      id: `rag_run_${Date.now()}`,
      timestamp: new Date().toISOString(),
      totalQuestions: 40,
      accuracy: Math.min(0.98, (prev?.accuracy ?? 0.8) + (Math.random() * 0.04 - 0.01)),
      citationPrecision: Math.min(0.97, (prev?.citationPrecision ?? 0.78) + (Math.random() * 0.03 - 0.01)),
      correctRefusalRate: Math.min(0.99, (prev?.correctRefusalRate ?? 0.875) + (Math.random() * 0.02 - 0.005)),
      falseRefusalRate: Math.max(0.01, (prev?.falseRefusalRate ?? 0.04) - (Math.random() * 0.005)),
      cacheHitRate: Math.min(0.65, (prev?.cacheHitRate ?? 0.46) + (Math.random() * 0.02 - 0.005)),
      avgLatencyMs: Math.max(800, (prev?.avgLatencyMs ?? 1100) - Math.round(Math.random() * 30)),
      baselineAccuracy: 0.71,
      baselineAvgLatencyMs: 2340,
      simulated: true,
    };
    ragRuns.push(newRun);
    return newRun;
  },

  listRagEvaluationRuns: async () => {
    await delay(200);
    return [...ragRuns].reverse();
  },

  exportRagEvaluation: async (runId, format) => {
    const run = ragRuns.find((r) => r.id === runId);
    if (!run) return '';
    if (format === 'json') return JSON.stringify(run, null, 2);
    const keys = Object.keys(run) as (keyof RagEvaluationRun)[];
    const header = keys.join(',');
    const values = keys.map((k) => csvEscape(run[k] as string)).join(',');
    return `\uFEFF${header}\n${values}`;
  },

  /* ---------- SUS Survey ---------- */
  submitSusSurvey: async (responses) => {
    await delay(400);
    if (responses.length !== 10) throw new Error('SUS survey requires exactly 10 responses');
    // Công thức SUS chuẩn Brooke 1996
    let raw = 0;
    responses.forEach((r, i) => {
      if (i % 2 === 0) raw += r - 1;  // câu lẻ (1,3,5,7,9)
      else raw += 5 - r;               // câu chẵn (2,4,6,8,10)
    });
    const score = raw * 2.5;

    const response: SusSurveyResponse = {
      id: `sus_${Date.now()}`,
      studentId: db.currentUserId,
      studentCode: '2300273',
      responses,
      score,
      submittedAt: new Date().toISOString(),
    };
    susResponses.push(response);
    return response;
  },

  getSusAnalytics: async () => {
    await delay(300);
    // Dữ liệu mô phỏng (seed cố định — gắn nhãn UI)
    const simulatedScores = [72, 85, 90, 67, 78, 88, 92, 75, 80, 65, 84, 77, 91, 70, 83];
    const allScores = [...simulatedScores, ...susResponses.map((r) => r.score)];
    const avg = allScores.reduce((a, b) => a + b, 0) / allScores.length;
    const grade: SusAnalytics['grade'] = avg >= 80.3 ? 'A+' : avg >= 68 ? 'A' : avg >= 51 ? 'B' : avg >= 38 ? 'C' : 'D';

    return {
      responsesCount: allScores.length,
      averageScore: Math.round(avg * 10) / 10,
      grade,
      distribution: {
        excellent: allScores.filter((s) => s >= 80.3).length,
        good: allScores.filter((s) => s >= 68 && s < 80.3).length,
        ok: allScores.filter((s) => s >= 51 && s < 68).length,
        poor: allScores.filter((s) => s < 51).length,
      },
    };
  },

  /* ---------- Jobs & Logs ---------- */
  listJobs: async (status) => {
    await delay(200);
    let jobs = [...adminJobs];
    if (status && status !== 'all') {
      jobs = jobs.filter((j) => j.status === status);
    }
    return jobs;
  },

  triggerJob: async (jobId) => {
    await delay(300);
    const job = adminJobs.find((j) => j.id === jobId);
    if (!job) throw new Error('Job not found');
    job.status = 'extracting';
    job.progress = 25;
    setTimeout(() => {
      job.status = 'embedding';
      job.progress = 65;
      setTimeout(() => {
        job.status = 'ready';
        job.progress = 100;
        job.processingTimeMs = Math.round(Math.random() * 3000 + 2000);
        job.updatedAt = new Date().toISOString();
      }, 1000);
    }, 1000);
    return { ...job };
  },

  retryJob: async (jobId) => {
    await delay(300);
    const job = adminJobs.find((j) => j.id === jobId);
    if (!job) throw new Error('Job not found');
    job.status = 'extracting';
    job.progress = 10;
    job.error = undefined;
    job.updatedAt = new Date().toISOString();
    setTimeout(() => {
      job.status = 'embedding';
      job.progress = 60;
      setTimeout(() => {
        job.status = 'ready';
        job.progress = 100;
        job.processingTimeMs = 3800;
        job.updatedAt = new Date().toISOString();
      }, 1000);
    }, 1000);
    return { ...job };
  },

  cancelJob: async (jobId) => {
    await delay(300);
    const job = adminJobs.find((j) => j.id === jobId);
    if (!job) throw new Error('Job not found');
    job.status = 'failed';
    job.error = 'Đã hủy bởi quản trị viên';
    job.updatedAt = new Date().toISOString();
    return { ...job };
  },

  listAuditLogs: async (filters?: AuditLogFilters) => {
    await delay(300);
    let logs = [...(db.auditLogs ?? [])];
    if (filters?.actorRole) logs = logs.filter((l) => l.actorRole === filters.actorRole);
    if (filters?.level) logs = logs.filter((l) => l.level === filters.level);
    if (filters?.action) logs = logs.filter((l) => l.action.includes(filters.action!));
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      logs = logs.filter((l) => l.description.toLowerCase().includes(q) || l.actorName.toLowerCase().includes(q));
    }
    if (filters?.from) logs = logs.filter((l) => l.createdAt >= filters.from!);
    if (filters?.to) logs = logs.filter((l) => l.createdAt <= filters.to!);
    return logs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, filters?.pageSize ?? 100);
  },

  exportAuditLogsCsv: async (filters?: AuditLogFilters) => {
    const logs = (db.auditLogs ?? []).filter((l) => {
      if (filters?.actorRole && l.actorRole !== filters.actorRole) return false;
      if (filters?.level && l.level !== filters.level) return false;
      if (filters?.action && !l.action.includes(filters.action)) return false;
      return true;
    });
    const header = 'id,actorName,actorRole,action,targetType,description,level,ip,createdAt';
    const rows = logs.map((l) =>
      [l.id, l.actorName, l.actorRole, l.action, l.targetType, l.description, l.level, l.ip, l.createdAt]
        .map(csvEscape).join(',')
    );
    return `\uFEFF${[header, ...rows].join('\n')}`;
  },

  getYouTubeStatus: async () => ({
    apiKeyConfigured: true,
    ytDlpAvailable: true,
    lastSuccessAt: new Date().toISOString(),
  }),

  exportSystemLogsCsv: async () => {
    const header = 'timestamp,level,service,message';
    const lines = [
      `${new Date().toISOString()},info,rag-sync,Corpus sync completed: 142 chunks indexed`,
      `${new Date(Date.now() - 3600_000).toISOString()},info,cache,Purged 38 expired cache entries`,
      `${new Date(Date.now() - 7200_000).toISOString()},warn,quota,User usr_student_04 approaching daily quota (28/30)`,
      `${new Date(Date.now() - 10800_000).toISOString()},error,email,SMTP timeout when sending SUS reminder`,
    ];
    return `\uFEFF${[header, ...lines].join('\n')}`;
  },

  searchStudents: async (query) => {
    await delay(200);
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const currentUser = adminUsers.find((u) => u.id === db.currentUserId);
    if (!currentUser) return [];

    // Chỉ giảng viên và quản trị viên mới dùng được tìm kiếm sinh viên.
    // Phạm vi KHÔNG lấy từ tham số do client gửi lên: luôn suy từ db.currentUserId.
    if (currentUser.role !== 'teacher' && currentUser.role !== 'admin') return [];

    let students = normalizedAdminUsers().filter((u) => u.role === 'student');

    if (currentUser.role === 'teacher') {
      const allowedClasses = currentUser.assignedClasses ?? [];
      students = students.filter((s) => s.className && allowedClasses.includes(s.className));
    }

    return students.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q) ||
        (u.className && u.className.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)),
    );
  },

  getDataHealth: async () => ({
    contentVersion: 'mock-v1',
    lastSeededAt: null,
    ragMode: 'retrieval_only',
    embeddingsCount: 0,
    totalTables: 0,
    contentTableCount: 0,
    warningCount: 0,
    warnings: [],
    groups: [],
    tables: [],
  }),

  listRestoreSnapshots: async () => ({
    enabled: false,
    snapshots: [],
  }),

  startRestore: async () => {
    throw new Error('Snapshot restore is disabled in mock mode.');
  },

  getRestoreJob: async (jobId) => ({
    jobId,
    status: 'failed',
    phase: 'failed',
    percent: 0,
    createdAt: null,
    updatedAt: null,
    startedAt: null,
    completedAt: null,
    backupReference: null,
    result: null,
    error: 'Snapshot restore is disabled in mock mode.',
  }),
};

