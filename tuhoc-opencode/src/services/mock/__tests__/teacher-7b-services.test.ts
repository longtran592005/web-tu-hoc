import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests, mockAiService } from '../ai.mock';
import { mockDocumentsService } from '../documents.mock';
import { mockFaqEntries } from '../data/ai';
import { loadAiSharedSnapshot } from '../persistence';
import { mockQuizService } from '../quiz.mock';
import { mockKnowledgeService } from '../knowledge.mock';
import { mockEssaysService } from '../essays.mock';
import { judgeProvider } from '../../judge';
import { mockCodeService } from '../code.mock';

/**
 * Kiểm thử cổng giảng viên mốc 7b.1:
 * 1. Học liệu chính thống: gán mức bắt buộc/tham khảo + chương; đăng phiên bản mới.
 * 2. Ngân hàng câu hỏi: thống kê tỉ lệ đúng mô phỏng seed cố định phát hiện câu tệ.
 * 3. Bài tự luận: tạo đề (rubric chuẩn + hạn nộp + số lần nộp lại).
 * 4. Hộp thư: gán giảng viên khác + đổi trạng thái (mới/đang xử lý/đã trả lời).
 * 5. Bài code: JudgeProvider chấm thử bài vừa tạo (kể cả test ẩn), nhãn chấm thật/mô phỏng.
 */

describe('mốc 7b.1 · học liệu chính thống (documents.mock)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('gán mức "required" ⇒ tài liệu chính thống kèm nhãn bắt buộc; gán sai chương bị từ chối', async () => {
    const doc = db.documents[0];
    const wrongChapterId = db.chapters.find((chapter) => chapter.courseId !== doc.courseId)?.id;
    await mockDocumentsService.setOfficialMetadata({ documentId: doc.id, officialLevel: 'required' });
    expect(doc.officialLevel).toBe('required');
    expect(doc.isOfficial).toBe(true);

    if (wrongChapterId) {
      await expect(
        mockDocumentsService.setOfficialMetadata({ documentId: doc.id, chapterId: wrongChapterId }),
      ).rejects.toThrow(/không thuộc môn/i);
    }
  });

  it('gán chương đúng môn cập nhật chapterTitle + mã chương', async () => {
    const doc = db.documents[0];
    const chapter = db.chapters.find((item) => item.courseId === doc.courseId);
    if (!chapter) return;
    await mockDocumentsService.setOfficialMetadata({ documentId: doc.id, chapterId: chapter.id });
    expect(doc.chapterId).toBe(chapter.id);
    expect(doc.chapterTitle).toBe(chapter.title);
    expect(doc.chapterIndex).toBe(chapter.index);
  });

  it('đăng phiên bản mới: tăng x.y, ghi nhật ký isCurrent, bản cũ mất cờ hiện tại', async () => {
    const doc = db.documents[0];
    const [majorText, minorText] = (doc.version ?? '1.0').split('.');
    const expectedFirst = `${Number(majorText) || 1}.${(Number(minorText) || 0) + 1}`;

    const first = await mockDocumentsService.publishVersion({ documentId: doc.id, note: 'Bổ sung trang 40-52 về B+ tree' });
    expect(first.version).toBe(expectedFirst);
    expect(first.isCurrent).toBe(true);

    const second = await mockDocumentsService.publishVersion({ documentId: doc.id, note: 'Sửa chính tả chương 2' });
    const [major2, minor2] = expectedFirst.split('.');
    expect(second.version).toBe(`${major2}.${Number(minor2) + 1}`);

    const versions = await mockDocumentsService.listVersions(doc.id);
    expect(versions.length).toBe(2);
    expect(versions[0].isCurrent).toBe(true);
    expect(versions[1].isCurrent).toBe(false);
    expect(versions[0].documentId).toBe(doc.id);
    expect(doc.version).toBe(second.version);
  });

  it('upload tệp PDF: tạo tài liệu trong đúng môn, có trạng thái xử lý và xuất hiện ở danh sách', async () => {
    const courseId = db.documents[0].courseId;
    const file = new File(['%PDF-1.4 nội dung bài giảng'], 'bai-giang-moi.pdf', { type: 'application/pdf' });
    const uploaded = await mockDocumentsService.upload({
      file,
      title: 'Bài giảng mới',
      courseId,
      tagNames: [],
      difficulty: db.documents[0].difficulty,
      allowAiTraining: true,
      shareRequested: false,
    });
    expect(uploaded.title).toBe('Bài giảng mới');
    expect(uploaded.courseId).toBe(courseId);
    expect(uploaded.processing?.stage).toBeTruthy();

    const list = await mockDocumentsService.list({ courseId });
    expect(list.items.some((item) => item.id === uploaded.id)).toBe(true);
  });

  it('ghi chú phiên bản quá ngắn bị từ chối và KHÔNG tạo bản ghi', async () => {
    const doc = db.documents[0];
    await expect(mockDocumentsService.publishVersion({ documentId: doc.id, note: 'x' })).rejects.toThrow();
    expect(await mockDocumentsService.listVersions(doc.id)).toHaveLength(0);
  });

  it('summary loader ẩn/hiện được đưa ra cho cổng giảng viên (isVisibleToStudents)', async () => {
    const doc = db.documents[0];
    doc.isVisibleToStudents = false;
    const items = await mockDocumentsService.list({ courseId: doc.courseId });
    const summary = items.items.find((item) => item.id === doc.id);
    expect(summary).toBeTruthy();
    expect(summary!.isVisibleToStudents).toBe(false);
  });
});

