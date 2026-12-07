import { CODE_JUDGE } from '@/lib/constants';
import { hashCode } from '@/lib/id';
import type { CodeLanguage, CodeProblem, CodeProblemDetail, CodeProblemStarterCode, CodeTestCase, DifficultyLevel, ID, JudgeKind, ProblemSimulationRules } from '@/types';
import type { JudgeProblem, JudgeTestCase } from '@/services/judge/types';
import { codeProblemSeeds } from './code-seeds';

/**
 * **Kho bài luyện code** của mốc 5 (mục 2).
 *
 * - Mỗi bài gắn `conceptId` (kho khái niệm mốc 4) + `courseId` ⇒ cập nhật mức thành
 *   thạo và gợi ý "bài nên làm tiếp" **không cần AI**.
 * - Test **ẩn** và **lời giải tham khảo** KHÔNG nằm trong `mockCodeProblems`; chúng
 *   chỉ được `getJudgeProblem` trả cho tầng chấm. Giao diện chỉ nhận test công khai
 *   (xem `code.mock.ts`). Ở chế độ thật, backend phải giữ hai phần này phía server.
 */

export interface CodeTestSeed {
  input: string;
  output: string;
  hidden?: boolean;
  weight?: number;
  ignoreOrder?: boolean;
  explanation?: string;
  /** SQL: schema + dữ liệu mẫu riêng cho test này */
  sqlSetup?: string;
}

export interface CodeProblemSeed {
  id: string;
  slug: string;
  title: string;
  courseId: ID;
  chapter: number;
  chapterTitle: string;
  conceptId: ID;
  topic: string;
  difficulty: DifficultyLevel;
  /** Cách chấm trong bản demo */
  judgeKind: JudgeKind;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: Array<{ input: string; output: string; explanation?: string }>;
  /** Đúng ba tầng: Gợi ý 1, Gợi ý 2, Hướng giải (tầng 3) */
  hints: [string, string, string];
  solutionApproach: string;
  starter: Partial<Record<CodeLanguage, string>>;
  solution: Partial<Record<CodeLanguage, string>>;
  tests: CodeTestSeed[];
  tags: string[];
  estimatedMinutes: number;
  languages?: CodeLanguage[];
  simulationRules?: ProblemSimulationRules;
  /** SQL: schema + dữ liệu mẫu dùng cho mọi test (test có thể ghi đè) */
  sqlSetup?: string;
  minSubmissionsForSolution?: number;
}

const COURSE_INFO: Record<ID, { name: string; shortName: string }> = {
  crs_dsa: { name: 'Cấu trúc dữ liệu và Giải thuật', shortName: 'CTDL & GT' },
  crs_db: { name: 'Cơ sở dữ liệu', shortName: 'CSDL' },
  crs_c: { name: 'Lập trình C', shortName: 'Lập trình C' },
  crs_java: { name: 'Lập trình hướng đối tượng (Java)', shortName: 'OOP Java' },
  crs_py: { name: 'Lập trình Python', shortName: 'Python' },
  crs_web: { name: 'Lập trình Web', shortName: 'Web' },
};

/** Khớp công thức `chapterIdOf` của mốc 4 (concepts/questions) */
export function codeChapterIdOf(courseId: ID, chapter: number): ID {
  return `ch_${courseId.replace('crs_', '')}_${chapter}`;
}

/** Nhãn hiển thị của từng ngôn ngữ — dùng chung cho danh sách, editor và bộ lọc */
export const CODE_LANGUAGE_LABEL: Record<CodeLanguage, string> = {
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  python: 'Python',
  sql: 'SQL',
  javascript: 'JavaScript',
};

/** Phần mở rộng tệp gợi ý của từng ngôn ngữ (hiển thị trên tab editor) */
export const CODE_LANGUAGE_EXTENSION: Record<CodeLanguage, string> = {
  c: 'main.c',
  cpp: 'main.cpp',
  java: 'Main.java',
  python: 'main.py',
  sql: 'query.sql',
  javascript: 'main.js',
};

