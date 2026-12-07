import { CODE_JUDGE } from '@/lib/constants';
import { appendAuditLog } from '@/lib/audit-log';
import { buildExplainContext, guardExplanation } from '@/lib/explain-guard';
import { canViewSolution, hintGateReason, SOLUTION_HINT_LEVEL } from '@/lib/hints';
import { createId, hashCode } from '@/lib/id';
import { cooldownRemainingMs } from '@/lib/judge';
import { vnDateKey } from '@/lib/vn-date';
import type {
  CodeErrorExplanation,
  CodeHint,
  CodeLanguage,
  CodeProblem,
  CodeProblemDetail,
  CodeProblemFilters,
  CodeSubmission,
  ExplainCodeErrorPayload,
  HintUsage,
  ID,
  JudgeRequest,
  JudgeResult,
  ProblemDraft,
  RunCodePayload,
  SubmitCodePayload,
  SubmitCodeResult,
} from '@/types';
import { judgeProvider } from '@/services/judge';
import { AppError } from '@/lib/errors';
import type { CodeService, CodeSummary, ProblemSolutionResult } from '../code.service';
import { db } from './db';
import { allTestCasesOf, findMockCodeProblem, fullSolutionOf, mockCodeProblems, publicTestCasesOf, solutionCodeOf } from './data/code';
import {
  codeProblemStateOf,
  conceptById,
  ensureLearningHydrated,
  masteryMap,
  persistLearning,
  saveCodeProblemState,
  withUserState,
} from './learning-store';
import { emitLearningEvent } from '../learning-events.service';
import { currentAiQuotaRemaining, spendAiCredits } from './ai.mock';
import { MOCK_LATENCY, matchKeyword, mockDelay } from './mock-utils';
import { completeRoadmapItemsForConcept } from './roadmap.mock';

/**
 * **Dịch vụ luyện code (chế độ mock)** — mốc 5, mục 1-4.
 *
 * Luồng chuẩn:
 *  1. `listProblems` / `getProblem` — danh sách và đề bài (chỉ test công khai).
 *  2. `runCode` — chạy thử không chấm điểm (Worker / sql.js / mô phỏng).
 *  3. `submitCode` — chấm toàn bộ test, ghi lịch sử, cập nhật trạng thái bài.
 *  4. `unlockHint` — mở gợi ý theo tầng (cần xác nhận, đúng thứ tự).
 *  5. `explainError` — **tốn 1 lượt AI thật** (trừ qua `spendAiCredits`), dùng lại kho
 *     chung thì miễn phí; đầu ra luôn bị `guardExplanation` kiểm duyệt.
 *
 * Test ẩn và lời giải tham khảo KHÔNG bao giờ đi ra khỏi tầng này ngoài hai API
 * `submitCode` (đã che dữ liệu) và `getSolution` (đã kiểm tra điều kiện).
 */

/* =============================== TIỆN ÍCH NỘI BỘ =============================== */

function problemOrThrow(problemId: ID): CodeProblem {
  const problem = findMockCodeProblem(problemId);
  if (!problem) throw new Error('Không tìm thấy bài luyện code.');
  return problem;
}

function currentUserId(): ID {
  return db.currentUserId;
}

function currentUserName(): string {
  return db.users.find((user) => user.id === db.currentUserId)?.fullName ?? currentUserId();
}

function isDifficultyOrder(a: CodeProblem, b: CodeProblem): number {
  const order: Record<CodeProblem['difficulty'], number> = { easy: 0, medium: 1, hard: 2 };
  return order[a.difficulty] - order[b.difficulty];
}

function matchProblem(problem: CodeProblem, filters: CodeProblemFilters): boolean {
  if (filters.courseId && filters.courseId !== 'all' && problem.courseId !== filters.courseId) return false;
  if (filters.chapterId && filters.chapterId !== 'all' && problem.chapterId !== filters.chapterId) return false;
  if (filters.conceptId && problem.conceptId !== filters.conceptId) return false;
  if (filters.difficulty && filters.difficulty !== 'all' && problem.difficulty !== filters.difficulty) return false;
  if (filters.language && filters.language !== 'all' && !problem.languages.includes(filters.language)) return false;
  if (filters.topic && filters.topic !== 'all' && problem.topic !== filters.topic) return false;
  if (filters.tag && filters.tag !== 'all' && !problem.tags.includes(filters.tag)) return false;
  if (filters.status && filters.status !== 'all' && problem.userStatus !== filters.status) return false;
  if (filters.search && !matchKeyword(`${problem.title} ${problem.topic} ${problem.tags.join(' ')}`, filters.search)) {
    return false;
  }
  return true;
}

