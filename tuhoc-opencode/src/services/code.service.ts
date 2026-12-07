import { env } from '@/lib/env';
import type { HintGateReason } from '@/lib/hints';
import type {
  CodeErrorExplanation,
  CodeHint,
  CodeLanguage,
  CodeProblem,
  CodeProblemDetail,
  CodeProblemFilters,
  CodeProblemStarterCode,
  CodeSubmission,
  CodeTestCase,
  ExplainCodeErrorPayload,
  ID,
  JudgeResult,
  JudgeKind,
  Paginated,
  ProblemDraft,
  RunCodePayload,
  SubmitCodePayload,
  SubmitCodeResult,
  HintLevel,
} from '@/types';
import { http } from './http-client';
import { mockCodeService } from './mock/code.mock';

/**
 * **Luyện code & chấm tự động** (mốc 5, mục 1-4).
 *
 * Nguyên tắc bất di bất dịch của mốc 5:
 *  - **Đúng/sai do test case quyết định**, KHÔNG bao giờ dùng AI để chấm code.
 *  - AI chỉ chạy khi sinh viên bấm "AI giải thích lỗi" (tốn **1 lượt AI thật**, trừ
 *    qua tầng quota của mốc 3) và câu trả lời luôn bị `lib/explain-guard.ts` kiểm duyệt.
 *  - Test **ẩn** và **lời giải tham khảo** không bao giờ được trả về client trước khi
 *    đủ điều kiện; ở chế độ thật backend phải giữ chúng phía server.
 *
 * Tầng chấm được trừu tượng hoá qua `services/judge` (`JudgeProvider`) nên có thể thay
 * `MockJudgeProvider` bằng sandbox thật (Judge0/Docker) mà không sửa giao diện.
 */

/** Kết quả mở một tầng gợi ý (đã ghi nhận `HintUsage` khi thành công) */
export interface UnlockHintResult {
  allowed: boolean;
  reason: HintGateReason;
  problem: CodeProblem;
  /** Nội dung gợi ý vừa mở (không có khi bị từ chối) */
  hint?: CodeHint;
}

/** Lời giải tham khảo trả về sau khi đủ điều kiện */
export interface ProblemSolutionResult {
  allowed: boolean;
  reason: HintGateReason;
  language: CodeLanguage;
  code?: string;
  approach?: string;
}

/** Tóm tắt luyện code cho Dashboard (mốc 6) — thuần, không tốn AI */
export interface CodeSummary {
  totalProblems: number;
  solved: number;
  attempted: number;
  solvedToday: number;
  submissionCount: number;
  /** Bài nên làm tiếp, gợi ý từ mức thành thạo mốc 4 (không dùng AI) */
  recommended?: CodeProblem;
  /** Khái niệm cần luyện tiếp */
  recommendedConceptId?: ID;
}

export interface CodeService {
  listProblems(filters?: CodeProblemFilters): Promise<CodeProblem[]>;
  getProblem(problemId: ID): Promise<CodeProblemDetail>;
  getProblemBySlug(slug: string): Promise<CodeProblemDetail | null>;
  /** Dành cho giảng viên / admin: trả về toàn bộ test ẩn và lời giải */
  getProblemForTeacher?(problemId: ID): Promise<CodeProblemDetail>;

  /** Chạy thử: không chấm điểm, có thể kèm input tự nhập */
  runCode(payload: RunCodePayload): Promise<JudgeResult>;
  /** Nộp bài: chấm toàn bộ test (kể cả test ẩn) */
  submitCode(payload: SubmitCodePayload): Promise<SubmitCodeResult>;

  listSubmissions(problemId: ID): Promise<CodeSubmission[]>;
  listRecentSubmissions(limit?: number): Promise<CodeSubmission[]>;
  getSubmission(submissionId: ID): Promise<CodeSubmission | null>;

