import { AppError } from '@/lib/errors';
import { can, type Permission } from '@/lib/permissions';
import { assessStudentRisk } from '@/lib/early-warning';
import { evaluateLearningImpact } from '@/lib/learning-evaluation';
import { estimateSavings } from '@/lib/ai-savings';
import { analyzeClassDashboard, type ClassAnalyticsInputStudent } from '@/lib/class-analytics';
import { appendAuditLog } from '@/lib/audit-log';
import { CLASS_CODES } from '@/lib/school';
import { dayOffset, mockDelay, MOCK_LATENCY, toDateKey } from './mock-utils';
import { db } from './db';
import { SIMULATED_AI_ARCHIVE_META, simulatedStudentProfile, type SimulatedStudentProfile } from './data/ai-logs-sim';
import type {
  AiUsageLog,
  AuthUser,
  ClassAnalyticsStudentRow,
  ClassAnalyticsSummary,
  StudentEvaluationResult,
  StudentRiskItem,
  UserRole,
} from '@/types';

/**
 * **PHÂN TÍCH LỚP HỌC + CẢNH BÁO SỚM + ĐÁNH GIÁ TÁC ĐỘNG** (mốc 7a).
 *
 * Nguồn dữ liệu metric của từng sinh viên:
 * - TÀI KHOẢN ĐANG CHẠY (`db.currentUserId`): số liệu THẬT — tổng hợp từ nhật ký
 *   sự kiện học tập (`db.learningEvents`), lượt trắc nghiệm (mốc 4) và XP (mốc 6).
 * - CÁC TÀI KHOẢN KHÁC: hồ sơ MÔ PHỎNG — seed cố định (xem `data/ai-logs-sim.ts`),
 *   từng kết quả đánh dấu `dataSource: 'simulated'` để UI hiển thị nhãn
 *   "Mô phỏng — seed cố định" (SIMULATED_AI_ARCHIVE_META.marker).
 */

function currentUser(): AuthUser {
  return db.users.find((user) => user.id === db.currentUserId) ?? db.users[0]!;
}

function currentRole(): UserRole {
  return currentUser().role;
}

/** Cập quyền bằng ma trận vai trò (chỉ giảng viên/admin được xem phân tích) */
function assertCanAny(permissions: Permission[]): void {
  if (!permissions.some((permission) => can(currentRole(), permission))) {
    throw AppError.forbidden('Tài khoản này không được xem phân tích lớp học (chỉ giảng viên/admin).');
  }
}

function daysAgoOf(iso: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(iso);
  date.setHours(0, 0, 0, 0);
  return Math.round((today.getTime() - date.getTime()) / 86_400_000);
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}

