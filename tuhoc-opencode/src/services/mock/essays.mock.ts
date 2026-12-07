import { ESSAY } from '@/lib/constants';
import { runEssayPrecheck } from '@/lib/essay-precheck';
import { createId, hashCode } from '@/lib/id';
import { can } from '@/lib/permissions';
import { classFromStudentCode } from '@/lib/school';
import type {
  CreateEssayAssignmentPayload,
  Essay,
  EssayAiFeedback,
  EssayAttachment,
  EssayFilters,
  EssayListItem,
  EssayPrecheckResult,
  EssayReviewItem,
  EssaySubmission,
  EssaySubmissionStatus,
  GradeEssayPayload,
  ID,
  RequestEssayFeedbackPayload,
  RubricCriterion,
  RubricScore,
  SaveEssayDraftPayload,
  SubmitEssayPayload,
  UserRole,
} from '@/types';
import { emitLearningEvent } from '../learning-events.service';
import { appendAuditLog } from '@/lib/audit-log';
import { validateRubricCriteria } from '@/lib/rubric';
import type { EssayDraftResult, EssayService } from '../essays.service';
import { currentAiQuotaRemaining, spendAiCredits } from './ai.mock';
import { db } from './db';
import { findMockEssay, mockEssayPeers } from './data/essays';
import { ensureLearningHydrated, persistLearning } from './learning-store';
import { MOCK_LATENCY, matchKeyword, mockDelay, seeded } from './mock-utils';

/**
 * **Dịch vụ bài tự luận (chế độ mock)** — mốc 5, mục 5.
 *
 * - `precheck` chạy `lib/essay-precheck.ts` thuần: **miễn phí**, không trừ lượt AI.
 * - `requestAiFeedback` là chỗ DUY NHẤT tốn lượt AI ở mục này: trừ thật qua
 *   `spendAiCredits` (cùng nguồn quota của mốc 3). Bản demo chấm **tất định** dựa
 *   trên kết quả tự kiểm tra nên kết quả lặp lại được (không có LLM thật).
 * - Điểm AI luôn bị dán nhãn "Điểm tham khảo do AI"; điểm chính thức chỉ do giảng
 *   viên chốt trong `grade`.
 */

/* =============================== TIỆN ÍCH NỘI BỘ =============================== */

function currentUserId(): ID {
  return db.currentUserId;
}

function currentUser() {
  return db.users.find((user) => user.id === db.currentUserId);
}

function currentRole(): UserRole | undefined {
  return currentUser()?.role as UserRole | undefined;
}

function requireGradingPermission(): void {
  if (!can(currentRole(), 'practice:essay-grade')) {
    throw new Error('Bạn không có quyền duyệt và chấm bài tự luận.');
  }
}

function assignmentOrThrow(assignmentId: ID) {
  const essay = findMockEssay(assignmentId) ?? db.essays.find((item) => item.id === assignmentId);
  if (!essay) throw new Error('Không tìm thấy đề bài tự luận.');
  return essay;
}

function mySubmissions(assignmentId: ID): EssaySubmission[] {
  return db.essaySubmissions
    .filter((submission) => submission.assignmentId === assignmentId && submission.userId === currentUserId())
    .sort((a, b) => b.version - a.version);
}

function precheckOf(assignmentId: ID, content: string): EssayPrecheckResult {
  const essay = assignmentOrThrow(assignmentId);
  return runEssayPrecheck({
    content,
    wordLimitMin: essay.wordLimitMin,
    wordLimitMax: essay.wordLimitMax,
    requiredKeywords: essay.requiredKeywords,
    requiredSections: essay.requiredSections,
    minReferences: essay.minReferences,
    maxScore: essay.maxScore,
  });
}

function resolveAttachments(attachmentIds: ID[] | undefined): EssayAttachment[] {
  if (!attachmentIds || attachmentIds.length === 0) return [];
  return attachmentIds
    .map((id) => db.essayAttachments.find((attachment) => attachment.id === id))
    .filter((attachment): attachment is EssayAttachment => Boolean(attachment));
}

/* ============================== CHẤM TỰ LUẬN BẰNG AI ============================== */

