import { CODE_JUDGE } from '@/lib/constants';
import { createId } from '@/lib/id';
import { aggregateStatus, compareSqlResult, outputsMatch, scoreFromResults, truncateOutput } from '@/lib/judge';
import { checkSimulatedStructure, simulateCompile } from '@/lib/judge-sim';
import type { CodeLanguage, JudgeRequest, JudgeResult, SubmissionStatus, TestCaseResult, TestCaseStatus } from '@/types';
import { runSql } from './sql-runner';
import type { JudgeProblem, JudgeProvider, JudgeTestCase } from './types';

/**
 * **Chấm bài mock** (mốc 5, mục 1) — chia theo ngôn ngữ và NÓI RÕ nguồn chấm:
 *
 * | Nhóm ngôn ngữ | Cách chấm | Ghi chú trên UI |
 * | --- | --- | --- |
 * | JavaScript | Web Worker (chạy thật, có timeout + terminate) | "Chấm thật (Web Worker)" |
 * | SQL | sql.js WASM (chạy thật) | "Chấm thật (sql.js)" |
 * | C / C++ / Java / Python | Mô phỏng xác định (cấu trúc + cú pháp cơ bản) | "Chấm mô phỏng (demo)" |
 *
 * Bản thật thay nhóm mô phỏng bằng sandbox (Judge0/Docker) và đo bộ nhớ thật.
 */

export interface MockJudgeOptions {
  /** Tra bài theo id (kèm test ẩn) */
  getProblem: (problemId: string) => JudgeProblem | undefined;
  /** Cho phép tiêm worker giả trong unit test */
  createWorker?: () => Worker;
  workerTimeoutMs?: number;
  maxOutputChars?: number;
}

interface WorkerOutcome {
  ok: boolean;
  stdout: string;
  stderr: string;
  executionMs: number;
  timedOut: boolean;
  /** Lỗi cú pháp (khác lỗi chạy) */
  syntaxError: boolean;
}

const DEFAULT_TIMEOUT_MS = CODE_JUDGE.workerTimeoutMs;

function defaultCreateWorker(): Worker {
  return new Worker(new URL('./js-sandbox.worker.ts', import.meta.url));
}

/** Số "bộ nhớ" mô phỏng (bản demo không đo bộ nhớ thật) */
function simulatedMemoryKb(seed: string, index: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100_000;
  return 512 + ((hash + index * 137) % 3_500);
}

/** Số mili giây mô phỏng cho nhóm chấm giả lập */
function simulatedExecutionMs(seed: string, index: number): number {
  let hash = 7;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 17 + seed.charCodeAt(i)) % 50_000;
  return 3 + ((hash + index * 29) % 180);
}

export class MockJudgeProvider implements JudgeProvider {
  readonly kind = 'mock' as const;

  constructor(private readonly options: MockJudgeOptions) {}

  run(request: JudgeRequest): Promise<JudgeResult> {
    return this.evaluate(request, 'run');
  }

  submit(request: JudgeRequest): Promise<JudgeResult> {
    return this.evaluate(request, 'submit');
  }

  /* ------------------------------ Điều phối ------------------------------ */

