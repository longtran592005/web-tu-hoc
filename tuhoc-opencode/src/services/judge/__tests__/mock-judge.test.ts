import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockJudgeProvider } from '@/services/judge/mock-judge';
import type { JudgeProblem, JudgeTestCase } from '@/services/judge/types';
import type { TestCaseResult } from '@/types';

/**
 * Kiểm thử **tầng chấm bài** (mốc 5, mục 1 & 7) với Web Worker GIẢ.
 *
 * Worker giả cho phép kiểm chứng các quy tắc quan trọng mà không cần trình duyệt:
 * - mã chạy thật bằng `solve(input)` hoặc `console.log` (đúng hợp đồng sandbox);
 * - vòng lặp vô hạn bị **terminate** và báo `time_limit`;
 * - lỗi cú pháp ⇒ `compile_error` cho mọi test;
 * - **test ẩn không bao giờ trả dữ liệu đầu vào/đáp án cho giao diện**.
 */

/** Worker giả chạy code JS ngay trong tiến trình test, mô phỏng hợp đồng sandbox */
function createFakeWorker(): Worker {
  const worker = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null as ((event: ErrorEvent) => void) | null,
    postMessage: (message: { code: string; input: string; maxOutputChars: number }) => {
      const logs: string[] = [];
      const sandboxConsole = { log: (...args: unknown[]) => logs.push(args.map((value) => String(value)).join(' ')) };
      try {
        const runner = new Function(
          'input',
          'console',
          '"use strict";\n' + `${message.code}\n` + ';if (typeof solve === "function") { return solve(input); }\nreturn undefined;',
        );
        const result = runner(message.input, sandboxConsole);
        const stdout = result !== undefined ? String(result) : logs.join('\n');
        setTimeout(() => worker.onmessage?.({ data: { ok: true, stdout, stderr: '', executionMs: 1 } } as MessageEvent), 0);
      } catch (error) {
        const stderr = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        setTimeout(
          () => worker.onmessage?.({ data: { ok: false, stdout: logs.join('\n'), stderr, executionMs: 1 } } as MessageEvent),
          0,
        );
      }
    },
    terminate: vi.fn(),
  };
  return worker as unknown as Worker;
}

function testCase(overrides: Partial<JudgeTestCase> = {}): JudgeTestCase {
  return {
    id: 'tc_1',
    index: 0,
    input: '2 3',
    expectedOutput: '5',
    isHidden: false,
    weight: 1,
    timeLimitMs: 2_000,
    memoryLimitMb: 64,
    ...overrides,
  };
}

function problem(overrides: Partial<JudgeProblem> = {}): JudgeProblem {
  return {
    id: 'code_demo',
    title: 'Bài demo',
    language: 'javascript',
    judgeKind: 'worker',
    starterCode: 'function solve(input) {\n  // Viết mã của bạn ở đây\n}',
    testCases: [testCase()],
    ...overrides,
  };
}

function visible(result: TestCaseResult) {
  return { input: result.input, expectedOutput: result.expectedOutput, actualOutput: result.actualOutput };
}

beforeEach(() => {
  /* jsdom không cài đặt `Worker`; lớp giả dưới đây chỉ cần TỒN TẠI vì provider luôn
     dùng `createWorker` được tiêm (không khởi tạo trực tiếp). */
  vi.stubGlobal('Worker', class StubWorker {});
});