  /** Bản nháp tự lưu theo (bài × ngôn ngữ) */
  getDraft(problemId: ID, language: CodeLanguage): Promise<ProblemDraft | null>;
  saveDraft(problemId: ID, language: CodeLanguage, code: string): Promise<ProblemDraft>;
  clearDraft(problemId: ID, language: CodeLanguage): Promise<void>;

  /** Mở tầng gợi ý (phải theo thứ tự, mỗi tầng cần xác nhận) */
  unlockHint(problemId: ID, level: HintLevel): Promise<UnlockHintResult>;
  /** Lời giải tham khảo — chỉ trả khi đã đủ điều kiện */
  getSolution(problemId: ID, language: CodeLanguage): Promise<ProblemSolutionResult>;

  /** "AI giải thích lỗi" — TỐN 1 LƯỢT AI (dùng lại kho chung thì miễn phí) */
  explainError(payload: ExplainCodeErrorPayload): Promise<CodeErrorExplanation>;

  /** Trình luyện code tự do (`/code/playground`) */
  getPlaygroundDraft(): Promise<ProblemDraft | null>;
  savePlaygroundDraft(language: CodeLanguage, code: string): Promise<ProblemDraft>;

  /** Tóm tắt cho Dashboard / Ctrl+K */
  summary(): Promise<CodeSummary>;
  /** Gợi ý "bài nên làm tiếp" từ mức thành thạo (không dùng AI) */
  suggestNextProblem(): Promise<CodeProblem | null>;

  /** Tạo bài luyện code mới (kiểm tra bài phải có ít nhất 1 test hidden) */
  createProblem?(payload: Partial<CodeProblemDetail>): Promise<CodeProblemDetail>;
  /** Sửa bài luyện code */
  updateProblem?(problemId: ID, payload: Partial<CodeProblemDetail>): Promise<CodeProblemDetail>;
  /** Mốc 7b.1: xóa bài luyện code (giảng viên) */
  removeProblem?(problemId: ID): Promise<void>;
  /** Chi tiết bài dành riêng cho giảng viên */
  getProblemForTeacher?(problemId: ID): Promise<CodeProblemDetail>;
}