function sortProblems(problems: CodeProblem[], sortBy: CodeProblemFilters['sortBy']): CodeProblem[] {
  const copy = [...problems];
  switch (sortBy) {
    case 'difficulty':
      return copy.sort((a, b) => isDifficultyOrder(a, b) || a.title.localeCompare(b.title, 'vi'));
    case 'acceptance':
      return copy.sort((a, b) => b.acceptanceRate - a.acceptanceRate);
    case 'popular':
      return copy.sort((a, b) => b.totalSubmissions - a.totalSubmissions);
    default:
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title, 'vi'));
  }
}

/* ================================ DANH SÁCH BÀI ================================ */async function listProblems(filters: CodeProblemFilters = {}): Promise<CodeProblem[]> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  const withState = mockCodeProblems.map((problem) => withUserState(problem, codeProblemStateOf(problem.id).lastSubmittedAt));
  return sortProblems(
    withState.filter((problem) => matchProblem(problem, filters)),
    filters.sortBy,
  );
}

async function getProblem(problemId: ID): Promise<CodeProblemDetail> {
  await mockDelay(MOCK_LATENCY.normal);
  ensureLearningHydrated();
  const problem = problemOrThrow(problemId);
  const state = codeProblemStateOf(problemId);
  const user = db.users.find((u) => u.id === db.currentUserId);
  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  if (isTeacherOrAdmin) {
    return {
      ...withUserState(problem, state.lastSubmittedAt),
      testCases: allTestCasesOf(problemId),
      solutionCode: fullSolutionOf(problemId),
      solutionApproach: problem.solutionApproach,
    };
  }

  // Sinh viên: Tuyệt đối KHÔNG có test ẩn, lời giải hay khoá solutionCode.
  return {
    ...withUserState(problem, state.lastSubmittedAt),
    testCases: publicTestCasesOf(problemId),
  };
}

async function getProblemForTeacher(problemId: ID): Promise<CodeProblemDetail> {
  await mockDelay(MOCK_LATENCY.normal);
  ensureLearningHydrated();
  const user = db.users.find((u) => u.id === db.currentUserId);
  if (!user || (user.role !== 'teacher' && user.role !== 'admin')) {
    throw AppError.forbidden('Chỉ giảng viên hoặc quản trị viên mới được xem chi tiết bài kèm test ẩn và lời giải.');
  }
  const problem = problemOrThrow(problemId);
  const state = codeProblemStateOf(problemId);
  return {
    ...withUserState(problem, state.lastSubmittedAt),
    testCases: allTestCasesOf(problemId),
    solutionCode: fullSolutionOf(problemId),
    solutionApproach: problem.solutionApproach,
  };
}

async function getProblemBySlug(slug: string): Promise<CodeProblemDetail | null> {
  const found = mockCodeProblems.find((problem) => problem.slug === slug);
  if (!found) return null;
  return getProblem(found.id);
}

/* ================================ CHẠY & NỘP ================================ */

async function runCode(payload: RunCodePayload): Promise<JudgeResult> {
  ensureLearningHydrated();
  const problem = problemOrThrow(payload.problemId);
  assertCodeSize(payload.code);

  const request: JudgeRequest = {
    problemId: problem.id,
    language: payload.language,
    code: payload.code,
    customInput: payload.customInput,
    mode: 'run',
    useSamples: true,
  };
  const result = await judgeProvider.run(request);

  await emitLearningEvent({
    type: 'code-run',
    courseId: problem.courseId,
    conceptIds: [problem.conceptId],
    payload: { problemId: problem.id, language: payload.language, status: result.status, simulated: result.simulated },
  });

  return result;
}

