import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests, currentAiQuotaRemaining } from '../ai.mock';
import { __resetLearningHydrationForTests } from '../learning-store';
import { mockEssaysService, __progressStatusOf } from '../essays.mock';
import type { RubricScore } from '@/types';

/**
 * Kiểm thử **tầng mock của mốc 5 – tự luận** (mục 5).
 *
 * Nguyên tắc quan trọng nhất: **tự kiểm tra MIỄN PHÍ**, chỉ "Nhận phản hồi AI theo
 * rubric" mới trừ 1 lượt AI thật; điểm AI luôn là "điểm tham khảo" còn điểm chính
 * thức do giảng viên chốt.
 */

const STUDENT = 'usr_student_01';
const TEACHER = 'usr_teacher_01';
const ASSIGNMENT = 'ess_net_01';

/** Bài làm đủ dài, đủ từ khoá và có nguồn tham khảo */
function longEssay(): string {
  const filler = new Array(30)
    .fill('Mô hình OSI và TCP/IP mô tả cách dữ liệu đi qua các tầng của hệ thống mạng máy tính.')
    .join(' ');
  return [
    'Mở bài: mô hình OSI và TCP/IP là hai mô hình tham chiếu quan trọng trong mạng máy tính.',
    `Thân bài: OSI chia thành 7 tầng, còn TCP/IP gộp lại thành 4 tầng. ${filler}`,
    'Kết luận: hai mô hình giúp chuẩn hoá giao tiếp giữa các hệ thống khác nhau.',
    'Tài liệu tham khảo: [1] Tanenbaum 2021, [2] (Nguyễn, 2023).',
  ].join('\n');
}

beforeEach(() => {
  window.localStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
  db.currentUserId = STUDENT;
});

async function submitOnce(content = longEssay()) {
  return mockEssaysService.submit({ assignmentId: ASSIGNMENT, content, requestAiFeedback: false });
}

/* ================================ DANH SÁCH ================================ */

describe('essays.mock · danh sách đề tự luận', () => {
  it('liệt kê đủ đề kèm trạng thái "chưa nộp" của sinh viên', async () => {
    const items = await mockEssaysService.listAssignments();
    expect(items.length).toBe(5);
    expect(items.every((item) => item.progressStatus === 'not-submitted')).toBe(true);
    expect(items.every((item) => item.submissionCount === 0)).toBe(true);
    expect(items.some((item) => item.allowAiFeedback)).toBe(true);
  });

  it('lọc theo môn, trạng thái và từ khoá không dấu', async () => {
    const byCourse = await mockEssaysService.listAssignments({ courseId: 'crs_net' });
    expect(byCourse.length).toBeGreaterThan(0);
    expect(byCourse.every((item) => item.courseId === 'crs_net')).toBe(true);

    const notSubmitted = await mockEssaysService.listAssignments({ status: 'not-submitted' });
    expect(notSubmitted.length).toBe(5);

    await submitOnce();
    const submitted = await mockEssaysService.listAssignments({ status: 'submitted' });
    expect(submitted.map((item) => item.id)).toContain(ASSIGNMENT);

    const search = await mockEssaysService.listAssignments({ search: 'tcp' });
    expect(search.length).toBeGreaterThan(0);
  });

  it('sắp xếp theo hạn nộp gần nhất', async () => {
    const items = await mockEssaysService.listAssignments({ sortBy: 'due' });
    for (let index = 1; index < items.length; index += 1) {
      expect(items[index - 1]!.dueDate.localeCompare(items[index]!.dueDate)).toBeLessThanOrEqual(0);
    }
  });

  it('ánh xạ trạng thái hiển thị theo bài nộp mới nhất', () => {
    expect(__progressStatusOf([])).toBe('not-submitted');
    expect(__progressStatusOf([{ status: 'submitted' } as never])).toBe('submitted');
    expect(__progressStatusOf([{ status: 'graded' } as never])).toBe('graded');
  });
});

/* ============================ TỰ KIỂM TRA MIỄN PHÍ ============================ */

