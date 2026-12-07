import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { mockTeacherAnalyticsService } from '../teacher-analytics.mock';
import { SIMULATED_AI_ARCHIVE_META } from '../data/ai-logs-sim';

describe('teacher-analytics · phân quyền', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('sinh viên KHÔNG được xem phân tích lớp học (forbidden)', async () => {
    db.currentUserId = 'usr_student_01'; // Sinh viên
    await expect(mockTeacherAnalyticsService.getClassAnalytics()).rejects.toThrow(/chỉ giảng viên\/admin/i);
    await expect(mockTeacherAnalyticsService.listStudentRisks()).rejects.toThrow(/chỉ giảng viên\/admin/i);
  });

  it('giảng viên và admin được xem phân tích lớp học', async () => {
    db.currentUserId = 'usr_teacher_01'; // Giảng viên
    const summary = await mockTeacherAnalyticsService.getClassAnalytics();
    expect(summary.totalStudents).toBeGreaterThan(0);
    expect(summary.students.length).toBe(summary.totalStudents);
  });
});

describe('teacher-analytics · cảnh báo sớm và dữ liệu mô phỏng', () => {
  beforeEach(() => {
    resetMockDb();
    db.currentUserId = 'usr_teacher_01';
  });

  it('danh sách rủi ro phân biệt nguồn real (tài khoản hiện tại) và simulated (tài khoản khác)', async () => {
    const list = await mockTeacherAnalyticsService.listStudentRisks();
    expect(list.length).toBeGreaterThan(0);

    // Mọi sinh viên khác mang nguồn simulated
    const simulatedStudents = list.filter((s) => s.userId !== db.currentUserId);
    expect(simulatedStudents.length).toBeGreaterThan(0);
    simulatedStudents.forEach((s) => {
      expect(s.dataSource).toBe('simulated');
    });

    // Mọi mức rủi ro != none đều có danh sách lý do cụ thể
    list.filter((s) => s.riskLevel !== 'none').forEach((s) => {
      expect(s.reasons.length).toBeGreaterThan(0);
      s.reasons.forEach((r) => {
        expect(r.label.length).toBeGreaterThan(0);
        expect(r.detail.length).toBeGreaterThan(0);
      });
    });
  });

  it('tổng hợp lớp học mang nhãn mô phỏng seed cố định', async () => {
    const summary = await mockTeacherAnalyticsService.getClassAnalytics();
    expect(summary.simulatedDataNote).toBe(SIMULATED_AI_ARCHIVE_META.marker);
    expect(summary.simulatedDataNote).toBe('MÔ PHỎNG — SEED CỐ ĐỊNH');
    expect(summary.aiSavings).toBeDefined();
    expect(summary.aiSavings.requestCount).toBeGreaterThan(0);
  });

  it('hỗ trợ lọc theo lớp học className', async () => {
    const summary = await mockTeacherAnalyticsService.getClassAnalytics({ className: 'DH12-CNTT' });
    expect(summary.classNameFilter).toBe('DH12-CNTT');
    summary.students.forEach((s) => {
      expect(s.className).toBe('DH12-CNTT');
    });
  });

  it('báo cáo đánh giá tác động học tập trả kết quả có so sánh xu hướng', async () => {
    const report = await mockTeacherAnalyticsService.getEvaluationReport();
    expect(report.length).toBeGreaterThan(0);
    const first = report[0]!;
    expect(first.verdict).toBeDefined();
    expect(['improved', 'steady', 'declined', 'insufficient']).toContain(first.verdict);
    expect(first.comparisons.length).toBeGreaterThan(0);
  });
});