async function submitCode(payload: SubmitCodePayload): Promise<SubmitCodeResult> {
  ensureLearningHydrated();
  const problem = problemOrThrow(payload.problemId);
  assertCodeSize(payload.code);

  const state = codeProblemStateOf(problem.id);
  const remainingMs = cooldownRemainingMs(state.lastSubmittedAt);
  if (remainingMs > 0) {
    throw new Error(`Vui lòng chờ ${Math.ceil(remainingMs / 1_000)} giây trước khi nộp tiếp.`);
  }

  const result = await judgeProvider.submit({
    problemId: problem.id,
    language: payload.language,
    code: payload.code,
    mode: 'submit',
  });

  const attemptNumber = state.attemptCount + 1;
  const hintsUsed = state.hintsUsed.map((usage) => usage.level);
  const submittedAt = new Date().toISOString();
  const accepted = result.status === 'accepted';

  const submission: CodeSubmission = {
    id: createId('sub'),
    problemId: problem.id,
    problemTitle: problem.title,
    courseId: problem.courseId,
    userId: currentUserId(),
    userName: currentUserName(),
    language: payload.language,
    code: payload.code,
    status: result.status,
    score: result.score,
    maxScore: result.maxScore,
    passedCount: result.passedCount,
    totalCount: result.totalCount,
    executionMs: result.totalMs,
    memoryKb: result.maxMemoryKb,
    judgeKind: result.judgeKind,
    simulated: result.simulated,
    results: result.results,
    compileError: result.compileError,
    submittedAt,
    aiExplainUsed: Boolean(state.aiExplainUsed),
    solutionViewed: state.solutionViewed || hintsUsed.includes(SOLUTION_HINT_LEVEL),
    hintsUsed,
    attemptNumber,
  };
  db.codeSubmissions = [submission, ...db.codeSubmissions];

  const bestScore = Math.max(state.bestScore ?? 0, accepted ? result.score : 0);
  saveCodeProblemState({
    ...state,
    problemId: problem.id,
    status: accepted ? 'solved' : 'attempted',
    attemptCount: attemptNumber,
    bestScore: bestScore > 0 ? bestScore : state.bestScore,
    solvedAt: accepted ? state.solvedAt ?? submittedAt : state.solvedAt,
    lastSubmittedAt: submittedAt,
  });

  await emitLearningEvent({
    type: 'code-submit',
    courseId: problem.courseId,
    conceptIds: [problem.conceptId],
    payload: {
      problemId: problem.id,
      language: payload.language,
      status: result.status,
      score: result.score,
      attemptNumber,
      simulated: result.simulated,
    },
  });
  if (accepted) {
    await emitLearningEvent({
      type: 'code-solved',
      courseId: problem.courseId,
      conceptIds: [problem.conceptId],
      payload: { problemId: problem.id, attemptNumber, solutionViewed: submission.solutionViewed },
    });
    /* Mốc 6: đạt bài code ⇒ tự hoàn thành mục lộ trình của cùng khái niệm */
    completeRoadmapItemsForConcept(problem.conceptId);
  }

  return {
    submission,
    result,
    problem: withUserState(problem, submittedAt),
  };
}

function assertCodeSize(code: string): void {
  const lines = code.split('\n').length;
  if (code.length > CODE_JUDGE.maxCodeChars) {
    throw new Error(`Mã nguồn quá dài (tối đa ${CODE_JUDGE.maxCodeChars} ký tự).`);
  }
  if (lines > CODE_JUDGE.maxCodeLines) {
    throw new Error(`Mã nguồn quá nhiều dòng (tối đa ${CODE_JUDGE.maxCodeLines} dòng).`);
  }
}

/* ================================ LỊCH SỬ NỘP ================================ */

async function listSubmissions(problemId: ID): Promise<CodeSubmission[]> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  return db.codeSubmissions
    .filter((submission) => submission.problemId === problemId && submission.userId === currentUserId())
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

async function listRecentSubmissions(limit = 20): Promise<CodeSubmission[]> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  return db.codeSubmissions
    .filter((submission) => submission.userId === currentUserId())
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .slice(0, limit);
}

async function getSubmission(submissionId: ID): Promise<CodeSubmission | null> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  return db.codeSubmissions.find((submission) => submission.id === submissionId) ?? null;
}

/* ================================== BẢN NHÁP ================================== */

async function getDraft(problemId: ID, language: CodeLanguage): Promise<ProblemDraft | null> {
  ensureLearningHydrated();
  const key = `${problemId}:${language}`;
  return db.codeDrafts[key] ?? null;
}

async function saveDraft(problemId: ID, language: CodeLanguage, code: string): Promise<ProblemDraft> {
  ensureLearningHydrated();
  const draft: ProblemDraft = { problemId, language, code, updatedAt: new Date().toISOString() };
  db.codeDrafts = { ...db.codeDrafts, [`${problemId}:${language}`]: draft };
  persistLearning();
  return draft;
}