describe('essays.mock · tự kiểm tra miễn phí', () => {
  it('chạy tự kiểm tra KHÔNG trừ lượt AI', async () => {
    const before = currentAiQuotaRemaining();
    const result = await mockEssaysService.precheck(ASSIGNMENT, longEssay());
    expect(result.checks.length).toBeGreaterThan(0);
    expect(result.passedCount).toBeGreaterThan(0);
    expect(currentAiQuotaRemaining()).toBe(before);
  });

  it('nộp bài KHÔNG tự động gọi AI nếu không được yêu cầu', async () => {
    const before = currentAiQuotaRemaining();
    const submission = await mockEssaysService.submit({
      assignmentId: ASSIGNMENT,
      content: longEssay(),
      requestAiFeedback: false,
    });
    expect(submission.status).toBe('submitted');
    expect(submission.version).toBe(1);
    expect(submission.aiFeedback).toBeUndefined();
    expect(submission.precheck).toBeDefined();
    expect(currentAiQuotaRemaining()).toBe(before);
    /* Lịch sử có bản ghi "tự kiểm tra" nhưng KHÔNG phải điểm AI */
    expect(submission.gradeHistory[0]?.kind).toBe('ai');
    expect(submission.gradeHistory[0]?.byName).toBe('Tự kiểm tra');
  });
});

/* ============================== PHẢN HỒI AI ============================== */

describe('essays.mock · phản hồi AI theo rubric', () => {
  it('trừ đúng 1 lượt AI và dán nhãn điểm tham khảo', async () => {
    const submission = await submitOnce();
    const before = currentAiQuotaRemaining();
    const feedback = await mockEssaysService.requestAiFeedback({ submissionId: submission.id, confirmCost: true });

    expect(feedback.billed).toBe(true);
    expect(feedback.fromCache).toBe(false);
    expect(feedback.outOfQuota).toBe(false);
    expect(feedback.overallScore).toBeGreaterThanOrEqual(0);
    expect(feedback.overallScore).toBeLessThanOrEqual(10);
    expect(feedback.rubricScores.length).toBeGreaterThan(0);
    expect(currentAiQuotaRemaining()).toBe(before - 1);

    const stored = await mockEssaysService.getSubmission(submission.id);
    expect(stored?.status).toBe('ai-graded');
    expect(stored?.aiFeedback?.overallScore).toBe(feedback.overallScore);
  });

  it('gọi lại cùng bài ⇒ dùng lại phản hồi cũ MIỄN PHÍ', async () => {
    const submission = await submitOnce();
    await mockEssaysService.requestAiFeedback({ submissionId: submission.id, confirmCost: true });
    const afterFirst = currentAiQuotaRemaining();

    const second = await mockEssaysService.requestAiFeedback({ submissionId: submission.id, confirmCost: true });
    expect(second.fromCache).toBe(true);
    expect(second.billed).toBe(false);
    expect(currentAiQuotaRemaining()).toBe(afterFirst);
  });

  it('hết lượt ⇒ không trừ, trả về outOfQuota và vẫn giữ bài đã nộp', async () => {
    const submission = await submitOnce();
    db.aiCreditUsage = 999;
    const feedback = await mockEssaysService.requestAiFeedback({ submissionId: submission.id, confirmCost: true });
    expect(feedback.billed).toBe(false);
    expect(feedback.outOfQuota).toBe(true);
    expect(db.aiCreditUsage).toBe(999);

    const stored = await mockEssaysService.getSubmission(submission.id);
    expect(stored?.status).toBe('submitted');
    expect(stored?.aiFeedback?.outOfQuota).toBe(true);
  });

  it('từ chối khi bài nộp không tồn tại', async () => {
    await expect(
      mockEssaysService.requestAiFeedback({ submissionId: 'khong_ton_tai', confirmCost: true }),
    ).rejects.toThrow(/Không tìm thấy/i);
  });
});

/* =============================== CHỐT ĐIỂM =============================== */

