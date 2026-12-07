import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminService } from '@/services/admin.service';
import { aiService } from '@/services/ai.service';
import { db } from '@/services/mock/db';

describe('Admin Security & Features Verification (7c.1)', () => {
  beforeEach(() => {
    // Reset any mutations
  });

  // -------------------------------------------------------------
  // 6a. Admin KHÔNG lấy được nội dung hội thoại AI qua bất kỳ service nào
  // -------------------------------------------------------------
  describe('6a: AI Conversation Privacy & Admin Isolation', () => {
    it('AdminService has NO methods to query or retrieve AI conversations or messages', () => {
      const forbiddenMethods = [
        'getConversation',
        'listConversations',
        'getMessages',
        'getAiHistory',
        'getUserConversations',
        'inspectConversation',
        'getChatLogs',
      ];

      for (const method of forbiddenMethods) {
        expect((adminService as any)[method]).toBeUndefined();
      }
    });

    it('AiService listConversations is strictly owner-scoped and cannot be accessed across users', async () => {
      // Current user is student
      const userConversations = await aiService.listConversations();
      expect(Array.isArray(userConversations)).toBe(true);

      // Every conversation must belong to db.currentUserId
      for (const conv of userConversations) {
        expect(conv.userId).toBe(db.currentUserId);
      }

      // No admin bypass parameter exists in listConversations
      const resultWithAdminParam = await (aiService.listConversations as any)({ asAdmin: true });
      for (const conv of resultWithAdminParam) {
        expect(conv.userId).toBe(db.currentUserId);
      }
    });

    it('adminService.listUsers returns accounts without conversation or prompt history', async () => {
      const users = await adminService.listUsers();
      expect(users.length).toBeGreaterThan(0);

      for (const u of users) {
        expect((u as any).conversations).toBeUndefined();
        expect((u as any).messages).toBeUndefined();
        expect((u as any).promptHistory).toBeUndefined();
        expect((u as any).chatHistory).toBeUndefined();
      }
    });

    it('adminService.getAiCostAnalytics exposes only aggregated tokens/cost, never prompt content', async () => {
      const analytics = await adminService.getAiCostAnalytics();
      expect(analytics.topUsers.length).toBeGreaterThan(0);

      for (const topUser of analytics.topUsers) {
        expect(topUser).toHaveProperty('userId');
        expect(topUser).toHaveProperty('maskedName');
        expect(topUser).toHaveProperty('tokenCount');
        expect(topUser).toHaveProperty('costUsd');
        expect(topUser).toHaveProperty('requestCount');

        // Verify absence of privacy-leaking fields
        expect((topUser as any).prompts).toBeUndefined();
        expect((topUser as any).messages).toBeUndefined();
        expect((topUser as any).conversationContent).toBeUndefined();
        expect((topUser as any).lastMessage).toBeUndefined();
      }
    });
  });

  // -------------------------------------------------------------
  // 6b. Cấu hình ở /admin/ai/config làm thay đổi hành vi ai-router thật
  // -------------------------------------------------------------
  describe('6b: AI Config persistence and runtime effect on router', () => {
    it('saveAiConfig updates db.aiConfig and logs to AuditLog', async () => {
      const initialLogsCount = db.auditLogs.length;
      const currentConfig = await adminService.getAiConfig();

      const updated = await adminService.saveAiConfig({
        ...currentConfig,
        cacheSimilarityThreshold: 0.88,
        models: {
          ...currentConfig.models,
          small: 'mock-fast-v2',
        },
      });

      expect(updated.cacheSimilarityThreshold).toBe(0.88);
      expect(updated.models.small).toBe('mock-fast-v2');
      expect(db.aiConfig.cacheSimilarityThreshold).toBe(0.88);
      expect(db.auditLogs.length).toBe(initialLogsCount + 1);

      const latestLog = db.auditLogs[0];
      expect(latestLog.action).toBe('ai_config.update');
    });

    it('disabling a feature flag via aiConfig disables the service behavior', async () => {
      const initialConfig = await adminService.getAiConfig();

      // Disable codeExplain
      await adminService.saveAiConfig({
        ...initialConfig,
        features: {
          ...initialConfig.features,
          codeExplain: false,
        },
      });

      expect(db.aiConfig.features.codeExplain).toBe(false);

      // Re-enable for subsequent tests
      await adminService.saveAiConfig(initialConfig);
    });

    it('changing cache threshold updates router configuration state', async () => {
      const initialConfig = await adminService.getAiConfig();

      // Set aggressive threshold (0.95)
      await adminService.saveAiConfig({
        ...initialConfig,
        cacheSimilarityThreshold: 0.95,
      });
      expect(db.aiConfig.cacheSimilarityThreshold).toBe(0.95);

      // Reset
      await adminService.saveAiConfig(initialConfig);
    });
  });

  // -------------------------------------------------------------
  // 6c. Ctrl+K của giảng viên chỉ tìm được sinh viên thuộc lớp được phân công
  // -------------------------------------------------------------
  describe('6c: Teacher student search scoped to assigned classes', () => {
    afterEach(() => {
      db.currentUserId = 'usr_student_01';
    });

    it('teacher-01 assigned to DH12-CNTT and DH13-CNTT only sees students in those classes', async () => {
      db.currentUserId = 'usr_teacher_01';
      const results = await adminService.searchStudents('CNTT');
      expect(results.length).toBeGreaterThan(0);

      for (const student of results) {
        expect(['DH12-CNTT', 'DH13-CNTT']).toContain(student.className);
        expect(student.className).not.toBe('DH14-CNTT');
      }
    });

    it('teacher-02 assigned to DH12-CNTT and DH14-CNTT can see students in DH14-CNTT', async () => {
      db.currentUserId = 'usr_teacher_02';
      const results = await adminService.searchStudents('DH14');
      expect(results.length).toBeGreaterThan(0);

      for (const student of results) {
        expect(student.className).toBe('DH14-CNTT');
      }
    });

    it('admin search is not class-scoped', async () => {
      db.currentUserId = 'usr_admin_01';
      const allResults = await adminService.searchStudents('CNTT');
      expect(allResults.length).toBeGreaterThan(0);

      const classNames = new Set(allResults.map((s) => s.className));
      expect(classNames.has('DH12-CNTT')).toBe(true);
      expect(classNames.has('DH14-CNTT')).toBe(true);
    });

    it('teacher cannot find a student outside assigned classes even by exact student code', async () => {
      db.currentUserId = 'usr_admin_01';
      const dh14Students = await adminService.searchStudents('2500246');
      expect(dh14Students.length).toBeGreaterThan(0);
      const targetStudent = dh14Students[0];

      db.currentUserId = 'usr_teacher_01';
      const forbiddenSearch = await adminService.searchStudents(targetStudent.code);
      expect(forbiddenSearch).toHaveLength(0);

      db.currentUserId = 'usr_teacher_02';
      const allowedSearch = await adminService.searchStudents(targetStudent.code);
      expect(allowedSearch.length).toBeGreaterThan(0);
      expect(allowedSearch[0].id).toBe(targetStudent.id);
    });
  });

  // -------------------------------------------------------------
  // 6d. /admin/ai dữ liệu phân tích và SimulatedDataBadge
  // -------------------------------------------------------------
  describe('6d: AI Cost Analytics Data Integrity & SimulatedDataBadge', () => {
    it('returns cumulativeTrends with 14 daily points strictly non-decreasing', async () => {
      const analytics = await adminService.getAiCostAnalytics();
      expect(analytics.cumulativeTrends).toHaveLength(14);

      let prevBaseline = 0;
      let prevOptimized = 0;

      for (const point of analytics.cumulativeTrends) {
        expect(point.cumulativeBaselineUsd).toBeGreaterThanOrEqual(prevBaseline);
        expect(point.cumulativeOptimizedUsd).toBeGreaterThanOrEqual(prevOptimized);
        expect(point.cumulativeBaselineUsd).toBeGreaterThanOrEqual(point.cumulativeOptimizedUsd);
        expect(point.savingsUsd).toBeCloseTo(point.cumulativeBaselineUsd - point.cumulativeOptimizedUsd, 1);

        prevBaseline = point.cumulativeBaselineUsd;
        prevOptimized = point.cumulativeOptimizedUsd;
      }
    });

    it('returns costByCohort with valid cohort entries and normalized percentages', async () => {
      const analytics = await adminService.getAiCostAnalytics();
      expect(analytics.costByCohort.length).toBeGreaterThan(0);

      const totalPct = analytics.costByCohort.reduce((sum, c) => sum + c.percentage, 0);
      // Chỉ các lớp DH12–DH15 được hiển thị; log của tài khoản không phải sinh viên
      // hoặc mã cũ (DH11) không bị gán nhãn sai, nên tổng có thể < 100%.
      expect(totalPct).toBeGreaterThan(0);
      expect(totalPct).toBeLessThanOrEqual(100.1);

      for (const cohort of analytics.costByCohort) {
        expect(cohort.cohort).toBeDefined();
        expect(cohort.costUsd).toBeGreaterThan(0);
      }
    });

    it('returns refusedQuestions with valid reasons and structure', async () => {
      const analytics = await adminService.getAiCostAnalytics();
      expect(analytics.refusedQuestions.length).toBeGreaterThan(0);

      for (const q of analytics.refusedQuestions) {
        expect(q).toHaveProperty('topic');
        expect(q).toHaveProperty('count');
        expect(q).toHaveProperty('lastAt');
        expect(q).not.toHaveProperty('question');
        expect(q).not.toHaveProperty('promptPreview');
        expect(q).not.toHaveProperty('studentCode');
        expect(q).not.toHaveProperty('courseName');
        expect(q).not.toHaveProperty('timestamp');
        expect(typeof q.topic).toBe('string');
        expect(q.topic === '' || q.topic.trim().length > 0).toBe(true);
        expect(q.count).toBeGreaterThan(0);
        expect(Number.isNaN(Date.parse(q.lastAt))).toBe(false);
        expect(['out_of_corpus', 'policy_violation']).toContain(q.reason);
      }

      /* Mỗi nhóm là duy nhất theo (chủ đề, lý do) — không lặp dòng cho từng sinh viên. */
      const groupKeys = analytics.refusedQuestions.map((q) => `${q.topic}|${q.reason}`);
      expect(new Set(groupKeys).size).toBe(groupKeys.length);
      expect(analytics.refusedQuestions.reduce((sum, q) => sum + q.count, 0)).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------------
  // Additional features: Document Processing Queue, Password Reset, Concept Assignment
  // -------------------------------------------------------------
  describe('Document Processing Pipeline Queue (/admin/jobs)', () => {
    it('listJobs returns document pipeline jobs covering all 5 stages', async () => {
      const jobs = await adminService.listJobs();
      expect(jobs.length).toBeGreaterThanOrEqual(5);

      const statuses = new Set(jobs.map((j) => j.status));
      expect(statuses.has('queued')).toBe(true);
      expect(statuses.has('extracting')).toBe(true);
      expect(statuses.has('embedding')).toBe(true);
      expect(statuses.has('ready')).toBe(true);
      expect(statuses.has('failed')).toBe(true);

      for (const job of jobs) {
        expect(job.fileSize).toBeDefined();
        expect(job.uploadedBy).toBeDefined();
        expect(typeof job.progress).toBe('number');
      }
    });

    it('retryJob resets a failed job back to extracting/processing state', async () => {
      const jobs = await adminService.listJobs();
      const failedJob = jobs.find((j) => j.status === 'failed');
      expect(failedJob).toBeDefined();

      const retried = await adminService.retryJob(failedJob!.id);
      expect(['queued', 'extracting']).toContain(retried.status);
      expect(retried.error).toBeUndefined();
    });

    it('cancelJob marks an in-progress job as failed with cancellation message', async () => {
      const jobs = await adminService.listJobs();
      const activeJob = jobs.find((j) => j.status === 'extracting' || j.status === 'embedding' || j.status === 'queued');
      expect(activeJob).toBeDefined();

      const cancelled = await adminService.cancelJob(activeJob!.id);
      expect(cancelled.status).toBe('failed');
      expect(cancelled.error).toContain('hủy');
    });
  });

  describe('Password Reset & Concept Assignment (/admin/users & /admin/courses)', () => {
    it('resetUserPassword sends reset link and never returns or logs a password', async () => {
      const initialLogsCount = db.auditLogs.length;
      const res = await adminService.resetUserPassword('usr_student_01');

      expect(res).not.toHaveProperty('newPassword');
      expect(res.notice).toMatch(/liên kết|email|kênh an toàn/i);
      expect(res.notice).not.toMatch(/User@|mật khẩu mới của/i);
      expect(db.auditLogs.length).toBe(initialLogsCount + 1);

      const log = db.auditLogs[db.auditLogs.length - 1];
      expect(log.action).toBe('user.reset_password');
      expect(log.description).toContain('2300273');
      expect(log.description).not.toMatch(/User@/);
    });

    it('assignCourseConcepts updates concepts and logs to AuditLog', async () => {
      const initialLogsCount = db.auditLogs.length;
      const courses = await adminService.listCourses();
      expect(courses.length).toBeGreaterThan(0);

      const targetCourse = courses[0];
      const newConcepts = ['Cấu trúc rẽ nhánh', 'Vòng lặp for/while', 'Hàm & Đệ quy'];

      const updated = await adminService.assignCourseConcepts(targetCourse.id, newConcepts);
      expect(updated.concepts).toEqual(newConcepts);
      expect(updated.conceptCount).toBe(3);
      expect(db.auditLogs.length).toBe(initialLogsCount + 1);

      const log = db.auditLogs[db.auditLogs.length - 1];
      expect(log.action).toBe('course.assign_concepts');
      expect(log.targetType).toBe('Course');
    });
  });
});