describe('mốc 7b.1 · gán học liệu vào khái niệm (knowledge.mock)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
    db.currentUserId = 'usr_teacher_01';
  });

  it('gán/bỏ gán tài liệu khỏi khái niệm cùng môn; sinh viên bị từ chối', async () => {
    const doc = db.documents[0];
    const concepts = await mockKnowledgeService.listConcepts(doc.courseId);
    expect(concepts.length).toBeGreaterThan(1);

    const [first, second] = concepts;
    await mockKnowledgeService.setDocumentConcepts!({ documentId: doc.id, conceptIds: [first.id] });

    const after = await mockKnowledgeService.listConcepts(doc.courseId);
    expect(after.find((concept) => concept.id === first.id)!.documentIds).toContain(doc.id);
    expect(after.find((concept) => concept.id === second.id)!.documentIds).not.toContain(doc.id);

    db.currentUserId = 'usr_student_01';
    await expect(
      mockKnowledgeService.setDocumentConcepts!({ documentId: doc.id, conceptIds: [second.id] }),
    ).rejects.toThrow(/Chỉ giảng viên\/admin/);
  });
});

describe('mốc 7b.1 · thống kê chất lượng câu hỏi (quiz.mock)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
  });

  it('mỗi câu có đúng 1 thống kê; tỉ lệ đúng 0-100; dữ liệu dán nhãn MÔ PHỎNG — SEED CỐ ĐỊNH', async () => {
    const report = await mockQuizService.getQuestionQualityStats!();
    const questionIds = new Set(db.questions.map((question) => question.id));
    const statIds = new Set(report.items.map((item) => item.questionId));
    expect(statIds.size).toBe(report.items.length);
    report.items.forEach((item) => {
      expect(questionIds.has(item.questionId)).toBe(true);
      expect(item.attempts).toBeGreaterThanOrEqual(4);
      expect(item.correctCount).toBeLessThanOrEqual(item.attempts);
      expect(item.correctPercent).toBeGreaterThanOrEqual(0);
      expect(item.correctPercent).toBeLessThanOrEqual(100);
      expect(item.dataSource).toBe('simulated');
    });
    expect(report.simulatedNote).toContain('MÔ PHỎNG');
    expect(report.simulatedNote).toContain('SEED CỐ ĐỊNH');
  });

  it('seed cố định: gọi 2 lần cho cùng bộ kết quả (không đổi khi reset db)', async () => {
    const first = await mockQuizService.getQuestionQualityStats!();
    const second = await mockQuizService.getQuestionQualityStats!();
    expect(first.items.map((item) => `${item.questionId}:${item.attempts}:${item.correctPercent}`)).toEqual(
      second.items.map((item) => `${item.questionId}:${item.attempts}:${item.correctPercent}`),
    );
  });

  it('thước đo "câu tệ": chỉ gắn cờ khi attempts >= 8 và correctPercent < 35; too-easy khi > 95%', async () => {
    const items = (await mockQuizService.getQuestionQualityStats!()).items;
    items.forEach((item) => {
      if (item.suspectedBad) {
        expect(item.attempts).toBeGreaterThanOrEqual(8);
        expect(item.correctPercent).toBeLessThan(35);
      }
      if (item.suspicion === 'too-easy') {
        expect(item.correctPercent).toBeGreaterThan(95);
      }
      if (item.attempts < 8) {
        expect(item.suspectedBad).toBe(false);
      }
    });
    /* Câu nghi ngờ tệ phải đứng đầu danh sách khi có */
    const firstBad = items.findIndex((item) => item.suspectedBad);
    if (firstBad >= 0) {
      expect(items[firstBad].correctPercent).toBeLessThanOrEqual(items[items.length - 1].correctPercent);
    }
  });
});