  private async evaluate(request: JudgeRequest, mode: 'run' | 'submit'): Promise<JudgeResult> {
    const problem = this.options.getProblem(request.problemId);
    const judgeKind = problem?.judgeKind ?? 'simulated';
    const started = Date.now();
    const base: Omit<JudgeResult, 'status' | 'totalMs' | 'maxMemoryKb' | 'passedCount' | 'totalCount' | 'score' | 'maxScore' | 'results'> = {
      id: createId('judge'),
      problemId: request.problemId,
      language: request.language,
      mode,
      judgeKind,
      simulated: judgeKind === 'simulated',
      createdAt: new Date().toISOString(),
    };

    if (!problem) {
      return {
        ...base,
        status: 'runtime_error',
        totalMs: 0,
        maxMemoryKb: 0,
        passedCount: 0,
        totalCount: 0,
        score: 0,
        maxScore: 0,
        compileError: 'Không tìm thấy bài luyện code tương ứng.',
        results: [],
      };
    }

    const runCustom = mode === 'run' && typeof request.customInput === 'string';
    const cases =
      mode === 'submit'
        ? problem.testCases.slice(0, CODE_JUDGE.maxTestCases)
        : runCustom
          ? []
          : problem.testCases.filter((testCase) => !testCase.isHidden).slice(0, CODE_JUDGE.maxTestCases);

    let results: TestCaseResult[];
    let compileError: string | undefined;
    let stdout: string | undefined;
    let stderr: string | undefined;

    if (judgeKind === 'simulated') {
      const simulated = this.evaluateSimulated(problem, request, cases, runCustom);
      results = simulated.results;
      compileError = simulated.compileError;
      stderr = simulated.stderr;
    } else if (judgeKind === 'sql') {
      const sql = await this.evaluateSql(problem, request, cases, runCustom);
      results = sql.results;
      compileError = sql.compileError;
      stdout = sql.stdout;
      stderr = sql.stderr;
    } else {
      const worker = await this.evaluateJavaScript(problem, request, cases, runCustom);
      results = worker.results;
      compileError = worker.compileError;
      stdout = worker.stdout;
      stderr = worker.stderr;
    }

    const summary = scoreFromResults(
      results.map((result) => ({ status: result.status, weight: result.weight, earnedWeight: result.earnedWeight })),
    );
    /* Không có test nào chạy được (ví dụ trình duyệt không hỗ trợ Web Worker) mà có
       lỗi kèm theo thì phải báo lỗi, KHÔNG được coi là "đã đạt". */
    const status: SubmissionStatus =
      results.length === 0 && (compileError || stderr)
        ? compileError
          ? 'compile_error'
          : 'runtime_error'
        : aggregateStatus(results.map((result) => result.status));

    return {
      ...base,
      status,
      totalMs: Date.now() - started,
      maxMemoryKb: results.reduce((max, result) => Math.max(max, result.memoryKb), 0),
      passedCount: summary.passedCount,
      totalCount: summary.totalCount,
      score: mode === 'run' ? 0 : summary.score,
      maxScore: mode === 'run' ? 0 : summary.maxScore,
      compileError,
      stdout: stdout !== undefined ? truncateOutput(stdout, this.maxOutputChars) : undefined,
      stderr: stderr !== undefined ? truncateOutput(stderr, this.maxOutputChars) : undefined,
      results,
    };
  }

  private get maxOutputChars(): number {
    return this.options.maxOutputChars ?? CODE_JUDGE.maxOutputChars;
  }

  /* ------------------------------ JavaScript ------------------------------ */

  private async evaluateJavaScript(
    problem: JudgeProblem,
    request: JudgeRequest,
    cases: JudgeTestCase[],
    runCustom: boolean,
  ): Promise<{ results: TestCaseResult[]; compileError?: string; stdout?: string; stderr?: string }> {
    if (typeof Worker === 'undefined') {
      return {
        results: [],
        stderr: 'Trình duyệt hiện tại không hỗ trợ Web Worker nên không thể chạy mã.',
      };
    }

    const outcomes: WorkerOutcome[] = [];
    const inputs = runCustom ? [request.customInput ?? ''] : cases.map((testCase) => testCase.input);
    for (const input of inputs) {
      outcomes.push(await this.runInWorker(request.code, input));
    }

    const syntax = outcomes.find((outcome) => outcome.syntaxError);
    if (syntax) {
      return {
        results: cases.map((testCase) => this.makeResult(testCase, 'compile_error', null, syntax.stderr, syntax.executionMs, 0, runCustom)),
        compileError: syntax.stderr,
      };
    }

    const results = (runCustom ? [undefined] : cases).map((testCase, index) => {
      const outcome = outcomes[index]!;
      const target = testCase as JudgeTestCase | undefined;
      if (outcome.timedOut) {
        return this.makeResult(target, 'time_limit', null, 'Quá thời gian chạy cho phép.', outcome.executionMs, 0, runCustom);
      }
      if (!outcome.ok) {
        return this.makeResult(target, 'runtime_error', outcome.stdout, outcome.stderr, outcome.executionMs, 0, runCustom);
      }
      const passed = runCustom
        ? true
        : outputsMatch(outcome.stdout, target?.expectedOutput ?? '');
      const memoryKb = 1024 + outcome.stdout.length % 2_048;
      return this.makeResult(
        target,
        passed ? 'passed' : 'wrong_answer',
        outcome.stdout,
        passed ? '' : 'Kết quả in ra chưa khớp với đáp án mong đợi.',
        outcome.executionMs,
        memoryKb,
        runCustom,
      );
    });

    const first = outcomes[0];
    return {
      results,
      stdout: first?.stdout,
      stderr: outcomes.find((outcome) => !outcome.ok)?.stderr,
    };
  }