describe('mock-judge · chấm JavaScript bằng Worker giả', () => {
  it('đạt khi kết quả khớp đáp án và tính điểm theo trọng số', async () => {
    const provider = createMockJudgeProvider({ getProblem: () => problem(), createWorker: createFakeWorker });
    const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'function solve(input) { return 5; }', mode: 'submit' });
    expect(result.status).toBe('accepted');
    expect(result.passedCount).toBe(1);
    expect(result.score).toBe(1);
    expect(result.maxScore).toBe(1);
    expect(result.simulated).toBe(false);
  });

  it('sai kết quả thì test không được điểm nhưng vẫn xem được dữ liệu', async () => {
    const provider = createMockJudgeProvider({ getProblem: () => problem(), createWorker: createFakeWorker });
    const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'function solve() { return 6; }', mode: 'submit' });
    expect(result.status).toBe('wrong_answer');
    expect(result.score).toBe(0);
    const [first] = result.results;
    expect(visible(first!)).toEqual({ input: '2 3', expectedOutput: '5', actualOutput: '6' });
  });

  it('chấp nhận output qua console.log khi không có hàm solve', async () => {
    const provider = createMockJudgeProvider({ getProblem: () => problem(), createWorker: createFakeWorker });
    const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'console.log("5");', mode: 'submit' });
    expect(result.status).toBe('accepted');
  });

  it('lỗi cú pháp ⇒ compile_error cho MỌI test', async () => {
    const cases = [testCase(), testCase({ id: 'tc_2', index: 1, input: '1 1', expectedOutput: '2' })];
    const provider = createMockJudgeProvider({ getProblem: () => problem({ testCases: cases }), createWorker: createFakeWorker });
    const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'function solve( {', mode: 'submit' });
    expect(result.status).toBe('compile_error');
    expect(result.compileError).toBeTruthy();
    expect(result.results.every((item) => item.status === 'compile_error')).toBe(true);
  });

  it('test ẩn bị che dữ liệu (chỉ còn trạng thái)', async () => {
    const cases = [testCase(), testCase({ id: 'tc_hidden', index: 1, input: '9 9', expectedOutput: '18', isHidden: true, weight: 3 })];
    const provider = createMockJudgeProvider({ getProblem: () => problem({ testCases: cases }), createWorker: createFakeWorker });
    const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'function solve(input) { const [a, b] = input.split(" ").map(Number); return a + b; }', mode: 'submit' });
    expect(result.status).toBe('accepted');
    const hidden = result.results.find((item) => item.isHidden)!;
    expect(hidden.status).toBe('passed');
    expect(visible(hidden)).toEqual({ input: null, expectedOutput: null, actualOutput: null });
    const shown = result.results.find((item) => !item.isHidden)!;
    expect(shown.input).toBe('2 3');
    expect(result.score).toBe(4);
  });

  it('lần CHẠY THỬ không tính điểm', async () => {
    const provider = createMockJudgeProvider({ getProblem: () => problem(), createWorker: createFakeWorker });
    const result = await provider.run({ problemId: 'code_demo', language: 'javascript', code: 'function solve() { return 5; }', mode: 'run' });
    expect(result.score).toBe(0);
    expect(result.maxScore).toBe(0);
    expect(result.passedCount).toBe(1);
  });
});

describe('mock-judge · chống treo bằng terminate', () => {
  it('vòng lặp vô hạn bị ngắt thành time_limit và worker bị terminate', async () => {
    const terminate = vi.fn();
    const hangingWorker = {
      onmessage: null,
      onerror: null,
      postMessage: () => {
        /* cố tình không bao giờ trả lời — mô phỏng `while (true) {}` */
      },
      terminate,
    } as unknown as Worker;

    const provider = createMockJudgeProvider({
      getProblem: () => problem(),
      createWorker: () => hangingWorker,
      workerTimeoutMs: 20,
    });
    const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'function solve() { while (true) {} }', mode: 'submit' });
    expect(result.status).toBe('time_limit');
    expect(result.results[0]?.status).toBe('time_limit');
    expect(terminate).toHaveBeenCalled();
  });

  it('không hỗ trợ Web Worker ⇒ báo lỗi chạy, KHÔNG coi là đạt', async () => {
    vi.stubGlobal('Worker', undefined);
    try {
      const provider = createMockJudgeProvider({ getProblem: () => problem() });
      const result = await provider.submit({ problemId: 'code_demo', language: 'javascript', code: 'function solve() { return 5; }', mode: 'submit' });
      expect(result.status).toBe('runtime_error');
      expect(result.stderr).toContain('Web Worker');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('mock-judge · ngôn ngữ mô phỏng', () => {
  it('bài C++ chấm mô phỏng và gắn cờ simulated', async () => {
    const provider = createMockJudgeProvider({
      getProblem: () => problem({ judgeKind: 'simulated', requiredKeywords: ['return'] }),
      createWorker: createFakeWorker,
    });
    const ok = await provider.submit({ problemId: 'code_demo', language: 'cpp', code: 'int main() { return 0; }', mode: 'submit' });
    expect(ok.simulated).toBe(true);
    expect(ok.judgeKind).toBe('simulated');
    expect(ok.status).toBe('accepted');

    const missingKeyword = await provider.submit({ problemId: 'code_demo', language: 'cpp', code: 'int main() { int x = 0; }', mode: 'submit' });
    expect(missingKeyword.status).toBe('wrong_answer');
  });

  it('bài không tồn tại ⇒ runtime_error kèm thông báo', async () => {
    const provider = createMockJudgeProvider({ getProblem: () => undefined });
    const result = await provider.submit({ problemId: 'khong_ton_tai', language: 'javascript', code: 'x', mode: 'submit' });
    expect(result.status).toBe('runtime_error');
    expect(result.compileError).toContain('Không tìm thấy bài');
  });
});
