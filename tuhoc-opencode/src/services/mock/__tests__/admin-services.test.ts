import { describe, it, expect, beforeEach } from 'vitest';
import { mockAdminService } from '../admin.mock';
import { db, resetMockDb } from '../db';

describe('AdminService — mock implementation (Mốc 7c)', () => {
  beforeEach(() => {
    resetMockDb();
    // Các phương thức admin phải chạy dưới phiên quản trị; đặc biệt
    // searchStudents lấy phạm vi từ db.currentUserId (không nhận teacherId).
    db.currentUserId = 'usr_admin_01';
  });

  describe('Quản lý người dùng & import CSV', () => {
    it('listUsers hỗ trợ tìm kiếm và lọc vai trò', async () => {
      const all = await mockAdminService.listUsers();
      expect(all.length).toBeGreaterThan(0);

      const teachers = await mockAdminService.listUsers({ role: 'teacher' });
      expect(teachers.every((u) => u.role === 'teacher')).toBe(true);

      const search = await mockAdminService.listUsers({ search: 'Long' });
      expect(search.some((u) => u.fullName.includes('Long'))).toBe(true);
    });

    it('import CSV: kiểm tra mã SV khớp ^(23|24|25|26)\\d{5}$ và suy ra lớp từ mã', async () => {
      const csv = `Mã số,Họ tên,Email,Vai trò,Lớp
2300999,Nguyễn An,an23@alh.edu.vn,student,
2400888,Trần Bình,binh24@alh.edu.vn,student,
2100111,Lê Cường,cuong21@alh.edu.vn,student,
2500777,Phạm Dũng,dung25@alh.edu.vn,student,
GV9999,Võ Thầy,thay@alh.edu.vn,teacher,`;

      const res = await mockAdminService.importUsersCsv(csv);
      // 2100111 không khớp ^(23|24|25|26)\d{5}$
      expect(res.failed).toBe(1);
      expect(res.errors[0]?.row).toBe(4);
      expect(res.errors[0]?.reason).toMatch(/Mã SV không đúng định dạng/);

      // Các sinh viên hợp lệ được suy ra lớp
      const sv23 = res.users.find((u) => u.code === '2300999');
      expect(sv23?.className).toBe('DH12-CNTT');
      const sv24 = res.users.find((u) => u.code === '2400888');
      expect(sv24?.className).toBe('DH13-CNTT');
      const sv25 = res.users.find((u) => u.code === '2500777');
      expect(sv25?.className).toBe('DH14-CNTT');
    });

    it('khóa/mở khóa tài khoản hoạt động và đổi vai trò ghi AuditLog', async () => {
      const user = (await mockAdminService.listUsers())[0]!;
      const originalStatus = user.status;
      const toggled = await mockAdminService.toggleUserStatus(user.id);
      expect(toggled.status).not.toBe(originalStatus);

      // Đổi vai trò
      const beforeLogs = db.auditLogs?.length ?? 0;
      const updated = await mockAdminService.updateUserRole(user.id, 'teacher');
      expect(updated.role).toBe('teacher');
      expect(db.auditLogs?.length).toBe(beforeLogs + 1);
      expect(db.auditLogs?.[db.auditLogs.length - 1]?.action).toBe('user.change_role');
    });
  });

  describe('Quản lý học phần', () => {
    it('không cho xóa môn học đang có sinh viên theo học', async () => {
      const courses = await mockAdminService.listCourses();
      const busyCourse = courses.find((c) => c.studentCount > 0)!;
      const result = await mockAdminService.deleteCourse(busyCourse.id);
      expect(result.success).toBe(false);
      expect(result.reason).toMatch(/Không thể xoá/);
    });
  });

  describe('AI Cost & Analytics', () => {
    it('getAiCostAnalytics tính toán tiết kiệm từ cache và công thức', async () => {
      const analytics = await mockAdminService.getAiCostAnalytics();
      expect(analytics.percentageSaved).toBeGreaterThan(0);
      expect(analytics.dailyTrends).toHaveLength(14);
      expect(analytics.thresholds).toHaveLength(3);
      expect(analytics.thresholds[0]?.level).toBe(70);
      expect(analytics.thresholds[1]?.level).toBe(90);
      expect(analytics.thresholds[2]?.level).toBe(100);
      expect(analytics.formula.assumptions.length).toBeGreaterThan(0);
    });

    it('top người dùng ẩn danh mặc định; mở tên ghi AuditLog', async () => {
      const analytics = await mockAdminService.getAiCostAnalytics();
      expect(analytics.topUsers[0]?.maskedName).toMatch(/^SV\d+/);

      const beforeLogs = db.auditLogs?.length ?? 0;
      const realName = await mockAdminService.revealUserRealName(analytics.topUsers[0]!.userId);
      expect(realName).toBeDefined();
      expect(db.auditLogs?.length).toBe(beforeLogs + 1);
      expect(db.auditLogs?.[db.auditLogs.length - 1]?.action).toBe('ai.reveal_real_name');
    });
  });

  describe('Cấu hình AI', () => {
    it('ước tính tác động trước khi lưu và lưu cấu hình ghi AuditLog', async () => {
      const config = await mockAdminService.getAiConfig();
      const impact = await mockAdminService.estimateConfigImpact({
        ...config,
        defaultQuotaByRole: { ...config.defaultQuotaByRole, student: 15 },
      });
      expect(impact.estimatedTokenReductionPercent).toBeGreaterThan(0);

      const beforeLogs = db.auditLogs?.length ?? 0;
      await mockAdminService.saveAiConfig({ ...config, maxInputCharacters: 1500 });
      expect(db.auditLogs?.length).toBe(beforeLogs + 1);
      expect(db.auditLogs?.[db.auditLogs.length - 1]?.action).toBe('ai_config.update');
    });
  });

  describe('Đánh giá RAG', () => {
    it('chạy đánh giá RAG tạo lần chạy mới và xuất CSV có UTF-8 BOM', async () => {
      const run = await mockAdminService.runRagEvaluation();
      expect(run.totalQuestions).toBe(40);
      expect(run.accuracy).toBeGreaterThan(0.7);

      const csv = await mockAdminService.exportRagEvaluation(run.id, 'csv');
      expect(csv.startsWith('\uFEFF')).toBe(true);

      const json = await mockAdminService.exportRagEvaluation(run.id, 'json');
      expect(JSON.parse(json).id).toBe(run.id);
    });
  });

  describe('Khảo sát SUS chuẩn Brooke 1996', () => {
    it('chấm điểm chính xác theo công thức câu lẻ (r-1) và câu chẵn (5-r) * 2.5', async () => {
      // 10 câu trả lời 5 hết:
      // câu lẻ (5 câu): 5 - 1 = 4 -> 5 * 4 = 20
      // câu chẵn (5 câu): 5 - 5 = 0 -> 5 * 0 = 0
      // tổng raw = 20 -> score = 20 * 2.5 = 50
      const res = await mockAdminService.submitSusSurvey([5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
      expect(res.score).toBe(50);

      // Điểm tối đa 100: câu lẻ chọn 5 (4 điểm), câu chẵn chọn 1 (4 điểm) -> 10 * 4 * 2.5 = 100
      const perfect = await mockAdminService.submitSusSurvey([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]);
      expect(perfect.score).toBe(100);

      const analytics = await mockAdminService.getSusAnalytics();
      expect(analytics.responsesCount).toBeGreaterThan(0);
      expect(['A+', 'A', 'B', 'C', 'D']).toContain(analytics.grade);
    });
  });

  describe('Nhật ký & CSV BOM', () => {
    it('xuất nhật ký kiểm toán và hệ thống đều có tiền tố UTF-8 BOM', async () => {
      const auditCsv = await mockAdminService.exportAuditLogsCsv();
      expect(auditCsv.startsWith('\uFEFF')).toBe(true);

      const sysCsv = await mockAdminService.exportSystemLogsCsv();
      expect(sysCsv.startsWith('\uFEFF')).toBe(true);
    });

    it('tìm kiếm sinh viên bằng mã số hoặc tên', async () => {
      // Dùng giảng viên DH12/DH13: 2300273 thuộc DH12 và nằm trong phạm vi lớp.
      // Không truyền teacherId — service tự lấy phiên hiện tại.
      db.currentUserId = 'usr_teacher_01';
      const found = await mockAdminService.searchStudents('2300273');
      expect(found.length).toBeGreaterThan(0);
      expect(found[0]?.code).toBe('2300273');
    });
  });
});