  /** Chạy code trong worker; terminate khi quá thời gian (chống vòng lặp vô hạn) */
  private runInWorker(code: string, input: string): Promise<WorkerOutcome> {
    const timeoutMs = this.options.workerTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    const createWorker = this.options.createWorker ?? defaultCreateWorker;
    const started = Date.now();

    return new Promise<WorkerOutcome>((resolve) => {
      let settled = false;
      let worker: Worker;
      try {
        worker = createWorker();
      } catch {
        resolve({ ok: false, stdout: '', stderr: 'Không khởi tạo được Web Worker.', executionMs: 0, timedOut: false, syntaxError: false });
        return;
      }

      const finish = (outcome: WorkerOutcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.terminate();
        resolve(outcome);
      };

      const timer = setTimeout(
        () => finish({ ok: false, stdout: '', stderr: 'Quá thời gian chạy cho phép.', executionMs: Date.now() - started, timedOut: true, syntaxError: false }),
        timeoutMs,
      );

      worker.onmessage = (event: MessageEvent<{ ok: boolean; stdout: string; stderr: string; executionMs: number }>) => {
        const data = event.data;
        finish({
          ok: data.ok,
          stdout: data.stdout,
          stderr: data.stderr,
          executionMs: data.executionMs ?? Date.now() - started,
          timedOut: false,
          syntaxError: /^\s*SyntaxError/.test(data.stderr ?? ''),
        });
      };
      worker.onerror = (event) => {
        finish({ ok: false, stdout: '', stderr: event.message || 'Lỗi không xác định trong worker.', executionMs: Date.now() - started, timedOut: false, syntaxError: false });
      };

      worker.postMessage({ id: createId('js'), code, input, maxOutputChars: this.maxOutputChars });
    });
  }

  /* --------------------------------- SQL --------------------------------- */

  private async evaluateSql(
    problem: JudgeProblem,
    request: JudgeRequest,
    cases: JudgeTestCase[],
    runCustom: boolean,
  ): Promise<{ results: TestCaseResult[]; compileError?: string; stdout?: string; stderr?: string }> {
    if (runCustom) {
      const outcome = await runSql({ setup: problem.sqlSetup, sql: request.code });
      if (!outcome.ok) {
        return { results: [], compileError: outcome.error ?? 'Lỗi truy vấn SQL.', stderr: outcome.error };
      }
      const memoryKb = 2048 + (outcome.text.length % 1_024);
      return {
        results: [
          {
            testCaseId: 'custom',
            index: 0,
            isHidden: false,
            status: 'passed',
            input: request.customInput ?? '',
            expectedOutput: null,
            actualOutput: outcome.text,
            stderr: null,
            executionMs: outcome.executionMs,
            memoryKb,
            weight: 0,
            earnedWeight: 0,
          },
        ],
        stdout: outcome.text,
      };
    }

    const results: TestCaseResult[] = [];
    let compileError: string | undefined;
    let stdout: string | undefined;

    for (const testCase of cases) {
      const outcome = await runSql({ setup: testCase.sqlSetup ?? problem.sqlSetup, sql: request.code });
      if (!outcome.ok) {
        const errorMessage = outcome.error ?? 'Lỗi truy vấn SQL.';
        compileError = compileError ?? errorMessage;
        results.push(this.makeResult(testCase, 'compile_error', null, errorMessage, outcome.executionMs, 0, false));
        continue;
      }
      stdout = outcome.text;
      const passed = compareSqlResult(outcome.text, testCase.expectedOutput, testCase.ignoreOrder);
      results.push(
        this.makeResult(
          testCase,
          passed ? 'passed' : 'wrong_answer',
          outcome.text,
          passed ? '' : 'Tập kết quả trả về chưa khớp với đáp án mong đợi.',
          outcome.executionMs,
          2048 + (outcome.text.length % 1_024),
          false,
        ),
      );
    }

    return { results, compileError, stdout };
  }