const PROBLEM_CREATED_AT = '2026-01-20T08:00:00.000Z';

function deterministicStats(seed: CodeProblemSeed): { total: number; accepted: number; avgAttempts: number } {
  const base = Number.parseInt(hashCode(seed.id), 36) % 900;
  const total = 120 + base;
  const acceptance = 0.35 + (base % 40) / 100;
  return {
    total,
    accepted: Math.round(total * acceptance),
    avgAttempts: Math.round((1.6 + (base % 25) / 10) * 10) / 10,
  };
}

function toTestCase(seed: CodeProblemSeed, test: CodeTestSeed, index: number): CodeTestCase {
  return {
    id: `${seed.id}_t${index + 1}`,
    problemId: seed.id,
    index,
    input: test.input,
    expectedOutput: test.output,
    isHidden: test.hidden ?? false,
    weight: test.weight ?? 1,
    timeLimitMs: CODE_JUDGE.defaultTimeLimitMs,
    memoryLimitMb: CODE_JUDGE.defaultMemoryMb,
    explanation: test.explanation,
    ignoreOrder: test.ignoreOrder,
    sqlSetup: test.sqlSetup ?? seed.sqlSetup,
  };
}

function toProblem(seed: CodeProblemSeed): CodeProblem {
  const course = COURSE_INFO[seed.courseId] ?? { name: seed.courseId, shortName: seed.courseId };
  const stats = deterministicStats(seed);
  const starterCode = (Object.entries(seed.starter) as Array<[CodeLanguage, string]>).map(([language, code]) => ({
    language,
    code,
  }));
  const solutionCode = (Object.entries(seed.solution) as Array<[CodeLanguage, string]>).map(([language, code]) => ({
    language,
    code,
  }));

  return {
    id: seed.id,
    slug: seed.slug,
    title: seed.title,
    statement: seed.statement,
    inputFormat: seed.inputFormat,
    outputFormat: seed.outputFormat,
    constraints: seed.constraints,
    examples: seed.examples,
    hints: seed.hints.map((content, index) => ({ level: (index + 1) as 1 | 2 | 3, content })),
    solutionApproach: seed.solutionApproach,
    solutionCode,
    courseId: seed.courseId,
    courseName: course.name,
    courseShortName: course.shortName,
    chapterId: codeChapterIdOf(seed.courseId, seed.chapter),
    chapterTitle: seed.chapterTitle,
    conceptId: seed.conceptId,
    topic: seed.topic,
    difficulty: seed.difficulty,
    languages: seed.languages ?? starterCode.map((item) => item.language),
    judgeKind: seed.judgeKind,
    simulationRules: seed.simulationRules,
    sqlSetup: seed.sqlSetup,
    starterCode,
    tags: seed.tags,
    totalSubmissions: stats.total,
    acceptedSubmissions: stats.accepted,
    acceptanceRate: Math.round((stats.accepted / stats.total) * 100),
    averageAttempts: stats.avgAttempts,
    createdBy: 'teacher',
    approved: true,
    isOfficial: true,
    estimatedMinutes: seed.estimatedMinutes,
    minSubmissionsForSolution: seed.minSubmissionsForSolution ?? CODE_JUDGE.defaultMinSubmissionsForSolution,
    createdAt: PROBLEM_CREATED_AT,
    userStatus: 'not-started',
    userAttemptCount: 0,
    hintsUsed: [],
    solutionViewed: false,
    nextHintLevel: 1,
    canViewSolution: false,
    cooldownSeconds: 0,
  };
}

/** Danh sách bài (KHÔNG chứa test ẩn hay lời giải) */
export const mockCodeProblems: CodeProblem[] = codeProblemSeeds.map(toProblem);