function normalizeProblem(raw: any): CodeProblemDetail {
  if (!raw) return raw;

  const rawLangs: CodeLanguage[] = Array.isArray(raw.languages) && raw.languages.length > 0
    ? raw.languages
    : Array.isArray(raw.supportedLanguages) && raw.supportedLanguages.length > 0
      ? raw.supportedLanguages
      : raw.language
        ? [raw.language]
        : ['python'];
  const languages: CodeLanguage[] = raw.language
    ? ([raw.language, ...rawLangs.filter((l) => l !== raw.language)] as CodeLanguage[])
    : rawLangs;

  let starterCode: CodeProblemStarterCode[] = [];
  if (Array.isArray(raw.starterCode)) {
    starterCode = raw.starterCode;
  } else if (raw.starterCode && typeof raw.starterCode === 'object') {
    starterCode = Object.entries(raw.starterCode).map(([lang, code]) => ({
      language: lang as CodeLanguage,
      code: String(code),
    }));
  } else if (languages.length > 0) {
    starterCode = languages.map((lang) => ({ language: lang, code: '' }));
  }

  const userStatus: CodeProblem['userStatus'] = raw.userStatus
    ? raw.userStatus
    : raw.isSolved
      ? 'solved'
      : raw.attempted || raw.userAttempts
        ? 'attempted'
        : 'not-started';

  const testCases: CodeTestCase[] = Array.isArray(raw.testCases)
    ? raw.testCases.map((tc: any, index: number) => ({
        id: tc.id ?? `tc_${index}`,
        problemId: raw.id,
        index: tc.index ?? index,
        input: tc.input ?? '',
        expectedOutput: tc.expectedOutput ?? tc.expected_output ?? '',
        isHidden: Boolean(tc.isHidden ?? tc.is_hidden),
        weight: tc.weight ?? 1,
        timeLimitMs: tc.timeLimitMs ?? tc.time_limit_ms ?? 2000,
        memoryLimitMb: tc.memoryLimitMb ?? tc.memory_limit_mb ?? 128,
        explanation: tc.explanation,
        ignoreOrder: tc.ignoreOrder ?? tc.ignore_order,
        sqlSetup: tc.sqlSetup ?? tc.sql_setup,
      }))
    : [];

  const hints: CodeHint[] = Array.isArray(raw.hints)
    ? raw.hints.map((h: any, idx: number) => (typeof h === 'string' ? { level: (idx + 1) as HintLevel, content: h } : h))
    : [];

  const rawExamples = Array.isArray(raw.examples) && raw.examples.length > 0
    ? raw.examples
    : testCases.filter((tc) => !tc.isHidden).map((tc) => ({
        input: tc.input,
        output: tc.expectedOutput,
        explanation: tc.explanation,
      }));

  return {
    id: raw.id ?? '',
    slug: raw.slug ?? '',
    title: raw.title ?? '',
    statement: raw.statementMd ?? raw.statement ?? raw.description ?? '',
    inputFormat: raw.inputFormat ?? raw.input_format ?? '',
    outputFormat: raw.outputFormat ?? raw.output_format ?? '',
    constraints: raw.constraintsMd ?? raw.constraints_md ?? raw.constraints ?? '',
    examples: rawExamples,
    hints,
    solutionApproach: raw.solutionApproach ?? raw.solution_approach ?? '',
    solutionCode: Array.isArray(raw.solutionCode) ? raw.solutionCode : [],
    courseId: raw.courseId ?? raw.course_id ?? 'CS101',
    courseName: raw.courseName ?? raw.course_name ?? 'Lập trình cơ bản',
    courseShortName: raw.courseShortName ?? raw.course_short_name ?? raw.courseId ?? 'CS101',
    chapterId: raw.chapterId ?? raw.chapter_id,
    chapterTitle: raw.chapterTitle ?? raw.chapter_title,
    conceptId: raw.conceptId ?? raw.concept_id ?? 'c_basic',
    topic: raw.topic ?? (Array.isArray(raw.tags) && raw.tags.length > 0 ? raw.tags[0] : 'Cơ bản'),
    difficulty: raw.difficulty ?? 'easy',
    languages,
    judgeKind: raw.judgeKind ?? raw.judge_kind ?? (
      languages.includes('sql')
        ? 'sql'
        : languages.includes('javascript')
          ? 'worker'
          : 'simulated'
    ),
    starterCode,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    totalSubmissions: raw.totalSubmissions ?? 1,
    acceptedSubmissions: raw.acceptedSubmissions ?? (raw.isSolved ? 1 : 0),
    acceptanceRate: raw.acceptanceRate ?? raw.acceptance_rate ?? 0.85,
    averageAttempts: raw.averageAttempts ?? raw.average_attempts ?? 1.5,
    createdBy: raw.createdBy ?? 'teacher',
    approved: raw.approved ?? true,
    isOfficial: raw.isOfficial ?? true,
    estimatedMinutes: raw.estimatedMinutes ?? raw.estimated_minutes ?? 15,
    minSubmissionsForSolution: raw.minSubmissionsForSolution ?? 2,
    createdAt: raw.createdAt ?? raw.created_at ?? '2026-01-01T00:00:00.000Z',
    userStatus,
    userBestScore: raw.userBestScore ?? raw.user_best_score,
    userSolvedAt: raw.userSolvedAt ?? raw.user_solved_at,
    userAttemptCount: raw.userAttemptCount ?? raw.user_attempt_count ?? 0,
    hintsUsed: Array.isArray(raw.hintsUsed) ? raw.hintsUsed : [],
    solutionViewed: Boolean(raw.solutionViewed ?? raw.solution_viewed),
    nextHintLevel: raw.nextHintLevel ?? 1,
    canViewSolution: Boolean(raw.canViewSolution ?? raw.can_view_solution),
    cooldownSeconds: raw.cooldownSeconds ?? 0,
    // CUR-11: function-style fields
    style: raw.style ?? 'legacy_stdin',
    functionName: raw.functionName ?? raw.function_name,
    params: raw.params ?? [],
    returnType: raw.returnType ?? raw.return_type,
    signatureByLang: raw.signatureByLang ?? raw.signature_by_lang ?? {},
    testCases,
  };
}