describe('mốc 7b.1 · tạo đề bài tự luận (essays.mock)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
    db.currentUserId = 'usr_teacher_01';
  });

  it('tạo đề chuẩn: rubric 4 tiêu chí (trọng số 40-25-20-15), hạn nộp, số lần nộp lại, status open', async () => {
    const course = db.courses[0];
    const due = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const essay = await mockEssaysService.createAssignment({
      title: 'So sánh tiến trình và luồng trong hệ điều hành',
      description: 'Trình bày khác biệt giữa tiến trình và luồng; cho ví dụ thực tế dùng trong OS.',
      courseId: course.id,
      maxScore: 10,
      maxSubmissions: 2,
      dueDate: due,
    });
    expect(essay.status).toBe('open');
    expect(essay.createdBy).toBe('teacher');
    expect(essay.maxSubmissions).toBe(2);
    expect(new Date(essay.dueDate).toISOString()).toBe(new Date(due).toISOString());
    expect(essay.rubric.length).toBe(4);
    expect(essay.rubric.map((criterion) => criterion.weight)).toEqual([40, 25, 20, 15]);
    const expected = essay.rubric.map((criterion) => Math.round(10 * (criterion.weight / 100)));
    expect(essay.rubric.map((criterion) => criterion.maxPoints)).toEqual(expected);

    const list = await mockEssaysService.listAssignments({});
    const item = list.find((entry) => entry.id === essay.id);
    expect(item).toBeTruthy();
    expect(item!.deadline).toBe(essay.dueDate);
    expect(item!.rubricCriteriaCount).toBe(4);
    expect(item!.promptSnippet!.length).toBeGreaterThan(0);
  });

  it('từ chối dữ liệu không hợp lệ: thiếu tên / điểm <= 0 / số lần nộp < 1', async () => {
    const course = db.courses[0];
    const due = new Date(Date.now() + 86_400_000).toISOString();
    await expect(
      mockEssaysService.createAssignment({ title: '   ', description: 'x', courseId: course.id, maxScore: 10, maxSubmissions: 3, dueDate: due }),
    ).rejects.toThrow(/tên đề bài/);
    await expect(
      mockEssaysService.createAssignment({ title: 'A', description: 'x', courseId: course.id, maxScore: 0, maxSubmissions: 3, dueDate: due }),
    ).rejects.toThrow(/lớn hơn 0/);
    await expect(
      mockEssaysService.createAssignment({ title: 'A', description: 'x', courseId: course.id, maxScore: 10, maxSubmissions: 0, dueDate: due }),
    ).rejects.toThrow(/từ 1/);
  });

  it('sinh viên KHÔNG được tạo đề (quyền chấm là của giảng viên)', async () => {
    db.currentUserId = 'usr_student_01';
    const course = db.courses[0];
    const due = new Date(Date.now() + 86_400_000).toISOString();
    const before = db.essays.length;
    await expect(
      mockEssaysService.createAssignment({ title: 'Test SV', description: 'x', courseId: course.id, maxScore: 10, maxSubmissions: 3, dueDate: due }),
    ).rejects.toThrow(/quyền/);
    expect(db.essays.length).toBe(before);
  });
});