/** Test của từng bài (kể cả test ẩn) — chỉ tầng chấm dùng */
const testCaseMap = new Map<ID, CodeTestCase[]>(
  codeProblemSeeds.map((seed) => [seed.id, seed.tests.map((test, index) => toTestCase(seed, test, index))]),
);

/** Lời giải tham khảo — chỉ tầng chấm dùng */
const secretMap = new Map<ID, { solution: Partial<Record<CodeLanguage, string>> }>(
  codeProblemSeeds.map((seed) => [seed.id, { solution: seed.solution }]),
);

export function findMockCodeProblem(id: ID): CodeProblem | undefined {
  return mockCodeProblems.find((problem) => problem.id === id);
}

export function findMockCodeProblemBySlug(slug: string): CodeProblem | undefined {
  return mockCodeProblems.find((problem) => problem.slug === slug);
}

/** Test công khai của một bài (dùng cho tab Đề bài và chạy thử) */
export function publicTestCasesOf(problemId: ID): CodeTestCase[] {
  const custom = findMockCodeProblem(problemId) as CodeProblemDetail | undefined;
  const list = testCaseMap.get(problemId) ?? custom?.testCases ?? [];
  return list.filter((testCase) => !testCase.isHidden);
}

/** Toàn bộ test case của bài (bao gồm test ẩn — CHỈ hiển thị cho giảng viên/admin) */
export function allTestCasesOf(problemId: ID): CodeTestCase[] {
  const custom = findMockCodeProblem(problemId) as CodeProblemDetail | undefined;
  return testCaseMap.get(problemId) ?? custom?.testCases ?? [];
}

/** Lời giải tham khảo đầy đủ theo ngôn ngữ (CHỈ hiển thị cho giảng viên/admin) */
export function fullSolutionOf(problemId: ID): CodeProblemStarterCode[] {
  const seed = codeProblemSeeds.find((s) => s.id === problemId);
  if (seed) {
    return Object.entries(seed.solution).map(([language, code]) => ({
      language: language as CodeLanguage,
      code: code ?? '',
    }));
  }
  const custom = findMockCodeProblem(problemId) as CodeProblemDetail | undefined;
  return custom?.solutionCode ?? [];
}

/** Số test ẩn của một bài (chỉ để hiển thị "còn N test ẩn") */
export function hiddenTestCaseCount(problemId: ID): number {
  const custom = findMockCodeProblem(problemId) as CodeProblemDetail | undefined;
  const list = testCaseMap.get(problemId) ?? custom?.testCases ?? [];
  return list.filter((testCase) => testCase.isHidden).length;
}

/** Lời giải tham khảo theo ngôn ngữ (dùng cho guard chống lộ lời giải) */
export function solutionCodeOf(problemId: ID): string[] {
  const secret = secretMap.get(problemId);
  if (secret) {
    return Object.values(secret.solution).filter((code): code is string => Boolean(code));
  }
  const custom = findMockCodeProblem(problemId) as CodeProblemDetail | undefined;
  return (custom?.solutionCode ?? []).map((s) => s.code).filter(Boolean);
}

/** Bảng tra bài cho tầng chấm (bao gồm test ẩn + lời giải) */
export function getJudgeProblem(problemId: ID): JudgeProblem | undefined {
  const problem = findMockCodeProblem(problemId);
  if (!problem) return undefined;
  const testCases = testCaseMap.get(problemId) ?? [];

  return {
    id: problem.id,
    title: problem.title,
    language: problem.languages[0] ?? 'c',
    judgeKind: problem.judgeKind,
    sqlSetup: problem.sqlSetup,
    starterCode: problem.starterCode[0]?.code,
    solutionCode: solutionCodeOf(problemId)[0],
    requiredFunctions: problem.simulationRules?.requiredFunctions,
    requiredKeywords: problem.simulationRules?.requiredKeywords,
    forbiddenKeywords: problem.simulationRules?.forbiddenKeywords,
    testCases: testCases.map<JudgeTestCase>((testCase) => ({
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
    })),
  };
}