describe('essays.mock · giảng viên chốt điểm', () => {
  it('sinh viên không có quyền vào hàng đợi chấm bài', async () => {
    await submitOnce();
    await expect(mockEssaysService.listReviewQueue()).rejects.toThrow(/quyền/i);
  });

  it('hàng đợi chấm bài có bài vừa nộp và cho phép chốt điểm', async () => {
    const submission = await submitOnce();
    await mockEssaysService.requestAiFeedback({ submissionId: submission.id, confirmCost: true });
    const aiScore = (await mockEssaysService.getSubmission(submission.id))?.aiFeedback?.overallScore ?? 0;

    db.currentUserId = TEACHER;
    const queue = await mockEssaysService.listReviewQueue();
    const item = queue.find((entry) => entry.submissionId === submission.id);
    expect(item).toBeDefined();
    expect(item?.studentName).toBeTruthy();
    expect(item?.className).toMatch(/^DH\d{2}-CNTT$/);
    expect(item?.aiScore).toBeCloseTo(aiScore, 4);

    const rubricScores: RubricScore[] = [
      { criterionId: 'ess_net_01_c1', points: 2.5, comment: 'Làm tốt', aiSuggestedPoints: 2.2 },
      { criterionId: 'ess_net_01_c2', points: 3, comment: 'Rõ ràng', aiSuggestedPoints: 2.8 },
      { criterionId: 'ess_net_01_c3', points: 2, comment: 'Cần ví dụ', aiSuggestedPoints: 2 },
      { criterionId: 'ess_net_01_c4', points: 2, comment: 'Đủ ý', aiSuggestedPoints: 2 },
    ];
    const graded = await mockEssaysService.grade({
      submissionId: submission.id,
      rubricScores,
      overallComment: 'Bài khá tốt, cần thêm ví dụ thực tế.',
      finalScore: 9.5,
    });
    expect(graded.status).toBe('graded');
    expect(graded.score).toBe(9.5);
    expect(graded.gradedByName).toBeTruthy();
    expect(graded.teacherAdjusted).toBe(Math.abs(aiScore - 9.5) > 0.05);
    /* Lịch sử chấm có bản ghi của giảng viên và bản ghi "chốt điểm" */
    const kinds = graded.gradeHistory.map((revision) => revision.kind);
    expect(kinds).toContain('teacher');
    expect(kinds).toContain('final');
  });

  it('kẹp điểm chốt trong thang điểm của đề', async () => {
    const submission = await submitOnce();
    db.currentUserId = TEACHER;
    const graded = await mockEssaysService.grade({
      submissionId: submission.id,
      rubricScores: [],
      overallComment: '',
      finalScore: 99,
    });
    expect(graded.score).toBe(10);
  });

  it('sinh viên thấy điểm chính thức khác điểm AI và không nộp lại được', async () => {
    const submission = await submitOnce();
    await mockEssaysService.requestAiFeedback({ submissionId: submission.id, confirmCost: true });

    db.currentUserId = TEACHER;
    await mockEssaysService.grade({ submissionId: submission.id, rubricScores: [], overallComment: 'Chốt', finalScore: 7 });

    db.currentUserId = STUDENT;
    const mine = await mockEssaysService.getMySubmission(ASSIGNMENT);
    expect(mine?.status).toBe('graded');
    expect(mine?.score).toBe(7);
    /* Điểm AI vẫn được giữ để so sánh (điểm tham khảo) */
    expect(mine?.aiFeedback?.overallScore).toBeDefined();

    const items = await mockEssaysService.listAssignments({ courseId: 'crs_net' });
    expect(items.find((item) => item.id === ASSIGNMENT)?.progressStatus).toBe('graded');

    await expect(submitOnce()).rejects.toThrow(/chốt điểm/i);
  });

  it('chặn nộp vượt số lần tối đa', async () => {
    await submitOnce();
    await submitOnce();
    await submitOnce();
    const essay = await mockEssaysService.getAssignment(ASSIGNMENT);
    expect(essay?.maxSubmissions).toBe(3);
    await expect(submitOnce()).rejects.toThrow(/số lần nộp tối đa/i);
  });

  it('chặn nộp bài vượt giới hạn cứng số từ', async () => {
    const huge = new Array(5_100).fill('từ').join(' ');
    await expect(mockEssaysService.submit({ assignmentId: ASSIGNMENT, content: huge, requestAiFeedback: false })).rejects.toThrow(
      /giới hạn cứng/i,
    );
  });
});

/* ================================ BẢN NHÁP ================================ */

describe('essays.mock · bản nháp', () => {
  it('lưu, đọc và xoá bản nháp theo đề', async () => {
    expect(await mockEssaysService.getDraft(ASSIGNMENT)).toBeNull();
    const saved = await mockEssaysService.saveDraft({ assignmentId: ASSIGNMENT, content: 'Nháp của tôi', attachmentIds: [] });
    expect(saved.content).toBe('Nháp của tôi');
    expect((await mockEssaysService.getDraft(ASSIGNMENT))?.content).toBe('Nháp của tôi');

    await mockEssaysService.clearDraft(ASSIGNMENT);
    expect(await mockEssaysService.getDraft(ASSIGNMENT)).toBeNull();
  });

  it('nộp bài sẽ xoá bản nháp của đề đó', async () => {
    await mockEssaysService.saveDraft({ assignmentId: ASSIGNMENT, content: 'Nháp', attachmentIds: [] });
    await submitOnce();
    expect(await mockEssaysService.getDraft(ASSIGNMENT)).toBeNull();
  });
});