/**
 * Chấm **tham khảo** theo rubric một cách tất định: điểm tự kiểm tra quyết định
 * "giỏi hay chưa", sau đó dao động nhỏ theo từng tiêu chí để trông tự nhiên và
 * **lặp lại được** (cùng bài ⇒ cùng điểm).
 */
function buildAiFeedback(submission: EssaySubmission, precheck: EssayPrecheckResult, billed: boolean, quotaRemaining: number): EssayAiFeedback {
  const essay = assignmentOrThrow(submission.assignmentId);
  const random = seeded(Number.parseInt(hashCode(`${submission.assignmentId}:${submission.version}`), 36) % 10_000);
  const baseline = 0.45 + 0.5 * (precheck.score / 100);

  const rubricScores: RubricScore[] = essay.rubric.map((criterion, index) => {
    const jitter = (index % 3) * 0.04 + random.next() * 0.05;
    const ratio = Math.max(0, Math.min(1, baseline + (index % 2 === 0 ? jitter : -jitter)));
    const points = Math.round(criterion.maxPoints * ratio * 10) / 10;
    const weakCheck = precheck.checks.find((check) => !check.passed);
    return {
      criterionId: criterion.id,
      points,
      aiSuggestedPoints: points,
      comment:
        weakCheck && index === precheck.checks.findIndex((check) => !check.passed)
          ? `Cần bổ sung: ${weakCheck.label.toLowerCase()}.`
          : `Đáp ứng ${criterion.name.toLowerCase()}; có thể làm rõ thêm dẫn chứng.`,
    };
  });

  const overallScore = Math.round(rubricScores.reduce((sum, score) => sum + score.points, 0) * 10) / 10;
  const passed = precheck.checks.filter((check) => check.passed);
  const failed = precheck.checks.filter((check) => !check.passed);

  const feedback: EssayAiFeedback = {
    id: createId('essay-feedback'),
    submissionId: submission.id,
    summary:
      failed.length === 0
        ? 'Bài làm đáp ứng đầy đủ các tiêu chí tự kiểm tra. Hãy rà soát lại lập luận để tăng tính thuyết phục.'
        : `Bài làm còn ${failed.length} tiêu chí cần bổ sung: ${failed.map((check) => check.label.toLowerCase()).join('; ')}.`,
    strengths: passed.slice(0, 3).map((check) => check.detail),
    improvements: failed.slice(0, 3).map((check) => check.detail),
    rubricScores,
    overallScore,
    suggestions: essay.materials.slice(0, 2).map((material) => ({
      title: material.title,
      detail: `Đọc lại "${material.title}" và bổ sung dẫn chứng cho các tiêu chí chưa đạt.`,
      documentId: material.documentId,
    })),
    plagiarismRisk: Math.round((0.04 + random.next() * 0.08) * 100) / 100,
    fromCache: false,
    tokensUsed: 640 + random.int(0, 400),
    billed,
    /* Hết lượt ⇒ vẫn trả về phần tham khảo miễn phí và nói rõ lý do */
    outOfQuota: !billed,
    quotaRemaining,
    createdAt: new Date().toISOString(),
  };
  return feedback;
}

/* ================================ DANH SÁCH ĐỀ ================================ */

function progressStatusOf(submissions: EssaySubmission[]): EssayListItem['progressStatus'] {
  if (submissions.length === 0) return 'not-submitted';
  const latest = submissions[0]!;
  return latest.status === 'graded' ? 'graded' : 'submitted';
}

function toListItem(assignmentId: ID): EssayListItem {
  const essay = assignmentOrThrow(assignmentId);
  const submissions = mySubmissions(assignmentId);
  const latest = submissions[0];
  const graded = latest?.status === 'graded' ? latest : undefined;
  const daysLeft = Math.ceil((new Date(essay.dueDate).getTime() - Date.now()) / 86_400_000);

  return {
    ...essay,
    submissionCount: submissions.length,
    latestSubmissionId: latest?.id,
    latestStatus: latest?.status,
    progressStatus: progressStatusOf(submissions),
    score: graded?.score,
    isOverdue: daysLeft < 0,
    daysLeft,
    /* Mốc 7b.1: trường hiển thị cho cổng giảng viên */
    promptSnippet: essay.description.slice(0, 160),
    deadline: essay.dueDate,
    rubricCriteriaCount: essay.rubric.length,
  };
}