/** Số liệu THẬT của tài khoản đang chạy (từ nhật ký mốc 4–6) */
function realMetricsFor(userId: string): SimulatedStudentProfile {
  const events = db.learningEvents.filter((event) => event.userId === userId);
  const last14 = events.filter((event) => daysAgoOf(event.occurredAt) <= 14);
  const last7 = events.filter((event) => daysAgoOf(event.occurredAt) <= 7);
  const prev7 = events.filter((event) => daysAgoOf(event.occurredAt) > 7 && daysAgoOf(event.occurredAt) <= 14);

  const activeDays14 = new Set(last14.map((event) => toDateKey(new Date(event.occurredAt)))).size;
  const minutesOf = (list: typeof events) =>
    list.reduce((sum, event) => sum + (event.minutes ?? 0), 0);
  const minutes7d = minutesOf(last7);
  const minutes7dBefore = minutesOf(prev7);

  /* `db.quizAttempts` là snapshot PER-USER nên đã là bài làm của tài khoản hiện tại */
  const attempts = db.quizAttempts
    .filter((attempt) => attempt.status === 'submitted')
    .sort((a, b) => new Date(b.submittedAt ?? b.startedAt).getTime() - new Date(a.submittedAt ?? a.startedAt).getTime());
  const attemptScorePercent = (attempt: (typeof attempts)[number]) =>
    attempt.maxScore > 0 ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;
  const quizAvg5 = attempts.length > 0 ? avg(attempts.slice(0, 5).map(attemptScorePercent)) : null;
  const quizAvg5Before = attempts.length > 5 ? avg(attempts.slice(5, 10).map(attemptScorePercent)) : null;

  const gamification = db.gamificationByUser[userId] ?? db.gamification;
  const xpInWindow = (days: number, skipDays = 0) => {
    if (!gamification) return 0;
    let sum = 0;
    for (let day = skipDays; day < skipDays + days; day += 1) {
      const key = toDateKey(dayOffset(-day));
      sum += gamification.xpByDay[key] ?? 0;
    }
    return sum;
  };

  const lastActiveAt = events
    .map((event) => event.occurredAt)
    .sort()
    .at(-1);
  const daysSinceLastActive = lastActiveAt ? daysAgoOf(lastActiveAt) : undefined;

  return {
    userId,
    activeDays14,
    totalEvents: events.length,
    daysSinceLastActive,
    minutes7d,
    minutes7dBefore,
    quizAvg5,
    quizAvg5Before,
    quizAttempts14: attempts.filter((attempt) => daysAgoOf(attempt.submittedAt ?? attempt.startedAt) <= 14).length,
    codeSubmissions14: db.codeSubmissions.filter(
      (item) => item.userId === userId && daysAgoOf(item.submittedAt) <= 14,
    ).length,
    /* Deadline trễ cần kho lịch riêng của môn — mốc 7b sẽ tích hợp; 7a để 0 cho số liệu thật */
    overdueCount: 0,
    xp7d: xpInWindow(7),
    xp7dBefore: xpInWindow(7, 7),
  };
}

/** Chọn nguồn dữ liệu của một sinh viên: thật nếu là tài khoản đang chạy, còn lại mô phỏng */
function metricsFor(userId: string): { metrics: SimulatedStudentProfile; dataSource: 'real' | 'simulated' } {
  if (userId === db.currentUserId) {
    return { metrics: realMetricsFor(userId), dataSource: 'real' };
  }
  return { metrics: simulatedStudentProfile(userId), dataSource: 'simulated' };
}

function authorizedClassesForCurrentTeacher(): string[] | 'all' {
  const role = currentRole();
  if (role === 'admin') return 'all';
  if (role === 'teacher') {
    const profile = currentUser().teacherProfile;
    return profile?.assignedClassNames ?? ['DH12-CNTT', 'DH13-CNTT'];
  }
  return [];
}

function studentUsers(className?: string): AuthUser[] {
  const allowed = authorizedClassesForCurrentTeacher();
  if (allowed !== 'all') {
    if (className && !allowed.includes(className)) {
      throw AppError.forbidden(`Giảng viên không có quyền truy cập dữ liệu lớp ${className}.`);
    }
  }

  return db.users.filter((user) => {
    if (user.role !== 'student') return false;
    const userClass = user.studentProfile?.className ?? '';
    if (allowed !== 'all' && !allowed.includes(userClass)) return false;
    if (className && userClass !== className) return false;
    return true;
  });
}

function riskItemFor(user: AuthUser, dataSource: 'real' | 'simulated', metrics: SimulatedStudentProfile): StudentRiskItem {
  const assessment = assessStudentRisk(metrics);
  return {
    userId: user.id,
    fullName: user.fullName,
    studentCode: user.studentProfile?.studentCode ?? user.code,
    className: user.studentProfile?.className ?? '',
    riskLevel: assessment.riskLevel,
    reasons: assessment.reasons,
    dataQuality: assessment.dataQuality,
    dataSource,
    evaluatedAt: new Date().toISOString(),
  };
}

/** Nhật ký AI 30 ngày gần nhất (hợp nhật ký THẬT của phiên + kho MÔ PHỎNG) */
function mergedAiLogs30d(): { logs: AiUsageLog[]; simulatedCount: number } {
  const windowStart = Date.now() - 30 * 86_400_000;
  const real = db.aiUsageLogs.filter((log) => new Date(log.createdAt).getTime() >= windowStart);
  const simulated = db.aiUsageArchive.filter((log) => new Date(log.createdAt).getTime() >= windowStart);
  return { logs: [...real, ...simulated], simulatedCount: simulated.length };
}

