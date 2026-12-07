import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminService } from '@/services/admin.service';
import { db } from '@/services/mock/db';
import type { AdminUser, AiConfig } from '@/types';

/**
 * REQ-8 (7c.2): quét ĐỆ QUY kết quả của **mọi phương thức** `adminService`.
 *
 * Bảng dưới đây cố ý gọi cả phương thức đọc lẫn ghi (với tham số an toàn và
 * hoàn tác state) để không có "cửa sau" nào trả về nội dung hội thoại/prompt.
 * Đây là test hành vi thật, không chỉ kiểm tra tên phương thức.
 */

const FORBIDDEN_KEYS = new Set([
  'content',
  'message',
  'messages',
  'prompt',
  'prompts',
  'promptPreview',
  'promptHistory',
  'question',
  'conversation',
  'conversations',
  'conversationContent',
  'chatHistory',
]);

function assertNoLeak(data: unknown, path = 'root'): void {
  if (data === null || data === undefined) return;
  if (typeof data === 'string') {
    expect(data, `Path ${path}: chuỗi chứa prompt hệ thống`).not.toMatch(
      /system_prompt|chatHistory|"role"\s*:\s*"user"/i,
    );
    return;
  }
  if (Array.isArray(data)) {
    data.forEach((item, index) => assertNoLeak(item, `${path}[${index}]`));
    return;
  }
  if (typeof data === 'object') {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      expect(FORBIDDEN_KEYS.has(key), `Path ${path}.${key}: khóa nội dung AI bị rò rỉ`).toBe(false);
      assertNoLeak(value, `${path}.${key}`);
    }
  }
}

describe('REQ-8: adminService không rò nội dung AI ở bất kỳ phương thức nào', () => {
  const originalUserId = db.currentUserId;
  let originalConfig: AiConfig;

  beforeEach(async () => {
    db.currentUserId = 'usr_admin_01';
    originalConfig = await adminService.getAiConfig();
  });

  afterEach(async () => {
    await adminService.saveAiConfig(originalConfig);
    db.currentUserId = originalUserId;
  });

  it(
    'gọi lần lượt mọi phương thức adminService và quét đệ quy kết quả',
    async () => {
      const calls: Record<string, () => unknown> = {
        listUsers: () => adminService.listUsers(),
        importUsersCsv: () => adminService.importUsersCsv('Mã số,Họ tên,Email\n'),
        toggleUserStatus: async () => {
          const result = await adminService.toggleUserStatus('usr_student_05');
          await adminService.toggleUserStatus('usr_student_05');
          return result;
        },
        updateUserRole: async () => {
          const result = await adminService.updateUserRole('usr_student_05', 'teacher');
          await adminService.updateUserRole('usr_student_05', 'student');
          return result;
        },
        assignTeacher: async () => {
          const users = await adminService.listUsers();
          const teacher = users.find((user) => user.id === 'usr_teacher_02') as AdminUser;
          const result = await adminService.assignTeacher(teacher.id, {
            courseIds: teacher.assignedCourses ?? [],
            classIds: teacher.assignedClasses ?? [],
          });
          return result;
        },
        resetUserPassword: () => adminService.resetUserPassword('usr_student_01'),
        listCourses: () => adminService.listCourses(),
        deleteCourse: () => adminService.deleteCourse('crs_khong_ton_tai_privacy'),
        assignCourseConcepts: async () => {
          const courses = await adminService.listCourses();
          const course = courses[0]!;
          return adminService.assignCourseConcepts(course.id, course.concepts ?? []);
        },
        getAiCostAnalytics: () => adminService.getAiCostAnalytics(),
        revealUserRealName: () => adminService.revealUserRealName('usr_student_01'),
        getAiConfig: () => adminService.getAiConfig(),
        saveAiConfig: () => adminService.saveAiConfig(originalConfig),
        restoreDefaultAiConfig: async () => {
          const result = await adminService.restoreDefaultAiConfig();
          await adminService.saveAiConfig(originalConfig);
          return result;
        },
        estimateConfigImpact: () => adminService.estimateConfigImpact(originalConfig),
        runRagEvaluation: () => adminService.runRagEvaluation(),
        listRagEvaluationRuns: () => adminService.listRagEvaluationRuns(),
        exportRagEvaluation: async () => {
          const runs = await adminService.listRagEvaluationRuns();
          return adminService.exportRagEvaluation(runs[0]!.id, 'json');
        },
        submitSusSurvey: () => adminService.submitSusSurvey([4, 2, 4, 2, 4, 2, 4, 2, 4, 2]),
        getSusAnalytics: () => adminService.getSusAnalytics(),
        listJobs: () => adminService.listJobs(),
        triggerJob: async () => {
          const jobs = await adminService.listJobs();
          const job = jobs.find((item) => item.status === 'queued') ?? jobs[0]!;
          return adminService.triggerJob(job.id);
        },
        retryJob: async () => {
          const jobs = await adminService.listJobs();
          const job = jobs.find((item) => item.status === 'failed') ?? jobs[0]!;
          return adminService.retryJob(job.id);
        },
        cancelJob: async () => {
          const jobs = await adminService.listJobs();
          const job = jobs.find((item) => item.status === 'extracting' || item.status === 'queued') ?? jobs[0]!;
          return adminService.cancelJob(job.id);
        },
        listAuditLogs: () => adminService.listAuditLogs(),
        exportAuditLogsCsv: () => adminService.exportAuditLogsCsv(),
        exportSystemLogsCsv: () => adminService.exportSystemLogsCsv(),
        getYouTubeStatus: () => adminService.getYouTubeStatus(),
        getDataHealth: () => adminService.getDataHealth(),
        searchStudents: () => adminService.searchStudents('2300273'),
      };

      const serviceMethods = Object.keys(adminService)
        .filter((key) => typeof (adminService as unknown as Record<string, unknown>)[key] === 'function')
        .sort();
      expect(Object.keys(calls).sort()).toEqual(serviceMethods);

      for (const [name, call] of Object.entries(calls)) {
        const result = await call();
        assertNoLeak(result, name);
      }
    },
    30_000,
  );
});