async function listAssignments(filters: EssayFilters = {}): Promise<EssayListItem[]> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  let items = db.essays.map((essay) => toListItem(essay.id));

  if (filters.courseId && filters.courseId !== 'all') {
    items = items.filter((item) => item.courseId === filters.courseId);
  }
  if (filters.status && filters.status !== 'all') {
    items = items.filter((item) => item.progressStatus === filters.status);
  }
  if (filters.search) {
    items = items.filter((item) => matchKeyword(`${item.title} ${item.courseName}`, filters.search));
  }

  switch (filters.sortBy) {
    case 'recent':
      return items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    case 'score':
      return items.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    default:
      return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }
}

async function getAssignment(assignmentId: ID) {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  return findMockEssay(assignmentId) ?? null;
}

async function getMySubmission(assignmentId: ID): Promise<EssaySubmission | null> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  return mySubmissions(assignmentId)[0] ?? null;
}

async function listMySubmissions(assignmentId: ID): Promise<EssaySubmission[]> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  return mySubmissions(assignmentId);
}

async function getSubmission(submissionId: ID): Promise<EssaySubmission | null> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  return db.essaySubmissions.find((submission) => submission.id === submissionId) ?? null;
}

/* ================================== BẢN NHÁP ================================== */

function draftResult(assignmentId: ID): EssayDraftResult {
  const draft = db.essayDrafts[assignmentId];
  return {
    assignmentId,
    content: draft?.content ?? '',
    attachmentIds: draft?.attachmentIds ?? [],
    wordCount: (draft?.content ?? '').trim() ? (draft?.content ?? '').trim().split(/\s+/).length : 0,
    updatedAt: draft?.updatedAt ?? new Date(0).toISOString(),
  };
}

async function getDraft(assignmentId: ID): Promise<EssayDraftResult | null> {
  ensureLearningHydrated();
  return db.essayDrafts[assignmentId] ? draftResult(assignmentId) : null;
}

async function saveDraft(payload: SaveEssayDraftPayload): Promise<EssayDraftResult> {
  ensureLearningHydrated();
  db.essayDrafts = {
    ...db.essayDrafts,
    [payload.assignmentId]: {
      assignmentId: payload.assignmentId,
      content: payload.content,
      attachmentIds: payload.attachmentIds ?? [],
      updatedAt: new Date().toISOString(),
    },
  };
  persistLearning();
  return draftResult(payload.assignmentId);
}

async function clearDraft(assignmentId: ID): Promise<void> {
  ensureLearningHydrated();
  const next = { ...db.essayDrafts };
  delete next[assignmentId];
  db.essayDrafts = next;
  persistLearning();
}

/* ============================== TỆP ĐÍNH KÈM ============================== */

async function uploadAttachment(
  assignmentId: ID,
  file: { name: string; sizeKb: number },
): Promise<EssayAttachment> {
  await mockDelay(MOCK_LATENCY.fast);
  assignmentOrThrow(assignmentId);
  ensureLearningHydrated();

  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!(ESSAY.attachmentExtensions as readonly string[]).includes(extension)) {
    throw new Error(`Chỉ chấp nhận tệp ${ESSAY.attachmentExtensions.join(', ')}.`);
  }
  if (file.sizeKb > ESSAY.maxAttachmentMb * 1024) {
    throw new Error(`Tệp vượt quá ${ESSAY.maxAttachmentMb}MB.`);
  }

  const attachment: EssayAttachment = {
    id: createId('att'),
    name: file.name,
    sizeKb: file.sizeKb,
    kind: extension === '.pdf' ? 'pdf' : 'docx',
    /* Bản demo không tải tệp thật lên máy chủ; URL tạm để UI hiển thị liên kết */
    url: `/sample/${encodeURIComponent(file.name)}`,
    uploadedAt: new Date().toISOString(),
  };
  db.essayAttachments = [...db.essayAttachments, attachment];
  persistLearning();
  return attachment;
}

async function listAttachments(attachmentIds: ID[]): Promise<EssayAttachment[]> {
  ensureLearningHydrated();
  return resolveAttachments(attachmentIds);
}

/* ================================ TỰ KIỂM TRA ================================ */