async function clearDraft(problemId: ID, language: CodeLanguage): Promise<void> {
  ensureLearningHydrated();
  const next = { ...db.codeDrafts };
  delete next[`${problemId}:${language}`];
  db.codeDrafts = next;
  persistLearning();
}

/* ================================ GỢI Ý & LỜI GIẢI ================================ */

async function unlockHint(problemId: ID, level: CodeHint['level']) {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  const problem = problemOrThrow(problemId);
  const state = codeProblemStateOf(problemId);
  const hintsUsed = state.hintsUsed.map((usage) => usage.level);

  const reason = hintGateReason(
    { hintsUsed, attemptCount: state.attemptCount, minSubmissionsForSolution: problem.minSubmissionsForSolution },
    level,
  );
  const base = { allowed: reason === 'ok', reason, problem: withUserState(problem, state.lastSubmittedAt) };
  if (reason !== 'ok') return base;

  const usage: HintUsage = { problemId, level, usedAt: new Date().toISOString(), confirmed: true };
  saveCodeProblemState({
    ...state,
    problemId,
    hintsUsed: [...state.hintsUsed, usage],
    solutionViewed: state.solutionViewed || level === SOLUTION_HINT_LEVEL,
    status: state.status === 'not-started' ? 'attempted' : state.status,
  });

  await emitLearningEvent({
    type: level === SOLUTION_HINT_LEVEL ? 'code-solution-view' : 'code-hint',
    courseId: problem.courseId,
    conceptIds: [problem.conceptId],
    payload: { problemId, level },
  });

  const updated = codeProblemStateOf(problemId);
  return {
    allowed: true,
    reason,
    problem: withUserState(problem, updated.lastSubmittedAt),
    hint: problem.hints.find((hint) => hint.level === level),
  };
}

async function getSolution(problemId: ID, language: CodeLanguage): Promise<ProblemSolutionResult> {
  await mockDelay(MOCK_LATENCY.fast);
  ensureLearningHydrated();
  const problem = problemOrThrow(problemId);
  const state = codeProblemStateOf(problemId);
  const hintsUsed = state.hintsUsed.map((usage) => usage.level);
  const gate = { hintsUsed, attemptCount: state.attemptCount, minSubmissionsForSolution: problem.minSubmissionsForSolution };

  if (!canViewSolution(gate)) {
    const reason = hintGateReason(gate, SOLUTION_HINT_LEVEL);
    return { allowed: false, reason, language };
  }

  const preferred = problem.solutionCode.find((item) => item.language === language) ?? problem.solutionCode[0];
  return {
    allowed: true,
    reason: 'ok',
    language: preferred?.language ?? language,
    code: preferred?.code,
    approach: problem.solutionApproach,
  };
}

/* ============================= AI GIẢI THÍCH LỖI ============================= */

