import { env } from '@/lib/env';
import { getJudgeProblem, mockCodeProblems } from '@/services/mock/data/code';
import type { CodeProblemDetail } from '@/types';
import { createHttpJudgeProvider } from './http-judge';
import { createMockJudgeProvider, MockJudgeProvider } from './mock-judge';
import type { JudgeProblem, JudgeProblemLookup, JudgeTestCase, JudgeProvider } from './types';

/**
 * Mốc 7b.1: tra bài bao gồm cả bài giảng viên vừa tạo/cập nhật trong phiên mock
 * (được push vào `mockCodeProblems` nhưng không nằm trong testCaseMap của seed).
 * Trong bản thật, backend sẽ trả test ẩn về cho provider HTTP.
 */
const judgeProblemLookup: JudgeProblemLookup = (problemId) => {
  /* Ưu tiên bài do giảng viên tạo/cập nhật trong phiên: chúng nằm trong mockCodeProblems
     kèm mảng testCases thật, trong khi testCaseMap của seed không có id này. */
  const runtimeProblem = (mockCodeProblems as CodeProblemDetail[]).find(
    (problem) => problem.id === problemId && Array.isArray(problem.testCases) && problem.testCases.length > 0,
  );
  if (runtimeProblem) {
    const testCases: JudgeTestCase[] = (runtimeProblem.testCases ?? []).map((testCase) => ({
      id: testCase.id,
      index: testCase.index,
      input: testCase.input,
      expectedOutput: testCase.expectedOutput,
      isHidden: testCase.isHidden,
      weight: testCase.weight,
      timeLimitMs: testCase.timeLimitMs,
      memoryLimitMb: testCase.memoryLimitMb,
      ignoreOrder: testCase.ignoreOrder,
      sqlSetup: testCase.sqlSetup,
      explanation: testCase.explanation,
    }));
    return {
      id: runtimeProblem.id,
      title: runtimeProblem.title,
      language: runtimeProblem.languages[0] ?? 'c',
      judgeKind: runtimeProblem.judgeKind,
      starterCode: runtimeProblem.starterCode[0]?.code,
      solutionCode: runtimeProblem.solutionCode?.[0]?.code,
      testCases,
    };
  }
  return getJudgeProblem(problemId);
};

/**
 * Điểm chọn provider chấm bài dùng chung (mốc 5, mục 1).
 *
 * - `NEXT_PUBLIC_USE_MOCK=true` → `MockJudgeProvider` (Worker / sql.js / mô phỏng).
 * - ngược lại → provider HTTP gọi sandbox phía server.
 *
 * Mọi thành phần trong ứng dụng chỉ import `judgeProvider`, không tự tạo provider.
 */
export const judgeProvider: JudgeProvider = env.useMock
  ? createMockJudgeProvider({ getProblem: judgeProblemLookup })
  : createHttpJudgeProvider();

export { MockJudgeProvider, createMockJudgeProvider } from './mock-judge';
export { createHttpJudgeProvider } from './http-judge';
export type { JudgeProblem, JudgeProblemLookup, JudgeProvider, JudgeTestCase } from './types';