async function precheck(assignmentId: ID, content: string): Promise<EssayPrecheckResult> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  const essay = assignmentOrThrow(assignmentId);
  const result = precheckOf(assignmentId, content);

  await emitLearningEvent({
    type: 'essay-precheck',
    courseId: essay.courseId,
    conceptIds: [essay.conceptId],
    payload: { assignmentId, score: result.score, passed: result.passedCount, total: result.totalCount },
  });

  return result;
}

/* =================================== NỘP BÀI =================================== */

async function submit(payload: SubmitEssayPayload): Promise<EssaySubmission> {
  await mockDelay(MOCK_LATENCY.normal);
  ensureLearningHydrated();
  const essay = assignmentOrThrow(payload.assignmentId);

  if (essay.status === 'closed') {
    throw new Error('Đề bài đã đóng, không thể nộp thêm.');
  }
  const previous = mySubmissions(payload.assignmentId);
  const latest = previous[0];
  if (latest && latest.status === 'graded' && !latest.reopened) {
    throw new Error('Bài đã được chốt điểm. Hãy liên hệ giảng viên nếu muốn nộp lại.');
  }
  if (previous.length >= essay.maxSubmissions) {
    throw new Error(`Đã đạt số lần nộp tối đa (${essay.maxSubmissions}).`);
  }
  const words = payload.content.trim() ? payload.content.trim().split(/\s+/).length : 0;
  if (words > ESSAY.hardWordLimit) {
    throw new Error(`Bài vượt quá giới hạn cứng ${ESSAY.hardWordLimit} từ.`);
  }

  const precheckResult = precheckOf(payload.assignmentId, payload.content);
  const attachments = resolveAttachments(payload.attachmentIds);
  const version = previous.length + 1;
  const now = new Date().toISOString();

  const submission: EssaySubmission = {
    id: createId('essay-sub'),
    assignmentId: essay.id,
    assignmentTitle: essay.title,
    courseId: essay.courseId,
    courseName: essay.courseName,
    userId: currentUserId(),
    userName: currentUser()?.fullName ?? currentUserId(),
    version,
    content: payload.content,
    wordCount: words,
    attachments,
    precheck: precheckResult,
    submittedAt: now,
    updatedAt: now,
    status: 'submitted',
    maxScore: essay.maxScore,
    rubricScores: [],
    teacherAdjusted: false,
    gradeHistory: [
      {
        id: createId('essay-rev'),
        submissionId: '',
        kind: 'ai',
        rubricScores: [],
        totalScore: precheckResult.suggestedScore,
        comment: `Tự kiểm tra miễn phí: ${precheckResult.passedCount}/${precheckResult.totalCount} tiêu chí đạt.`,
        byName: 'Tự kiểm tra',
        at: now,
      },
    ],
    reopened: false,
  };
  submission.gradeHistory[0]!.submissionId = submission.id;

  db.essaySubmissions = [submission, ...db.essaySubmissions];
  await clearDraft(essay.id);

  await emitLearningEvent({
    type: 'essay-submit',
    courseId: essay.courseId,
    conceptIds: [essay.conceptId],
    payload: { assignmentId: essay.id, submissionId: submission.id, version, words },
  });
  await emitLearningEvent({
    type: 'essay-precheck',
    courseId: essay.courseId,
    conceptIds: [essay.conceptId],
    payload: { assignmentId: essay.id, score: precheckResult.score, passed: precheckResult.passedCount, total: precheckResult.totalCount },
  });

  if (!payload.requestAiFeedback) {
    persistLearning();
    return submission;
  }

  const feedback = await requestAiFeedback({ submissionId: submission.id, confirmCost: true });
  return { ...submission, aiFeedback: feedback, status: feedback.billed ? 'ai-graded' : 'submitted' };
}

/* ============================== PHẢN HỒI AI ============================== */