/** Chuẩn hoá thông báo lỗi để dùng lại kho chung cho cùng một lỗi ở các dòng khác nhau */
export function normalizeErrorForCache(error: string): string {
  return error
    .toLowerCase()
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

interface Diagnosis {
  errorType: CodeErrorExplanation['errorType'];
  diagnosis: string;
  notes: string[];
  questions: string[];
}

/** Sinh chẩn đoán **tất định** từ lỗi + đoạn code (bản demo không có LLM thật) */
function buildDiagnosis(input: {
  language: CodeLanguage;
  error: string;
  code: string;
  line?: number;
  problemTitle: string;
}): Diagnosis {
  const error = input.error.toLowerCase();
  const line = input.line;

  if (error.includes('thiếu dấu ;') || error.includes("expected ';'")) {
    return {
      errorType: 'syntax',
      diagnosis: `Trình biên dịch báo **thiếu dấu chấm phẩy** ở cuối một câu lệnh${line ? ` (quanh dòng ${line})` : ''}.`,
      notes: ['Kiểm tra câu lệnh ngay trước dòng báo lỗi.', 'Mỗi câu lệnh gán, gọi hàm trong C/C++/Java phải kết thúc bằng `;`.'],
      questions: ['Dòng ngay trên vị trí báo lỗi đã có `;` chưa?', 'Câu lệnh đó có phải câu lệnh điều khiển (`if`, `for`, `while`) nên không cần `;` không?'],
    };
  }
  if (error.includes('ngoặc') || error.includes('brace') || error.includes('bracket')) {
    return {
      errorType: 'syntax',
      diagnosis: 'Dấu **ngoặc không cân bằng**: số ngoặc mở và ngoặc đóng chưa khớp nhau.',
      notes: ['Đếm lại từng cặp `{}`, `()` và `[]`.', 'Chú ý hàm/thân lặp bị thiếu ngoặc đóng ở cuối.'],
      questions: ['Bạn có đang đóng hàm trước khi đóng vòng lặp bên trong không?', 'Sau khi rút gọn code, ngoặc còn cân bằng không?'],
    };
  }
  if (error.includes('thiếu') && error.includes(':')) {
    return {
      errorType: 'syntax',
      diagnosis: 'Câu lệnh khối trong Python **thiếu dấu hai chấm** ở cuối dòng.',
      notes: ['`for`, `while`, `if`, `def`, `class` đều cần `:` ở cuối dòng khai báo.', 'Kiểm tra cả thụt lề của dòng bên dưới.'],
      questions: ['Dòng khai báo khối đã kết thúc bằng `:` chưa?', 'Các dòng trong khối đã thụt lề nhất quán chưa?'],
    };
  }
  if (error.includes('class')) {
    return {
      errorType: 'syntax',
      diagnosis: 'Chương trình Java **thiếu khai báo lớp** bao ngoài các phương thức.',
      notes: ['Trong Java, mọi phương thức phải nằm trong một lớp.', 'Tên tệp công khai phải trùng tên lớp `public`.'],
      questions: ['Phương thức của bạn đã nằm trong khối `class ... { }` chưa?'],
    };
  }
  if (error.includes('time_limit') || error.includes('quá thời gian') || error.includes('timeout')) {
    return {
      errorType: 'performance',
      diagnosis: 'Bài chạy **quá thời gian cho phép** — thường do vòng lặp vô hạn hoặc thuật toán quá chậm.',
      notes: ['Kiểm tra điều kiện dừng của mọi vòng lặp.', 'Ước lượng độ phức tạp với kích thước dữ liệu lớn nhất.'],
      questions: ['Vòng lặp nào có thể không bao giờ kết thúc?', 'Bạn có thể giảm số phép toán bên trong vòng lặp được không?'],
    };
  }
  if (error.includes('runtime') || error.includes('exception') || error.includes('traceback')) {
    return {
      errorType: 'edge-case',
      diagnosis: 'Bài báo **lỗi khi chạy** (runtime) — thường do truy cập ngoài mảng hoặc chia cho 0.',
      notes: ['Kiểm tra chỉ số mảng khi mảng rỗng hoặc một phần tử.', 'Kiểm tra mẫu số trước khi chia.'],
      questions: ['Với dữ liệu biên (rỗng, một phần tử, giá trị âm) code còn đúng không?'],
    };
  }
  if (error.includes('memory') || error.includes('bộ nhớ')) {
    return {
      errorType: 'memory',
      diagnosis: 'Chương trình dùng **quá nhiều bộ nhớ** so với giới hạn của bài.',
      notes: ['Cân nhắc cấp phát động thay vì mảng tĩnh rất lớn.', 'Giải phóng bộ nhớ đã cấp phát (`free`/`delete`).'],
      questions: ['Có cấu trúc dữ liệu nào chiếm chỗ không cần thiết không?'],
    };
  }
  return {
    errorType: 'logic',
    diagnosis: `Kết quả in ra **chưa khớp đáp án** ở một số test. Lỗi thường nằm ở điều kiện biên hoặc công thức tính.`,
    notes: [`Đề bài: ${input.problemTitle}.`, 'So sánh kết quả của bạn với ví dụ trong đề ở từng bước.'],
    questions: ['Trường hợp biên (giá trị nhỏ nhất/lớn nhất, rỗng) đã xử lý chưa?', 'Bạn đã in đúng định dạng (dấu cách, xuống dòng) chưa?'],
  };
}

async function explainError(payload: ExplainCodeErrorPayload): Promise<CodeErrorExplanation> {
  await mockDelay(MOCK_LATENCY.slow);
  ensureLearningHydrated();
  const aiCfg = db.aiConfig;
  if (aiCfg && (!aiCfg.enabled || !aiCfg.features.codeExplain)) {
    throw AppError.validation("Chức năng 'Giải thích code' đang tạm tắt trong cấu hình AI hệ thống.");
  }
  const problem = problemOrThrow(payload.problemId);
  const context = buildExplainContext({
    language: payload.language,
    problemTitle: problem.title,
    code: payload.code,
    errorOutput: payload.errorOutput,
  });

  const cacheKey = hashCode(
    `${payload.language}|${normalizeErrorForCache(payload.errorOutput)}|${problem.id}`,
  );
  const cached = db.codeExplainCache.find((entry) => entry.cacheKey === cacheKey);
  const concept = conceptById.get(problem.conceptId);
  const documents = concept?.documentIds ?? [];

  if (cached) {
    cached.hitCount += 1;
    persistLearning();
    return {
      id: createId('explain'),
      problemId: problem.id,
      diagnosis: cached.diagnosis,
      errorType: cached.errorType,
      lineHints: cached.lineHints,
      guidingQuestions: cached.guidingQuestions,
      conceptsToReview: cached.conceptsToReview,
      refusedFullSolution: cached.refusedFullSolution,
      tokensUsed: 0,
      createdAt: new Date().toISOString(),
      fromCache: true,
      billed: false,
      quotaRemaining: quotaRemaining(),
    };
  }

  const spend = spendAiCredits(1, {
    feature: 'code-explain',
    modelLabel: 'alh-small-model',
    courseId: problem.courseId,
    courseName: problem.courseName,
    note: context.errorExcerpt.slice(0, 200),
  });

  if (!spend.billed) {
    return {
      id: createId('explain'),
      problemId: problem.id,
      diagnosis: `Bạn đã dùng hết lượt AI hôm nay nên phần giải thích bằng AI **chưa chạy**.\n\nTrong lúc chờ lượt mới (sau nửa đêm giờ Việt Nam), bạn vẫn có thể dùng miễn phí: gợi ý theo tầng, chạy thử test mẫu và đọc lại tài liệu liên quan.`,
      errorType: 'unknown',
      lineHints: context.line ? [{ line: context.line, note: 'Vị trí lỗi theo thông báo của trình biên dịch.' }] : [],
      guidingQuestions: (problem.hints[0] ? [problem.hints[0].content] : []).concat(
        'Đọc kỹ thông báo lỗi và xác định dòng nào được nhắc tới trước tiên?',
      ),
      conceptsToReview: concept ? [{ name: concept.name, title: `Ôn lại khái niệm: ${concept.name}`, documentId: documents[0] }] : [],
      refusedFullSolution: false,
      tokensUsed: 0,
      createdAt: new Date().toISOString(),
      fromCache: false,
      billed: false,
      outOfQuota: true,
      quotaRemaining: spend.remaining,
    };
  }

  const diagnosis = buildDiagnosis({
    language: payload.language,
    error: payload.errorOutput,
    code: payload.code,
    line: context.line,
    problemTitle: problem.title,
  });

  /* Chính sách: chỉ chỉ ra lỗi, KHÔNG viết lại bài. Guard kiểm duyệt lần cuối. */
  const raw = [
    `### Chẩn đoán`,
    diagnosis.diagnosis,
    '',
    `### Nguyên nhân`,
    diagnosis.notes.map((note) => `- ${note}`).join('\n'),
    '',
    `### Hướng sửa`,
    diagnosis.questions.map((question) => `- ${question}`).join('\n'),
  ].join('\n');

  const guarded = guardExplanation(raw, { solutionCode: solutionCodeOf(problem.id) });

  const lineHints = context.line ? [{ line: context.line, note: 'Dòng được thông báo lỗi nhắc tới.' }] : [];
  const conceptsToReview = concept
    ? [{ name: concept.name, title: `Ôn lại khái niệm: ${concept.name}`, documentId: documents[0] }]
    : [];

  db.codeExplainCache = [
    {
      id: createId('explain-cache'),
      cacheKey,
      problemId: problem.id,
      language: payload.language,
      diagnosis: guarded.text,
      errorType: diagnosis.errorType,
      lineHints,
      guidingQuestions: diagnosis.questions,
      conceptsToReview,
      refusedFullSolution: guarded.refusedFullSolution,
      tokensUsed: 640,
      hitCount: 0,
      createdAt: new Date().toISOString(),
    },
    ...db.codeExplainCache,
  ];

  const state = codeProblemStateOf(problem.id);
  saveCodeProblemState({ ...state, problemId: problem.id, aiExplainUsed: true });

  await emitLearningEvent({
    type: 'code-ai-explain',
    courseId: problem.courseId,
    conceptIds: [problem.conceptId],
    payload: { problemId: problem.id, language: payload.language, errorType: diagnosis.errorType },
  });

  return {
    id: createId('explain'),
    problemId: problem.id,
    diagnosis: guarded.text,
    errorType: diagnosis.errorType,
    lineHints,
    guidingQuestions: diagnosis.questions,
    conceptsToReview,
    refusedFullSolution: guarded.refusedFullSolution,
    tokensUsed: 640,
    createdAt: new Date().toISOString(),
    fromCache: false,
    billed: true,
    quotaRemaining: spend.remaining,
  };
}

/** Số lượt AI còn lại (đọc từ cùng nguồn quota của mốc 3) */
function quotaRemaining(): number {
  return currentAiQuotaRemaining();
}

/* ============================ TRÌNH LUYỆN CODE TỰ DO ============================ */

async function getPlaygroundDraft(): Promise<ProblemDraft | null> {
  ensureLearningHydrated();
  const draft = db.playgroundDraft;
  if (!draft) return null;
  return { problemId: 'playground', language: draft.language, code: draft.code, updatedAt: draft.updatedAt };
}

async function savePlaygroundDraft(language: CodeLanguage, code: string): Promise<ProblemDraft> {
  ensureLearningHydrated();
  const updatedAt = new Date().toISOString();
  db.playgroundDraft = { language, code, updatedAt };
  persistLearning();
  return { problemId: 'playground', language, code, updatedAt };
}

/* ============================== TÓM TẮT & GỢI Ý ============================== */

async function summary(): Promise<CodeSummary> {
  await mockDelay(MOCK_LATENCY.instant);
  ensureLearningHydrated();
  const today = vnDateKey(new Date());
  const states = Object.values(db.codeProblemStates);
  const solvedIds = new Set(states.filter((state) => state.status === 'solved').map((state) => state.problemId));
  const attempted = states.filter((state) => state.attemptCount > 0).length;
  const solvedToday = db.codeSubmissions.filter(
    (submission) => submission.status === 'accepted' && vnDateKey(new Date(submission.submittedAt)) === today,
  ).length;

  const recommended = await suggestNextProblem();
  return {
    totalProblems: mockCodeProblems.length,
    solved: solvedIds.size,
    attempted,
    solvedToday,
    submissionCount: db.codeSubmissions.filter((submission) => submission.userId === currentUserId()).length,
    recommended: recommended ?? undefined,
    recommendedConceptId: recommended?.conceptId,
  };
}

async function suggestNextProblem(): Promise<CodeProblem | null> {
  ensureLearningHydrated();
  const mastery = masteryMap();
  const prioritized = Object.values(mastery)
    .filter((item) => item.level === 'weak' || item.level === 'not-started' || item.level === 'learning')
    .sort((a, b) => a.score - b.score)
    .map((item) => item.conceptId);

  const candidates: CodeProblem[] = [];
  prioritized.forEach((conceptId) => {
    mockCodeProblems
      .filter((problem) => problem.conceptId === conceptId)
      .sort((a, b) => isDifficultyOrder(a, b))
      .forEach((problem) => candidates.push(problem));
  });
  mockCodeProblems.forEach((problem) => candidates.push(problem));

  const best = candidates.find((problem) => codeProblemStateOf(problem.id).status !== 'solved');
  return best ? withUserState(best, codeProblemStateOf(best.id).lastSubmittedAt) : null;
}

async function createProblem(payload: Partial<CodeProblemDetail>): Promise<CodeProblemDetail> {
  await mockDelay(MOCK_LATENCY.instant);
  if (!payload.testCases || !payload.testCases.some((tc) => tc.isHidden)) {
    throw new Error('Bài code phải có ít nhất 1 test case ẩn (hidden).');
  }
  const id = payload.id || `prob_${Date.now()}`;
  const now = new Date().toISOString();
  // Dùng cast qua `unknown` vì đây là đối tượng mỏ rộng dần trong mock;
  // các trường còn thiếu được gán giá trị mặc định và có thể cập nhật qua updateProblem.
  const newProblem = {
    id,
    title: payload.title ?? 'Bài tập code mới',
    slug: payload.slug ?? id,
    difficulty: payload.difficulty ?? 'medium',
    topic: payload.topic ?? 'Thuật toán cơ bản',
    tags: payload.tags ?? ['algorithm'],
    languages: payload.languages ?? ['c', 'cpp', 'javascript'],
    statement: payload.statement ?? 'Mô tả bài toán',
    inputFormat: payload.inputFormat ?? '',
    outputFormat: payload.outputFormat ?? '',
    constraints: payload.constraints ?? '',
    examples: payload.examples ?? [],
    hints: payload.hints ?? [],
    solutionApproach: payload.solutionApproach ?? '',
    solutionCode: payload.solutionCode ?? [],
    courseId: payload.courseId ?? 'crs_dsa',
    courseName: payload.courseName ?? '',
    courseShortName: payload.courseShortName ?? '',
    conceptId: payload.conceptId ?? 'concept_algo',
    judgeKind: payload.judgeKind ?? 'simulated',
    starterCode: payload.starterCode ?? [],
    testCases: payload.testCases,
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    acceptanceRate: 100,
    averageAttempts: 0,
    createdBy: payload.createdBy ?? 'teacher',
    approved: false,
    isOfficial: false,
    estimatedMinutes: 30,
    minSubmissionsForSolution: 1,
    solvedCount: 0,
    userStatus: 'not-started',
    userAttemptCount: 0,
    hintsUsed: [],
    solutionViewed: false,
    nextHintLevel: null,
    canViewSolution: false,
    cooldownSeconds: 0,
    createdAt: now,
    updatedAt: now,
  } as unknown as CodeProblemDetail;
  (mockCodeProblems as CodeProblemDetail[]).push(newProblem);
  return newProblem;
}

async function updateProblem(problemId: ID, payload: Partial<CodeProblemDetail>): Promise<CodeProblemDetail> {
  await mockDelay(MOCK_LATENCY.instant);
  const problem = problemOrThrow(problemId);
  if (payload.testCases && !payload.testCases.some((tc) => tc.isHidden)) {
    throw new Error('Bài code phải có ít nhất 1 test case ẩn (hidden).');
  }
  Object.assign(problem, payload, { updatedAt: new Date().toISOString() });
  const actor = db.users.find((user) => user.id === db.currentUserId);
  appendAuditLog(
    { id: actor?.id ?? 'unknown', name: actor?.fullName ?? 'Giảng viên', role: actor?.role ?? 'teacher' },
    'update-code-problem',
    { type: 'code-problem', id: problem.id, label: problem.title },
    `Sửa bài luyện code "${problem.title}" (vẫn giữ test ẩn và lời giải không công khai).`,
    { metadata: { hiddenTestCount: allTestCasesOf(problem.id).filter((test) => test.isHidden).length } },
  );
  return problem as CodeProblemDetail;
}

/** Mốc 7b.1: xóa bài luyện code do giảng viên tạo (đã xác nhận qua ConfirmDialog ở UI) */
async function removeProblem(problemId: ID): Promise<void> {
  await mockDelay(MOCK_LATENCY.instant);
  const index = mockCodeProblems.findIndex((problem) => problem.id === problemId);
  if (index < 0) throw new Error('Không tìm thấy bài luyện code.');
  const [removed] = mockCodeProblems.splice(index, 1);
  const actor = db.users.find((user) => user.id === db.currentUserId);
  appendAuditLog(
    { id: actor?.id ?? 'unknown', name: actor?.fullName ?? 'Giảng viên', role: actor?.role ?? 'teacher' },
    'delete-code-problem',
    { type: 'code-problem', id: removed?.id ?? problemId, label: removed?.title },
    `Xóa bài luyện code "${removed?.title ?? problemId}".`,
  );
}

/* ================================== XUẤT ================================== */

export const mockCodeService: CodeService = {
  listProblems,
  getProblem,
  getProblemBySlug,
  runCode,
  submitCode,
  listSubmissions,
  listRecentSubmissions,
  getSubmission,
  getDraft,
  saveDraft,
  clearDraft,
  unlockHint,
  getSolution,
  explainError,
  getPlaygroundDraft,
  savePlaygroundDraft,
  summary,
  suggestNextProblem,
  getProblemForTeacher,
  createProblem,
  updateProblem,
  removeProblem,
};
