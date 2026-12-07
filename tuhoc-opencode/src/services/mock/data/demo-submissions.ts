import type { CodeSubmission } from '@/types';
import { dayOffset } from '../mock-utils';
import { mockAuthUsers } from './users';
import { mockCodeProblems } from './code';

/**
 * Bài nộp code mô phỏng cho dữ liệu demo Mốc 8c.
 *
 * Mỗi sinh viên phụ (usr_student_02..13) có ít nhất một bài nộp để màn hình
 * giảng viên/quản trị có dữ liệu thật khi trình diễn. Tất cả bản ghi đều mang
 * `simulated: true`; đây KHÔNG phải bài nộp thật của người dùng hiện tại.
 */

const PROBLEM_IDS = [
  'cp_c_01',
  'cp_c_02',
  'cp_dsa_01',
  'cp_dsa_02',
  'cp_py_01',
  'cp_py_02',
  'cp_java_01',
  'cp_java_02',
  'cp_js_01',
  'cp_js_02',
  'cp_sql_01',
  'cp_sql_02',
];

const STATUSES: CodeSubmission['status'][] = ['accepted', 'wrong_answer', 'accepted', 'time_limit'];

const CODE_SNIPPETS: Record<string, string> = {
  c: 'int giaiBai(int a[], int n) {\n    /* bài nộp mô phỏng */\n    return 0;\n}',
  python: 'def giai_bai(a):\n    # bài nộp mô phỏng\n    return 0',
  java: 'class Solution {\n    // bài nộp mô phỏng\n}',
  javascript: 'function giaiBai(a) {\n  // bài nộp mô phỏng\n  return 0;\n}',
  sql: 'SELECT * FROM demo_submissions;',
};

export const mockDemoCodeSubmissions: CodeSubmission[] = mockAuthUsers
  .filter((user) => user.role === 'student' && user.id !== 'usr_student_01')
  .map((student, index) => {
    const problem = mockCodeProblems.find((item) => item.id === PROBLEM_IDS[index % PROBLEM_IDS.length])!;
    const status = STATUSES[index % STATUSES.length]!;
    const accepted = status === 'accepted';
    const language = problem.languages.includes('python') ? 'python' : problem.languages[0]!;
    const totalCount = problem.judgeKind === 'simulated' ? 5 : 8;
    const passedCount = accepted ? totalCount : Math.max(1, totalCount - 2);
    const when = dayOffset(-(index + 2), 9 + (index % 10), 10 + (index % 40));
    return {
      id: `sub_demo_${student.id.replace('usr_', '')}`,
      problemId: problem.id,
      problemTitle: problem.title,
      courseId: problem.courseId,
      userId: student.id,
      userName: student.fullName,
      language,
      code: CODE_SNIPPETS[language] ?? CODE_SNIPPETS.c!,
      status,
      score: accepted ? 100 : Math.round((passedCount / totalCount) * 100),
      maxScore: 100,
      passedCount,
      totalCount,
      executionMs: 42 + index * 13,
      memoryKb: 1_024 + index * 128,
      judgeKind: problem.judgeKind,
      simulated: true,
      results: Array.from({ length: totalCount }, (_, testIndex) => {
        const passed = testIndex < passedCount;
        const hidden = testIndex >= 3;
        return {
          testCaseId: `${problem.id}_demo_${testIndex + 1}`,
          index: testIndex + 1,
          isHidden: hidden,
          status: passed ? 'passed' : ('wrong_answer' as const),
          input: hidden || testIndex !== 0 ? null : 'demo input',
          expectedOutput: hidden || testIndex !== 0 ? null : 'demo output',
          actualOutput: hidden ? null : passed ? 'demo output' : 'demo output (khác)',
          stderr: null,
          executionMs: 8 + testIndex,
          memoryKb: 512 + testIndex * 16,
          weight: 1,
          earnedWeight: passed ? 1 : 0,
        };
      }),
      submittedAt: when.toISOString(),
      aiExplainUsed: false,
      solutionViewed: false,
      hintsUsed: [],
      attemptNumber: 1 + (index % 3),
    } satisfies CodeSubmission;
  });