describe('mốc 7b.1 · hộp thư: gán giảng viên khác + trạng thái xử lý (ai.mock)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
    db.currentUserId = 'usr_teacher_01';
  });

  it('gán cho giảng viên khác đặt trạng thái "in-progress" + ghi tên người phụ trách', async () => {
    const item = await mockAiService.listTeacherInbox();
    const target = item.find((entry) => entry.status === 'new');
    const updated = await mockAiService.assignInboxItem({ itemId: target!.id, targetTeacherId: 'usr_teacher_02', targetTeacherName: 'TS. Nhung' });
    expect(updated.status).toBe('in-progress');
    expect(updated.assignedToTeacherId).toBe('usr_teacher_02');
    expect(updated.assignedToTeacherName).toBe('TS. Nhung');

    const filtered = await mockAiService.listTeacherInbox({ status: 'in-progress' });
    expect(filtered.some((entry) => entry.id === target!.id)).toBe(true);
  });

  it('đổi trạng thái qua tông "mới → đang xử lý → đã trả lời → đóng"', async () => {
    const items = await mockAiService.listTeacherInbox();
    const target = items[0];
    await mockAiService.updateInboxItemStatus({ itemId: target.id, status: 'in-progress' });
    expect(db.teacherInbox.find((entry) => entry.id === target.id)?.status).toBe('in-progress');
    const answered = await mockAiService.answerInboxItem({ itemId: target.id, answer: 'Đáp án tham khảo', saveToFaq: false });
    expect(answered.status).toBe('answered');
    expect(answered.answer).toBe('Đáp án tham khảo');
    const closed = await mockAiService.updateInboxItemStatus({ itemId: target.id, status: 'closed' });
    expect(closed.status).toBe('closed');
  });

  it('lưu vào FAQ ghi kho DÙNG CHUNG: tải lại trang vẫn còn FAQ + trạng thái hộp thư', async () => {
    const items = await mockAiService.listTeacherInbox();
    const target = items[0];
    const answered = await mockAiService.answerInboxItem({
      itemId: target.id,
      answer: 'Khi xoá node cuối phải cập nhật cả head và tail.',
      saveToFaq: true,
    });
    expect(answered.promoteToFaq).toBe(true);

    /* Kho dùng chung phải được ghi ngay (localStorage) — không chỉ nằm trong RAM */
    const shared = loadAiSharedSnapshot();
    expect(shared?.faqEntries.some((entry) => entry.id === `faq_inbox_${target.id}`)).toBe(true);
    expect(shared?.teacherInbox.find((entry) => entry.id === target.id)?.status).toBe('promoted-to-faq');
    /* Thông báo cho đúng sinh viên đã gửi câu hỏi */
    const notification = db.notifications.find((entry) => entry.id === `noti_faq_${target.id}`);
    expect(notification?.userId).toBe(target.studentId);
    expect(notification?.href).toBe('/advisor');

    /* Mô phỏng tải lại trang: xoá FAQ trong RAM rồi nạp lại từ kho bền */
    mockFaqEntries.length = 0;
    __resetHydrationForTests();
    const faqAfterReload = await mockAiService.getFaqEntries();
    expect(faqAfterReload.some((entry) => entry.id === `faq_inbox_${target.id}`)).toBe(true);
  });
});