async function requestAiFeedback(payload: RequestEssayFeedbackPayload): Promise<EssayAiFeedback> {
  await mockDelay(MOCK_LATENCY.slow);
  ensureLearningHydrated();
  const submission = db.essaySubmissions.find((item) => item.id === payload.submissionId);
  if (!submission) throw new Error('Không tìm thấy bài nộp.');
  const essay = assignmentOrThrow(submission.assignmentId);

  if (!essay.allowAiFeedback) {
    throw new Error('Đề bài này không cho phép dùng phản hồi AI.');
  }
  /* Đã có phản hồi ⇒ dùng lại miễn phí (giống cơ chế kho chung của mục 4) */
  if (submission.aiFeedback) {
    return { ...submission.aiFeedback, fromCache: true, billed: false, outOfQuota: false, quotaRemaining: currentAiQuotaRemaining() };
  }

  const precheckResult = submission.precheck ?? precheckOf(submission.assignmentId, submission.content);
  const spend = spendAiCredits(1, {
    feature: 'essay',
    modelLabel: 'alh-small-model',
    courseId: essay.courseId,
    courseName: essay.courseName,
    note: submission.content.slice(0, 200),
  });

  const feedback = buildAiFeedback(submission, precheckResult, spend.billed, spend.remaining);
  const updated: EssaySubmission = {
    ...submission,
    precheck: precheckResult,
    aiFeedback: feedback,
    status: spend.billed ? 'ai-graded' : submission.status,
    updatedAt: new Date().toISOString(),
    gradeHistory: [
      ...submission.gradeHistory,
      {
        id: createId('essay-rev'),
        submissionId: submission.id,
        kind: 'ai',
        rubricScores: feedback.rubricScores,
        totalScore: feedback.overallScore,
        comment: feedback.summary,
        byName: 'Trợ lý AI',
        at: feedback.createdAt,
      },
    ],
  };
  db.essaySubmissions = db.essaySubmissions.map((item) => (item.id === updated.id ? updated : item));
  persistLearning();

  await emitLearningEvent({
    type: 'essay-ai-feedback',
    courseId: essay.courseId,
    conceptIds: [essay.conceptId],
    payload: { assignmentId: essay.id, submissionId: submission.id, billed: spend.billed, score: feedback.overallScore },
  });

  return feedback;
}

/* ============================== HÀNG ĐỢI DUYỆT ============================== */

function studentInfo(userId: ID): { code: string; className: string } {
  const peer = mockEssayPeers.find((item) => item.id === userId);
  const code = peer?.code ?? (userId.replace(/\D/g, '') || '2300000');
  return { code, className: classFromStudentCode(code) ?? 'DH12-CNTT' };
}

async function listReviewQueue(): Promise<EssayReviewItem[]> {
  await mockDelay(MOCK_LATENCY.normal);
  ensureLearningHydrated();
  requireGradingPermission();

  return db.essaySubmissions
    .filter((submission) => submission.status !== 'draft')
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map<EssayReviewItem>((submission) => {
      const info = studentInfo(submission.userId);
      return {
        submissionId: submission.id,
        assignmentId: submission.assignmentId,
        assignmentTitle: submission.assignmentTitle,
        courseId: submission.courseId,
        courseName: submission.courseName,
        studentId: submission.userId,
        studentName: submission.userName,
        studentCode: info.code,
        className: info.className,
        version: submission.version,
        wordCount: submission.wordCount,
        submittedAt: submission.submittedAt,
        status: submission.status,
        aiScore: submission.aiFeedback?.overallScore,
        finalScore: submission.score,
        hasAttachment: submission.attachments.length > 0,
      };
    });
}

/* ================================ CHỐT ĐIỂM ================================ */