function normalizeSummary(raw: any): CodeSummary {
  const solved = raw?.solvedProblemsCount ?? raw?.solved ?? 0;
  const attempted = raw?.attempted ?? 0;
  const totalSubmissions = raw?.totalSubmissions ?? raw?.submissionCount ?? 0;
  const totalProblems = raw?.totalProblems ?? 20;

  return {
    totalProblems,
    solved,
    attempted,
    solvedToday: raw?.solvedToday ?? 0,
    submissionCount: totalSubmissions,
    recommended: raw?.recommended ? normalizeProblem(raw.recommended) : undefined,
    recommendedConceptId: raw?.recommendedConceptId,
  };
}

function normalizeJudgeResult(raw: any, language: CodeLanguage = 'python', mode: 'run' | 'submit' = 'run'): JudgeResult {
  const status = raw?.status === 'passed' ? 'accepted' : (raw?.status ?? 'wrong_answer');
  const rawResults = Array.isArray(raw?.results) ? raw.results : [];
  const results = rawResults.map((tc: any, index: number) => ({
    index: tc.index ?? index,
    status: (tc.status === 'accepted' || tc.status === 'passed' || tc.passed) ? 'passed' : (tc.status ?? 'wrong_answer'),
    passed: Boolean(tc.passed ?? (tc.status === 'accepted' || tc.status === 'passed')),
    input: tc.input ?? '',
    expectedOutput: tc.expectedOutput ?? tc.expected_output ?? '',
    actualOutput: tc.actualOutput ?? tc.stdout ?? '',
    stderr: tc.stderr,
    timeMs: tc.timeMs ?? tc.time_ms ?? 0,
    memoryKb: tc.memoryKb ?? tc.memory_kb ?? 0,
    isHidden: Boolean(tc.isHidden ?? tc.is_hidden),
    explanation: tc.explanation,
    returnValue: tc.returnValue ?? tc.return_value,
    wrongAnswerDetail: tc.wrongAnswerDetail ?? tc.wrong_answer_detail,
    userStdout: tc.userStdout ?? tc.user_stdout,
  }));

  const judgeKind: JudgeKind = raw?.judgeKind ?? (language === 'sql' ? 'sql' : language === 'javascript' ? 'worker' : 'simulated');

  return {
    id: raw?.id ?? `res_${Date.now()}`,
    problemId: raw?.problemId ?? '',
    language: (raw?.language ?? language) as CodeLanguage,
    mode: raw?.mode ?? mode,
    judgeKind,
    simulated: Boolean(raw?.simulated ?? (judgeKind === 'simulated')),
    status,
    totalMs: Number(raw?.totalMs ?? raw?.timeMs ?? 0),
    maxMemoryKb: Number(raw?.maxMemoryKb ?? raw?.memoryKb ?? 1024),
    passedCount: Number(raw?.passedCount ?? results.filter((r: any) => r.passed).length),
    totalCount: Number(raw?.totalCount ?? results.length),
    score: Number(raw?.score ?? (status === 'accepted' ? 100 : 0)),
    maxScore: Number(raw?.maxScore ?? 100),
    compileError: raw?.compileError ?? raw?.compile_error,
    stdout: raw?.stdout,
    stderr: raw?.stderr,
    results,
    createdAt: raw?.createdAt ?? raw?.created_at ?? new Date().toISOString(),
  };
}