  /* ------------------------------ Mô phỏng ------------------------------ */

  private evaluateSimulated(
    problem: JudgeProblem,
    request: JudgeRequest,
    cases: JudgeTestCase[],
    runCustom: boolean,
  ): { results: TestCaseResult[]; compileError?: string; stderr?: string } {
    const compile = simulateCompile(request.language, request.code);
    if (!compile.ok) {
      return {
        results: cases.map((testCase) =>
          this.makeResult(testCase, 'compile_error', null, compile.compileError ?? '', 0, 0, runCustom),
        ),
        compileError: compile.compileError,
      };
    }

    const structure = checkSimulatedStructure(
      request.code,
      problem.requiredFunctions || problem.requiredKeywords || problem.forbiddenKeywords
        ? {
            requiredFunctions: problem.requiredFunctions,
            requiredKeywords: problem.requiredKeywords,
            forbiddenKeywords: problem.forbiddenKeywords,
          }
        : undefined,
      problem.starterCode,
    );

    const status: TestCaseStatus = structure.ok ? 'passed' : 'wrong_answer';
    const note = structure.ok
      ? '(chấm mô phỏng: đạt kiểm tra cấu trúc)'
      : `(chấm mô phỏng) ${structure.detail ?? 'Chưa đạt kiểm tra cấu trúc.'}`;

    if (runCustom) {
      return {
        results: [
          {
            testCaseId: 'custom',
            index: 0,
            isHidden: false,
            status,
            input: request.customInput ?? '',
            expectedOutput: null,
            actualOutput: status === 'passed' ? note : null,
            stderr: status === 'passed' ? null : note,
            executionMs: simulatedExecutionMs(request.code, 0),
            memoryKb: simulatedMemoryKb(request.code, 0),
            weight: 0,
            earnedWeight: 0,
          },
        ],
        stderr: status === 'passed' ? undefined : note,
      };
    }

    return {
      results: cases.map((testCase, index) =>
        this.makeResult(
          testCase,
          status,
          status === 'passed' ? testCase.expectedOutput : null,
          status === 'passed' ? '' : note,
          simulatedExecutionMs(request.code, index),
          simulatedMemoryKb(request.code, index),
          false,
        ),
      ),
      stderr: status === 'passed' ? undefined : note,
    };
  }

  /* --------------------------- Tạo kết quả test --------------------------- */

  private makeResult(
    testCase: JudgeTestCase | undefined,
    status: TestCaseStatus,
    actualOutput: string | null,
    stderr: string,
    executionMs: number,
    memoryKb: number,
    runCustom: boolean,
  ): TestCaseResult {
    const isHidden = testCase?.isHidden ?? false;
    const weight = testCase?.weight ?? 0;
    const hideData = isHidden && !runCustom;

    return {
      testCaseId: testCase?.id ?? 'custom',
      index: testCase?.index ?? 0,
      isHidden,
      status,
      input: hideData ? null : (testCase?.input ?? null),
      expectedOutput: hideData ? null : (testCase?.expectedOutput ?? null),
      actualOutput: hideData ? null : actualOutput,
      stderr: stderr ? truncateOutput(stderr, this.maxOutputChars) : null,
      executionMs,
      memoryKb,
      weight,
      earnedWeight: status === 'passed' ? weight : 0,
      explanation: hideData ? undefined : testCase?.explanation,
    };
  }
}

/** Tạo provider chấm bài mock với bảng tra bài cho trước */
export function createMockJudgeProvider(options: MockJudgeOptions): MockJudgeProvider {
  return new MockJudgeProvider(options);
}

export type { CodeLanguage };