describe('mốc 7b.1 · bài code: JudgeProvider chấm thử bài giảng viên vừa tạo', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
    db.currentUserId = 'usr_teacher_01';
  });

  it('tạo bài mới (có test ẩn) → judgeProvider.submit chấm lời giải đúng đạt 100%; nhãn có "mô phỏng"', async () => {
    const created = await mockCodeService.createProblem!({
      title: 'Bài thử nghiệm JudgeProvider',
      languages: ['c'],
      statement: 'Nhập hai số, in tổng.',
      testCases: [
        { id: 'tc_v_0', problemId: 'runtime', index: 0, input: '1 2\n', expectedOutput: '3', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        { id: 'tc_v_1', problemId: 'runtime', index: 1, input: '100 200\n', expectedOutput: '300', isHidden: true, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
      ],
      solutionCode: [{ language: 'c', code: '#include <stdio.h>\nint main(){int a,b; scanf("%d %d",&a,&b); printf("%d\\n", a+b); return 0;}' }],
    });
    const CODE = '#include <stdio.h>\nint main(){int a,b; scanf("%d %d",&a,&b); printf("%d\\n", a+b); return 0;}';
    const result = await judgeProvider.submit({ problemId: created.id, language: 'c', code: CODE, mode: 'submit' });
    expect(result.totalCount).toBe(2);
    expect(result.passedCount).toBe(result.totalCount);
    /* Nhãn nguồn chấm bài: nhóm C trong bản demo là "chấm mô phỏng" */
    expect(result.simulated).toBe(true);
  });

  it('bài KHÔNG có test ẩn bị từ chối ngay từ tầng mock (quy tắc chất lượng)', async () => {
    await expect(
      mockCodeService.createProblem!({
        title: 'Bài lỗi: không test ẩn',
        languages: ['c'],
        testCases: [
          { id: 'tc_n_0', problemId: 'runtime', index: 0, input: 'a', expectedOutput: 'b', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        ],
      }),
    ).rejects.toThrow(/test case ẩn/i);
  });

  it('sửa bài: cập nhật nội dung + test, từ chối nếu bỏ hết test ẩn; xoá bài chạy sau xác nhận', async () => {
    const created = await mockCodeService.createProblem!({
      title: 'Bài sửa được',
      languages: ['c'],
      statement: 'Đề cũ',
      testCases: [
        { id: 'tc_e_0', problemId: 'runtime', index: 0, input: '1', expectedOutput: '1', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        { id: 'tc_e_1', problemId: 'runtime', index: 1, input: '2', expectedOutput: '2', isHidden: true, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
      ],
    });

    const updated = await mockCodeService.updateProblem!(created.id, {
      title: 'Bài đã sửa',
      statement: 'Đề mới',
      testCases: [
        { id: 'tc_e_0', problemId: 'runtime', index: 0, input: '3', expectedOutput: '3', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        { id: 'tc_e_1', problemId: 'runtime', index: 1, input: '4', expectedOutput: '4', isHidden: true, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
      ],
    });
    expect(updated.title).toBe('Bài đã sửa');
    expect(updated.testCases?.length).toBe(2);

    await expect(
      mockCodeService.updateProblem!(created.id, {
        testCases: [
          { id: 'tc_e_0', problemId: 'runtime', index: 0, input: '3', expectedOutput: '3', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        ],
      }),
    ).rejects.toThrow(/test case ẩn/i);

    await mockCodeService.removeProblem!(created.id);
    await expect(mockCodeService.getProblemForTeacher!(created.id)).rejects.toThrow(/Không tìm thấy/);
  });

  it('bài code mới của giảng viên vẫn bị lược test ẩn và lời giải khi sinh viên xem', async () => {
    // Giảng viên tạo bài có test công khai và test ẩn
    const created = await mockCodeService.createProblem!({
      title: 'Bài kiểm thử bảo mật test ẩn',
      languages: ['c'],
      statement: 'Tìm số lớn nhất.',
      testCases: [
        { id: 'tc_sec_pub', problemId: 'runtime', index: 0, input: '1 2', expectedOutput: '2', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        { id: 'tc_sec_hid', problemId: 'runtime', index: 1, input: '99 100', expectedOutput: '100', isHidden: true, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
      ],
      solutionCode: [{ language: 'c', code: 'int max(int a, int b) { return a > b ? a : b; }' }],
    });

    // Giảng viên xem chi tiết: thấy đủ 2 test (kể cả test ẩn) và thấy lời giải
    db.currentUserId = 'usr_teacher_01';
    const teacherView = await mockCodeService.getProblem(created.id);
    expect(teacherView.testCases.length).toBe(2);
    expect(teacherView.testCases.some((tc) => tc.isHidden)).toBe(true);
    expect(teacherView.solutionCode.length).toBeGreaterThan(0);

    // Chuyển sang sinh viên: chỉ thấy 1 test công khai, KHÔNG có test ẩn nào, solutionCode rỗng
    db.currentUserId = 'usr_student_01';
    const studentView = await mockCodeService.getProblem(created.id);
    expect(studentView.testCases.length).toBe(1);
    expect(studentView.testCases.some((tc) => tc.isHidden)).toBe(false);
    expect(studentView.solutionCode).toHaveLength(0);
    expect(studentView.solutionApproach).toBe('');
  });
});

describe('mốc 7c.0 · kiểm tra đầy đủ AuditLog cho 5 nghiệp vụ giảng viên', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockDb();
    __resetHydrationForTests();
    db.currentUserId = 'usr_teacher_01';
  });

  it('xác nhận AuditLog ghi nhận đúng cho cả 5 sự kiện', async () => {
    // 1. Đăng phiên bản học liệu
    const doc = db.documents[0];
    await mockDocumentsService.publishVersion({ documentId: doc.id, note: 'Kiểm toán phiên bản' });
    expect(db.auditLogs.some((log) => log.action === 'publish-document-version')).toBe(true);

    // 2. Gán khái niệm
    const concepts = await mockKnowledgeService.listConcepts(doc.courseId);
    await mockKnowledgeService.setDocumentConcepts!({ documentId: doc.id, conceptIds: [concepts[0].id] });
    expect(db.auditLogs.some((log) => log.action === 'assign-document-concepts')).toBe(true);

    // 3. Sửa bài code
    const createdProb = await mockCodeService.createProblem!({
      title: 'Bài Audit',
      testCases: [
        { id: 'tc1', problemId: 'audit', index: 0, input: 'a', expectedOutput: 'a', isHidden: false, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
        { id: 'tc2', problemId: 'audit', index: 1, input: 'b', expectedOutput: 'b', isHidden: true, weight: 1, timeLimitMs: 4000, memoryLimitMb: 256 },
      ],
    });
    await mockCodeService.updateProblem!(createdProb.id, { title: 'Bài Audit Sửa' });
    expect(db.auditLogs.some((log) => log.action === 'update-code-problem')).toBe(true);

    // 4. Tạo đề tự luận
    const essay = await mockEssaysService.createAssignment({
      title: 'Đề tự luận kiểm toán',
      description: 'Mô tả',
      courseId: doc.courseId,
      maxScore: 10,
      maxSubmissions: 2,
      dueDate: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(db.auditLogs.some((log) => log.action === 'create-essay-assignment')).toBe(true);

    // 5. Gán & Đổi trạng thái hộp thư
    const inboxItems = await mockAiService.listTeacherInbox();
    const inboxItem = inboxItems[0];
    await mockAiService.assignInboxItem({ itemId: inboxItem.id, targetTeacherId: 'usr_teacher_02', targetTeacherName: 'TS. Nhung' });
    expect(db.auditLogs.some((log) => log.action === 'assign-inbox-item')).toBe(true);

    await mockAiService.updateInboxItemStatus({ itemId: inboxItem.id, status: 'closed' });
    expect(db.auditLogs.some((log) => log.action === 'update-inbox-status')).toBe(true);
  });
});