async function grade(payload: GradeEssayPayload): Promise<EssaySubmission> {
  await mockDelay(MOCK_LATENCY.normal);
  ensureLearningHydrated();
  requireGradingPermission();

  const submission = db.essaySubmissions.find((item) => item.id === payload.submissionId);
  if (!submission) throw new Error('Không tìm thấy bài nộp.');
  const essay = assignmentOrThrow(submission.assignmentId);

  const now = new Date().toISOString();
  const graderName = currentUser()?.fullName ?? 'Giảng viên';
  const aiScore = submission.aiFeedback?.overallScore;
  const totalScore = Math.max(0, Math.min(essay.maxScore, payload.finalScore));

  const updated: EssaySubmission = {
    ...submission,
    status: 'graded',
    score: totalScore,
    rubricScores: payload.rubricScores,
    overallComment: payload.overallComment,
    gradedByName: graderName,
    gradedAt: now,
    teacherAdjusted: aiScore === undefined || Math.abs(aiScore - totalScore) > 0.05,
    reopened: false,
    updatedAt: now,
    gradeHistory: [
      ...submission.gradeHistory,
      {
        id: createId('essay-rev'),
        submissionId: submission.id,
        kind: 'teacher',
        rubricScores: payload.rubricScores,
        totalScore,
        comment: payload.overallComment || 'Giảng viên chỉnh điểm theo tiêu chí.',
        byName: graderName,
        at: now,
      },
      {
        id: createId('essay-rev'),
        submissionId: submission.id,
        kind: 'final',
        rubricScores: payload.rubricScores,
        totalScore,
        comment: 'Chốt điểm chính thức.',
        byName: graderName,
        at: now,
      },
    ],
  };

  db.essaySubmissions = db.essaySubmissions.map((item) => (item.id === updated.id ? updated : item));
  persistLearning();

  await emitLearningEvent({
    type: 'essay-graded',
    courseId: essay.courseId,
    conceptIds: [essay.conceptId],
    payload: { assignmentId: essay.id, submissionId: submission.id, score: totalScore, studentId: submission.userId },
  });

  // Ghi AuditLog — chốt điểm chính thức (yêu cầu 4)
  const grader = currentUser();
  if (grader) {
    appendAuditLog(
      { id: grader.id, name: grader.fullName, role: grader.role },
      'grade-essay',
      { type: 'essay-submission', id: submission.id, label: essay.title },
      `Chốt điểm bài tự luận "${essay.title}" của ${submission.userId}: điểm ${totalScore}/${essay.maxScore}.`,
    );
  }

  return updated;
}

async function reopenSubmission(submissionId: ID): Promise<EssaySubmission> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  requireGradingPermission();

  const submission = db.essaySubmissions.find((item) => item.id === submissionId);
  if (!submission) throw new Error('Không tìm thấy bài nộp.');

  submission.reopened = true;
  submission.status = 'submitted';
  submission.updatedAt = new Date().toISOString();
  persistLearning();

  const grader = currentUser();
  if (grader) {
    appendAuditLog(
      { id: grader.id, name: grader.fullName, role: grader.role },
      'reopen-essay',
      { type: 'essay-submission', id: submission.id, label: submission.assignmentId },
      `Mở lại lượt nộp bài tự luận cho sinh viên ${submission.userId}.`,
    );
  }

  return submission;
}

/**
 * Mốc 7b.1: giảng viên tạo đề bài tự luận mới (đề + rubric + hạn nộp + giới hạn nộp lại).
 */