export const mockTeacherAnalyticsService = {
  /** Lấy danh sách lớp được phân công của người dùng hiện tại */
  async getAssignedClasses(): Promise<string[]> {
    await mockDelay(MOCK_LATENCY.fast);
    assertCanAny(['teacher:view-class-dashboard', 'teacher:view-risk-alerts']);
    const allowed = authorizedClassesForCurrentTeacher();
    if (allowed === 'all') {
      return [...CLASS_CODES];
    }
    return allowed;
  },

  /** Cảnh báo sớm: mức rủi ro + lý do cho từng sinh viên (kể cả trường hợp mới vào) */
  async listStudentRisks(query?: { className?: string }): Promise<StudentRiskItem[]> {
    await mockDelay(MOCK_LATENCY.fast);
    assertCanAny(['teacher:view-risk-alerts']);
    return studentUsers(query?.className).map((user) => {
      const { metrics, dataSource } = metricsFor(user.id);
      return riskItemFor(user, dataSource, metrics);
    });
  },

  /**
   * Xem chi tiết rủi ro một sinh viên — BẮT BUỘC ghi AuditLog
   */
  async getStudentRiskDetail(userId: string): Promise<{
    student: AuthUser;
    riskItem: StudentRiskItem;
    evaluation: StudentEvaluationResult;
  }> {
    await mockDelay(MOCK_LATENCY.fast);
    assertCanAny(['teacher:view-risk-alerts']);

    const targetUser = db.users.find((u) => u.id === userId && u.role === 'student');
    if (!targetUser) {
      throw AppError.notFound('Không tìm thấy sinh viên.');
    }

    // Kiểm tra quyền lớp của giảng viên
    const allowed = authorizedClassesForCurrentTeacher();
    const studentClass = targetUser.studentProfile?.className ?? '';
    if (allowed !== 'all' && !allowed.includes(studentClass)) {
      throw AppError.forbidden(`Giảng viên không có quyền xem sinh viên thuộc lớp ${studentClass}.`);
    }

    const { metrics, dataSource } = metricsFor(userId);
    const riskItem = riskItemFor(targetUser, dataSource, metrics);
    const evalRes = evaluateLearningImpact({
      metrics,
      xp7d: metrics.xp7d,
      xp7dBefore: metrics.xp7dBefore,
    });

    const evaluation: StudentEvaluationResult = {
      userId,
      fullName: targetUser.fullName,
      className: studentClass,
      verdict: evalRes.verdict,
      score: evalRes.score,
      comparisons: evalRes.comparisons,
      dataQuality: evalRes.dataQuality,
      dataSource,
      evaluatedAt: new Date().toISOString(),
    };

    // GHI NHẬT KÝ KIỂM TOÁN (AuditLog) theo yêu cầu 2
    appendAuditLog(
      { id: currentUser().id, name: currentUser().fullName, role: currentRole() },
      'view-student-risk-detail',
      { type: 'student-risk', id: userId, label: `${targetUser.fullName} (${targetUser.code}) lớp ${studentClass}` },
      `Giảng viên xem chi tiết cảnh báo sớm của sinh viên ${targetUser.fullName} lớp ${studentClass}`,
    );

    return { student: targetUser, riskItem, evaluation };
  },

  /**
   * Xuất danh sách cảnh báo sớm ra CSV có BOM UTF-8 (\uFEFF)
   */
  async exportAtRiskCsv(query?: { className?: string }): Promise<string> {
    await mockDelay(MOCK_LATENCY.fast);
    assertCanAny(['teacher:view-risk-alerts']);

    const students = studentUsers(query?.className);
    const rows = students.map((user) => {
      const { metrics, dataSource } = metricsFor(user.id);
      return riskItemFor(user, dataSource, metrics);
    });

    const header = '\uFEFF"Mã SV","Họ và tên","Lớp","Mức rủi ro","Số lý do","Chi tiết lý do","Dữ liệu"';
    const lines = rows.map((r) => {
      const reasonsStr = r.reasons.map((re) => `[${re.label}] ${re.detail}`).join('; ');
      return `"${r.studentCode}","${r.fullName}","${r.className}","${r.riskLevel}",${r.reasons.length},"${reasonsStr}","${r.dataQuality.sufficient ? 'Đủ' : 'Chưa đủ'}"`;
    });

    return [header, ...lines].join('\r\n');
  },

  /** Tổng hợp phân tích lớp học (mục tiêu của trang dashboard giảng viên ở 7b) */
  async getClassAnalytics(query?: { className?: string }): Promise<ClassAnalyticsSummary> {
    await mockDelay(MOCK_LATENCY.normal);
    assertCanAny(['teacher:view-class-dashboard']);

    const students = studentUsers(query?.className);
    const studentInputs: ClassAnalyticsInputStudent[] = students.map((user) => {
      const { metrics, dataSource } = metricsFor(user.id);
      return {
        userId: user.id,
        fullName: user.fullName,
        studentCode: user.studentProfile?.studentCode ?? user.code,
        className: user.studentProfile?.className ?? '',
        metrics,
        xp7d: metrics.xp7d,
        xp7dBefore: metrics.xp7dBefore,
        dataSource,
      };
    });

    const studentIds = new Set(students.map((user) => user.id));
    const { logs: mergedLogs } = mergedAiLogs30d();
    const scopedLogs = mergedLogs.filter((log) => studentIds.has(log.userId));

    return analyzeClassDashboard({
      students: studentInputs,
      aiLogs: scopedLogs,
      options: {
        classNameFilter: query?.className,
        simulatedMarker: SIMULATED_AI_ARCHIVE_META.marker,
      },
    });
  },

  /** Đánh giá tác động học tập từng sinh viên (so sánh trước/sau 7 ngày) */
  async getEvaluationReport(query?: { className?: string }): Promise<StudentEvaluationResult[]> {
    await mockDelay(MOCK_LATENCY.normal);
    assertCanAny(['teacher:view-class-dashboard']);
    return studentUsers(query?.className).map((user) => {
      const { metrics, dataSource } = metricsFor(user.id);
      const result = evaluateLearningImpact({ metrics, xp7d: metrics.xp7d, xp7dBefore: metrics.xp7dBefore });
      return {
        userId: user.id,
        fullName: user.fullName,
        className: user.studentProfile?.className ?? '',
        verdict: result.verdict,
        score: result.score,
        comparisons: result.comparisons,
        dataQuality: result.dataQuality,
        dataSource,
        evaluatedAt: new Date().toISOString(),
      };
    });
  },

  /** Danh sách đồng nghiệp giảng viên */
  async getColleagues() {
    await mockDelay(MOCK_LATENCY.fast);
    return db.users
      .filter((u) => u.role === 'teacher')
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        code: u.code,
      }));
  },

  /** Dữ liệu biểu đồ hoạt động 14 ngày của lớp (7b vẽ biểu đồ dùng) */
  async getClassActivity(query?: { className?: string }) {
    await mockDelay(MOCK_LATENCY.fast);
    assertCanAny(['teacher:view-class-dashboard']);
    const students = studentUsers(query?.className);
    const ids = new Set(students.map((user) => user.id));
    const logs = db.aiUsageArchive.filter((log) => ids.has(log.userId));

    return Array.from({ length: 14 }, (_, backwardIndex) => {
      const index = 13 - backwardIndex;
      const startIso = new Date(dayOffset(-index, 0, 0)).toISOString();
      const endIso = new Date(dayOffset(-index + 1, 0, 0)).toISOString();
      const dayLogs = logs.filter((log) => log.createdAt >= startIso && log.createdAt < endIso);
      return {
        date: toDateKey(new Date(startIso)),
        activeStudents: new Set(dayLogs.map((log) => log.userId)).size,
        minutes: dayLogs.reduce((sum, log) => sum + (log.totalTokens > 0 ? 3 : 2), 0),
        aiRequests: dayLogs.length,
      };
    });
  },
};
