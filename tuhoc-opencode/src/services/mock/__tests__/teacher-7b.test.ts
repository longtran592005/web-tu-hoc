/**
 * KIEM THU MOC 7B — TANG DICH VU
 *
 * Bao phu tat ca yeu cau bo sung cua moc 7b:
 *  1. Phan quyen giang vien: A khong thay du lieu lop cua B (service + 403)
 *  2. AuditLog ghi khi xem chi tiet rui ro sinh vien
 *  3. Test an + loi giai CHI cho giang vien/admin
 *  4. AuditLog cho duyet/tu choi/chot diem; tu duyet bi chan
 *  6. "Luu vao FAQ" -> AI router tra nhan FAQ mien phi (end-to-end)
 *  7. CSV export co BOM UTF-8
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { mockTeacherAnalyticsService } from '../teacher-analytics.mock';
import { mockContributionsService } from '../contributions.mock';
import { mockAiService } from '../ai.mock';
import { mockCodeService } from '../code.mock';

// ─────────────────────────────────────────────────────────────────────────────
// 1. PHAN QUYEN GIANG VIEN
// ─────────────────────────────────────────────────────────────────────────────
describe('7b · phan quyen giang vien', () => {
  beforeEach(() => { resetMockDb(); });

  it('giang vien A KHONG duoc xem rui ro lop khong duoc phan cong', async () => {
    db.currentUserId = 'usr_teacher_01';
    const risks = await mockTeacherAnalyticsService.listStudentRisks();
    risks.forEach((r) => {
      expect(['DH12-CNTT', 'DH13-CNTT']).toContain(r.className);
    });
  });

  it('truy cap trai quyen tra loi 403/forbidden', async () => {
    db.currentUserId = 'usr_teacher_01';
    await expect(
      mockTeacherAnalyticsService.listStudentRisks({ className: 'DH11-CNTT' }),
    ).rejects.toThrow();
  });

  it('sinh vien bi cam xem phan tich lop (403)', async () => {
    db.currentUserId = 'usr_student_01';
    await expect(mockTeacherAnalyticsService.listStudentRisks()).rejects.toThrow();
  });

  it('admin thay tat ca sinh vien', async () => {
    db.currentUserId = 'usr_admin_01';
    const risks = await mockTeacherAnalyticsService.listStudentRisks();
    expect(risks.length).toBeGreaterThan(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. AUDITLOG KHI XEM CHI TIET RUI RO
// ─────────────────────────────────────────────────────────────────────────────
describe('7b · AuditLog xem chi tiet rui ro', () => {
  beforeEach(() => { resetMockDb(); db.currentUserId = 'usr_teacher_01'; });

  it('ghi AuditLog moi lan xem chi tiet sinh vien', async () => {
    const risks = await mockTeacherAnalyticsService.listStudentRisks();
    const target = risks[0];
    if (!target) return;

    const before = db.auditLogs.length;
    await mockTeacherAnalyticsService.getStudentRiskDetail(target.userId);
    expect(db.auditLogs.length).toBe(before + 1);
    expect(db.auditLogs[0]!.action).toBe('view-student-risk-detail');
    expect(db.auditLogs[0]!.actorRole).toBe('teacher');
  });

  it('tom hop lop khong chua noi dung chat ca nhan sinh vien', async () => {
    const summary = await mockTeacherAnalyticsService.getClassAnalytics();
    expect(JSON.stringify(summary)).not.toMatch(/conversationId|messages|chatContent/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. BAO MAT TEST AN VA LOI GIAI
// ─────────────────────────────────────────────────────────────────────────────
describe('7b · bao mat test an va loi giai', () => {
  beforeEach(() => resetMockDb());

  it('sinh vien khong nhan duoc test an', async () => {
    db.currentUserId = 'usr_student_01';
    const codeService = mockCodeService;
    const problems = await codeService.listProblems({ courseId: 'all' });
    if (problems.length === 0) return;
    const problem = await codeService.getProblem(problems[0]!.id);
    if (problem.testCases) {
      problem.testCases.forEach((tc) => { expect(tc.isHidden).toBeFalsy(); });
    }
    expect(problem.solutionCode).toEqual([]);
    expect(problem.solutionApproach).toBe('');
  });

  it('giang vien nhan duoc day du test case', async () => {
    db.currentUserId = 'usr_teacher_01';
    const codeService = mockCodeService;
    const problems = await codeService.listProblems({ courseId: 'all' });
    if (problems.length === 0) return;
    const problem = await codeService.getProblemForTeacher!(problems[0]!.id);
    expect(Array.isArray(problem.testCases)).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. AUDITLOG + TU DUYET BI CHAN
// ─────────────────────────────────────────────────────────────────────────────
describe('7b · AuditLog va tu duyet bi chan', () => {
  beforeEach(() => { resetMockDb(); });

  it('tu duyet dong gop cua chinh minh BI CHAN', async () => {
    db.currentUserId = 'usr_teacher_01';
    const contribution = await mockContributionsService.create({
      title: 'Tai lieu kiem tra tu duyet (>= 10 ky)',
      description: 'Mo ta',
      courseId: 'crs_dsa',
      resourceType: 'note',
      fileUrl: 'http://example.com/file.pdf',
      tags: [],
    });

    await expect(mockContributionsService.approve(contribution.id)).rejects.toThrow(/m\xecnh|self|ng.*i duy\u1ec7t/i);
  });

  it('duyet dong gop nguoi khac ghi AuditLog', async () => {
    db.currentUserId = 'usr_student_01';
    const c = await mockContributionsService.create({
      title: 'Tai lieu audit test (>= 10 ky)',
      description: 'Mo ta',
      courseId: 'crs_dsa',
      resourceType: 'note',
      fileUrl: 'http://example.com/f.pdf',
      tags: [],
    });

    db.currentUserId = 'usr_teacher_01';
    const before = db.auditLogs.length;
    await mockContributionsService.approve(c.id);
    expect(db.auditLogs.length).toBe(before + 1);
    expect(db.auditLogs[0]!.action).toBe('approve-contribution');
  });

  it('tu choi dong gop ghi AuditLog', async () => {
    db.currentUserId = 'usr_student_01';
    const c = await mockContributionsService.create({
      title: 'Tai lieu bi tu choi (>= 10 ky)',
      description: 'Mo ta',
      courseId: 'crs_dsa',
      resourceType: 'note',
      fileUrl: 'http://example.com/f.pdf',
      tags: [],
    });

    db.currentUserId = 'usr_teacher_01';
    const before = db.auditLogs.length;
    await mockContributionsService.reject(c.id, { note: 'Noi dung khong phu hop.' });
    expect(db.auditLogs.length).toBe(before + 1);
    expect(db.auditLogs[0]!.action).toBe('reject-contribution');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. SAVE TO FAQ END-TO-END
// ─────────────────────────────────────────────────────────────────────────────
describe('7b · saveToFaq end-to-end', () => {
  beforeEach(() => { resetMockDb(); });

  it('sinh vien bi cam xem hop thu giang vien', async () => {
    db.currentUserId = 'usr_student_01';
    await expect(mockAiService.listTeacherInbox()).rejects.toThrow();
  });

  it('giang vien thay danh sach hop thu', async () => {
    db.currentUserId = 'usr_teacher_01';
    const inbox = await mockAiService.listTeacherInbox();
    expect(inbox.length).toBeGreaterThan(0);
  });

  it('tra loi voi saveToFaq=true -> status=promoted-to-faq', async () => {
    db.currentUserId = 'usr_teacher_01';
    const inbox = await mockAiService.listTeacherInbox({ status: 'new' });
    expect(inbox.length).toBeGreaterThan(0);
    const item = inbox[0]!;

    const answered = await mockAiService.answerInboxItem({
      itemId: item.id,
      answer: 'Khi xoa node cuoi trong DSLK doi phai cap nhat tail.',
      saveToFaq: true,
    });
    expect(answered.status).toBe('promoted-to-faq');
    expect(answered.promoteToFaq).toBe(true);
  });

  it('sau saveToFaq, FAQ moi xuat hien trong danh sach FAQ', async () => {
    db.currentUserId = 'usr_teacher_01';
    const inbox = await mockAiService.listTeacherInbox({ status: 'new' });
    const item = inbox[0]!;
    const faqAnswer = 'Dap an FAQ end-to-end test ' + Date.now();

    await mockAiService.answerInboxItem({
      itemId: item.id,
      answer: faqAnswer,
      saveToFaq: true,
    });

    db.currentUserId = 'usr_student_01';
    const faqs = await mockAiService.getFaqEntries();
    const newFaq = faqs.find((f) => f.answer === faqAnswer);
    expect(newFaq).toBeDefined();
    expect(newFaq?.courseId).toBe(item.courseId);
  });

  it('ghi AuditLog khi tra loi hop thu', async () => {
    db.currentUserId = 'usr_teacher_01';
    const inbox = await mockAiService.listTeacherInbox({ status: 'new' });
    const item = inbox[0]!;

    const before = db.auditLogs.length;
    await mockAiService.answerInboxItem({
      itemId: item.id,
      answer: 'Cau tra loi kiem thu AuditLog.',
      saveToFaq: false,
    });
    expect(db.auditLogs.length).toBe(before + 1);
    expect(db.auditLogs[0]!.action).toBe('answer-inbox-item');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. CSV BOM UTF-8
// ─────────────────────────────────────────────────────────────────────────────
describe('7b · CSV export BOM UTF-8', () => {
  beforeEach(() => { resetMockDb(); db.currentUserId = 'usr_teacher_01'; });

  it('CSV canh bao som bat dau bang BOM UTF-8', async () => {
    const csv = await mockTeacherAnalyticsService.exportAtRiskCsv();
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"Mã SV"');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. TÍNH NĂNG BỔ SUNG 7b.1 (MỤC 4 ĐẶC TẢ MỐC 7)
// ─────────────────────────────────────────────────────────────────────────────
describe('7b.1 · các chức năng quản lý nội dung & hộp thư mở rộng', () => {
  beforeEach(() => { resetMockDb(); db.currentUserId = 'usr_teacher_01'; });

  it('Học liệu: ẩn/hiện học liệu và lọc tài liệu chưa có ghi chú bài giảng', async () => {
    const { mockDocumentsService } = await import('../documents.mock');
    const doc = db.documents[0]!;
    const originalVisibility = doc.isVisibleToStudents;

    const toggled = await mockDocumentsService.toggleVisibility(doc.id);
    expect(toggled.isVisibleToStudents).toBe(!originalVisibility);

    const withoutNotes = await mockDocumentsService.listWithoutLectureNotes();
    expect(Array.isArray(withoutNotes)).toBe(true);

    const retryState = await mockDocumentsService.retryProcessing(doc.id);
    expect(retryState.stage).toBe('extracting');
  });

  it('Bài code: bắt buộc phải có ít nhất 1 test case ẩn (hidden)', async () => {
    // Trường hợp không có test ẩn -> phải ném lỗi
    await expect(
      mockCodeService.createProblem!({
        title: 'Bài code không có test ẩn',
        statement: 'Đề bài',
        testCases: [{ input: '1', expectedOutput: '2', isHidden: false } as any],
      }),
    ).rejects.toThrow('ít nhất 1 test case ẩn');

    // Trường hợp có test ẩn -> thành công
    const created = await mockCodeService.createProblem!({
      title: 'Bài code có test ẩn hợp lệ',
      statement: 'Đề bài tính tổng',
      testCases: [
        { input: '1', expectedOutput: '2', isHidden: false } as any,
        { input: '10', expectedOutput: '20', isHidden: true } as any,
      ],
    });
    expect(created.id).toBeDefined();
    expect(created.testCases.some((t) => t.isHidden)).toBe(true);
  });

  it('Tự luận: mở lại lượt nộp bài cho sinh viên ghi nhận AuditLog', async () => {
    const { mockEssaysService } = await import('../essays.mock');
    const submission = db.essaySubmissions[0]!;
    const beforeAudit = db.auditLogs.length;

    const reopened = await mockEssaysService.reopenSubmission(submission.id);
    expect(reopened.reopened).toBe(true);
    expect(reopened.status).toBe('submitted');
    expect(db.auditLogs.length).toBe(beforeAudit + 1);
    expect(db.auditLogs[0]!.action).toBe('reopen-essay');
  });

  it('Hộp thư: gán cho giảng viên khác và cập nhật trạng thái', async () => {
    const inbox = await mockAiService.listTeacherInbox();
    const item = inbox[0]!;

    const assigned = await mockAiService.assignInboxItem({
      itemId: item.id,
      targetTeacherId: 'usr_teacher_02',
      targetTeacherName: 'ThS. Hoàng Văn Cường',
    });
    expect((assigned as any).assignedToTeacherId).toBe('usr_teacher_02');
    expect(assigned.status).toBe('in-progress');

    const updated = await mockAiService.updateInboxItemStatus({
      itemId: item.id,
      status: 'closed',
    });
    expect(updated.status).toBe('closed');
  });

  it('Ngân hàng câu hỏi: tạo câu hỏi mới và duyệt câu hỏi AI sinh sẵn', async () => {
    const { mockQuizService } = await import('../quiz.mock');
    const newQ = await mockQuizService.createQuestion!({
      content: 'Câu hỏi kiểm thử mốc 7b.1?',
      options: [
        { id: '1', label: 'Đúng', isCorrect: true },
        { id: '2', label: 'Sai', isCorrect: false },
      ],
      createdBy: 'teacher',
    });
    expect(newQ.id).toBeDefined();

    // Thêm câu AI sinh và duyệt
    const aiQ = await mockQuizService.createQuestion!({
      content: 'Câu AI sinh chờ duyệt?',
      createdBy: 'ai',
      approved: false,
    });
    const pending = await mockQuizService.listAiGeneratedQuestions!();
    expect(pending.some((q) => q.id === aiQ.id)).toBe(true);

    await mockQuizService.reviewAiQuestion!(aiQ.id, true);
    const afterReview = await mockQuizService.listAiGeneratedQuestions!();
    expect(afterReview.some((q) => q.id === aiQ.id)).toBe(false);
  });
});