export const httpCodeService: CodeService = {
  // Backend thật trả Paginated {items,...} hoặc mảng.
  listProblems: async (filters) => {
    const res = await http.get<any>('/code/problems', {
      query: { ...filters },
    });
    const items = Array.isArray(res) ? res : (res?.items ?? []);
    return items.map(normalizeProblem);
  },
  getProblem: async (problemId) => {
    const res = await http.get<any>(`/code/problems/${problemId}`);
    return normalizeProblem(res);
  },
  getProblemBySlug: async (slug) => {
    const res = await http.get<any>(`/code/problems/slug/${slug}`);
    return res ? normalizeProblem(res) : null;
  },

  runCode: async (payload) => {
    const res = await http.post<any>('/code/run', payload);
    return normalizeJudgeResult(res, payload.language, 'run');
  },
  submitCode: async (payload) => {
    const res = await http.post<any>('/code/submit', payload);
    const judgeResult = normalizeJudgeResult(res?.result ?? res, payload.language, 'submit');
    const submission: any = res?.submission ?? {
      id: res?.id ?? `sub_${Date.now()}`,
      problemId: payload.problemId,
      userId: '',
      language: payload.language,
      code: payload.code,
      status: judgeResult.status,
      score: judgeResult.score,
      maxScore: judgeResult.maxScore,
      submittedAt: res?.submittedAt ?? new Date().toISOString(),
      results: judgeResult.results,
    };
    const problem: any = res?.problem ? normalizeProblem(res.problem) : {
      id: payload.problemId,
      cooldownSeconds: 0,
      userStatus: judgeResult.status === 'accepted' ? 'solved' : 'attempted',
    };
    return {
      submission,
      result: judgeResult,
      problem,
    };
  },

  listSubmissions: (problemId) => http.get<CodeSubmission[]>(`/code/problems/${problemId}/submissions`),
  listRecentSubmissions: (limit = 20) => http.get<CodeSubmission[]>('/code/submissions', { query: { limit } }),
  getSubmission: (submissionId) => http.get<CodeSubmission | null>(`/code/submissions/${submissionId}`),

  getDraft: (problemId, language) =>
    http.get<ProblemDraft | null>(`/code/problems/${problemId}/draft`, { query: { language } }),
  saveDraft: (problemId, language, code) =>
    http.put<ProblemDraft>(`/code/problems/${problemId}/draft`, { language, code }),
  clearDraft: (problemId, language) =>
    http.delete<void>(`/code/problems/${problemId}/draft`, { query: { language } }),

  unlockHint: (problemId, level) => http.post<UnlockHintResult>(`/code/problems/${problemId}/hints`, { level }),
  getSolution: (problemId, language) =>
    http.get<ProblemSolutionResult>(`/code/problems/${problemId}/solution`, { query: { language } }),

  explainError: (payload) => http.post<CodeErrorExplanation>('/code/explain-error', payload),

  getPlaygroundDraft: () => http.get<ProblemDraft | null>('/code/playground/draft'),
  savePlaygroundDraft: (language, code) => http.put<ProblemDraft>('/code/playground/draft', { language, code }),

  summary: async () => {
    const res = await http.get<any>('/code/summary');
    return normalizeSummary(res);
  },
  suggestNextProblem: async () => {
    const res = await http.get<any>('/code/suggested-problem');
    return res ? normalizeProblem(res) : null;
  },

  createProblem: (payload) => http.post<CodeProblemDetail>('/code/problems', payload),
  updateProblem: (problemId, payload) => http.patch<CodeProblemDetail>(`/code/problems/${problemId}`, payload),
  removeProblem: (problemId) => http.delete<void>(`/code/problems/${problemId}`),
  getProblemForTeacher: async (problemId) => {
    const res = await http.get<any>(`/code/problems/${problemId}/teacher`);
    return normalizeProblem(res);
  },
};

export const codeService: CodeService = env.useMock ? mockCodeService : httpCodeService;

export { mockCodeService };