async function createAssignment(payload: CreateEssayAssignmentPayload): Promise<Essay> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  requireGradingPermission();

  if (!payload.title.trim()) throw new Error('Vui lòng nhập tên đề bài.');
  if (!payload.description.trim()) throw new Error('Vui lòng nhập đề bài (lời dẫn).');
  if (!payload.maxScore || payload.maxScore <= 0) throw new Error('Điểm tối đa phải lớn hơn 0.');
  if (!payload.maxSubmissions || payload.maxSubmissions < 1) throw new Error('Số lần nộp lại tối đa phải từ 1.');
  const due = new Date(payload.dueDate);
  if (Number.isNaN(due.getTime())) throw new Error('Hạn nộp không hợp lệ.');

  const course = db.courses.find((item) => item.id === payload.courseId);
  if (!course) throw new Error('Không tìm thấy môn học để gán đề.');
  const teacher = currentUser();
  const wordMin = payload.wordLimitMin ?? 300;
  const wordMax = payload.wordLimitMax ?? Math.max(wordMin + 100, 600);

  const rubricCriteria: RubricCriterion[] =
    payload.rubricCriteria && payload.rubricCriteria.length > 0
      ? payload.rubricCriteria
      /* Rubric chuẩn: trọng số 40-25-20-15 quy theo thang điểm của đề */
      : [
          { id: createId('rub_c'), name: 'Nội dung & lập luận', description: 'Giải thích đúng khái niệm, lập luận chặt chẽ.', maxPoints: Math.round(payload.maxScore * 0.4), weight: 40 },
          { id: createId('rub_c'), name: 'Cấu trúc bài viết', description: 'Có mở bài - thân bài - kết luận rõ ràng.', maxPoints: Math.round(payload.maxScore * 0.25), weight: 25 },
          { id: createId('rub_c'), name: 'Từ khoá/khái niệm bắt buộc', description: 'Dùng đúng các khái niệm trọng tâm của chương.', maxPoints: Math.round(payload.maxScore * 0.2), weight: 20 },
          { id: createId('rub_c'), name: 'Trích dẫn nguồn', description: 'Trích dẫn giáo trình/tài liệu đúng cách.', maxPoints: Math.round(payload.maxScore * 0.15), weight: 15 },
        ];

  const chapter = payload.chapterId ? db.chapters.find((item) => item.id === payload.chapterId) : undefined;

  const essay: Essay = {
    id: createId('essay'),
    title: payload.title.trim(),
    description: payload.description,
    courseId: course.id,
    courseName: course.name,
    courseShortName: course.shortName,
    chapterId: chapter?.id ?? payload.chapterId,
    chapterTitle: chapter?.title ?? payload.chapterTitle,
    conceptId: payload.conceptId ?? 'concept_general',
    rubricId: createId('rub'),
    rubric: rubricCriteria,
    wordLimitMin: wordMin,
    wordLimitMax: wordMax,
    requiredKeywords: payload.requiredKeywords ?? [],
    minReferences: payload.minReferences ?? 1,
    requiredSections: payload.requiredSections ?? ['Mở bài', 'Thân bài', 'Kết luận'],
    materials: [],
    dueDate: due.toISOString(),
    maxScore: payload.maxScore,
    allowAiFeedback: payload.allowAiFeedback ?? true,
    maxSubmissions: payload.maxSubmissions,
    status: 'open',
    createdBy: 'teacher',
    createdByName: teacher?.fullName ?? 'Giảng viên',
    publishedAt: new Date().toISOString(),
  };
  db.essays.push(essay);
  persistLearning();
  appendAuditLog(
    { id: teacher?.id ?? 'unknown', name: teacher?.fullName ?? 'Giảng viên', role: 'teacher' },
    'create-essay-assignment',
    { type: 'essay', id: essay.id, label: essay.title },
    `Giảng viên tạo đề bài tự luận mới (maxSubmissions=${payload.maxSubmissions}).`,
  );
  return essay;
}

/**
 * Mốc 7c.0: sửa rubric của đề đã tạo. Tổng trọng số bắt buộc 100%, mỗi tiêu chí
 * có điểm tối đa và mức điểm hợp lệ. Mọi thay đổi đều ghi AuditLog.
 */
async function updateRubric(payload: { assignmentId: ID; criteria: RubricCriterion[] }): Promise<Essay> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  requireGradingPermission();
  const essay = db.essays.find((item) => item.id === payload.assignmentId);
  if (!essay) throw new Error('Không tìm thấy đề bài tự luận.');

  const validation = validateRubricCriteria(payload.criteria);
  if (!validation.valid) throw new Error(validation.errors[0] ?? 'Rubric không hợp lệ.');

  const actor = currentUser();
  const before = essay.rubric.map((item) => `${item.name}:${item.weight}`).join(', ');
  essay.rubric = payload.criteria.map((criterion) => ({
    ...criterion,
    name: criterion.name.trim(),
    description: criterion.description.trim(),
  }));
  persistLearning();

  appendAuditLog(
    { id: actor?.id ?? 'unknown', name: actor?.fullName ?? 'Giảng viên', role: actor?.role ?? 'teacher' },
    'update-essay-rubric',
    { type: 'essay', id: essay.id, label: essay.title },
    `Cập nhật rubric đề "${essay.title}" (tổng trọng số ${validation.totalWeight}%). Trước: ${before}.`,
    { metadata: { criteria: essay.rubric.length, totalWeight: validation.totalWeight } },
  );
  return essay;
}

export const mockEssaysService: EssayService = {
  listAssignments,
  getAssignment,
  getMySubmission,
  listMySubmissions,
  getSubmission,
  getDraft,
  saveDraft,
  clearDraft,
  uploadAttachment,
  listAttachments,
  precheck,
  submit,
  requestAiFeedback,
  listReviewQueue,
  grade,
  reopenSubmission,
  createAssignment,
  updateRubric,
};

/** Cho unit test kiểm tra ánh xạ trạng thái hiển thị */
export { progressStatusOf as __progressStatusOf };

export type { EssaySubmissionStatus };
