import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { CodeWorkspaceView } from '../code-workspace-view';
import { codeService } from '@/services';
import type { CodeProblemDetail } from '@/types';

vi.mock('../code-editor', () => ({
  CodeEditor: ({
    value,
    onChange,
    getValueRef,
  }: {
    value: string;
    onChange: (next: string) => void;
    getValueRef?: { current: (() => string) | null };
  }) => {
    if (getValueRef) {
      getValueRef.current = () => value;
    }
    return (
      <textarea
        data-testid="mock-code-editor"
        value={value}
        onChange={(e) => {
          if (getValueRef) {
            getValueRef.current = () => e.target.value;
          }
          onChange(e.target.value);
        }}
      />
    );
  },
}));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  Link: ({ children, href }: any) => <a href={href}>{children}</a>,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/code/prob-1',
}));

vi.mock('@/hooks/use-study-tracker', () => ({
  useStudyTracker: () => ({ todayMinutes: 0, pauseReason: null }),
}));

function makeProblem(id: string, starterPy: string, starterC = ''): CodeProblemDetail {
  return {
    id,
    slug: id,
    title: `Problem ${id}`,
    statement: 'Statement',
    inputFormat: 'Input',
    outputFormat: 'Output',
    constraints: '1 <= n <= 10',
    examples: [],
    hints: [],
    solutionApproach: '',
    solutionCode: [],
    courseId: 'CS101',
    courseName: 'CS101',
    courseShortName: 'CS101',
    conceptId: 'c1',
    topic: 'basic',
    difficulty: 'easy',
    languages: starterC ? ['python', 'c'] : ['python'],
    judgeKind: 'worker',
    starterCode: starterC
      ? [
          { language: 'python', code: starterPy },
          { language: 'c', code: starterC },
        ]
      : [{ language: 'python', code: starterPy }],
    tags: [],
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    acceptanceRate: 1,
    averageAttempts: 1,
    createdBy: 'teacher',
    approved: true,
    isOfficial: true,
    estimatedMinutes: 10,
    minSubmissionsForSolution: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    userStatus: 'not-started',
    userAttemptCount: 0,
    hintsUsed: [],
    solutionViewed: false,
    nextHintLevel: 1,
    canViewSolution: false,
    cooldownSeconds: 0,
    testCases: [],
  };
}

describe('CodeWorkspaceView · Chạy thử luôn gửi đúng nội dung editor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('gửi đúng code đang gõ ở lần Chạy thử đầu tiên, khi khôi phục bản gốc và khi đổi bài', async () => {
    const user = userEvent.setup();
    const p1 = makeProblem('prob-1', 'def solve(n):\n    pass', 'int main() { return 0; }');
    const p2 = makeProblem('prob-2', 'def solve(x):\n    return x * 2');

    vi.spyOn(codeService, 'getProblem').mockImplementation(async (id) => (id === 'prob-2' ? p2 : p1));
    vi.spyOn(codeService, 'listSubmissions').mockResolvedValue([]);
    vi.spyOn(codeService, 'getDraft').mockResolvedValue(null);
    vi.spyOn(codeService, 'saveDraft').mockImplementation(async (id, lang, code) => ({
      problemId: id,
      language: lang,
      code,
      updatedAt: new Date().toISOString(),
    }));
    vi.spyOn(codeService, 'clearDraft').mockResolvedValue(undefined);

    const runSpy = vi.spyOn(codeService, 'runCode').mockResolvedValue({
      id: 'run-1',
      problemId: 'prob-1',
      language: 'python',
      mode: 'run',
      judgeKind: 'worker',
      simulated: false,
      status: 'accepted',
      totalMs: 5,
      maxMemoryKb: 1024,
      passedCount: 1,
      totalCount: 1,
      score: 100,
      maxScore: 100,
      results: [],
      createdAt: new Date().toISOString(),
    });

    const view = renderWithProviders(<CodeWorkspaceView problemId="prob-1" />);

    const editor = await screen.findByTestId('mock-code-editor');
    await waitFor(() => expect((editor as HTMLTextAreaElement).value).toBe('def solve(n):\n    pass'));

    // 1. Gõ code mới và bấm Chạy thử ngay ở lần đầu
    await user.clear(editor);
    await user.type(editor, 'def solve(n): return n + 1');
    await user.click(screen.getByRole('button', { name: /Chạy thử/i }));
    await waitFor(() => expect(runSpy).toHaveBeenCalledTimes(1));
    expect(runSpy.mock.calls[0]?.[0]).toMatchObject({
      problemId: 'prob-1',
      language: 'python',
      code: 'def solve(n): return n + 1',
    });

    // 2. Khôi phục mã gốc -> Chạy thử gửi starter
    await user.click(screen.getByRole('button', { name: /Khôi phục/i }));
    await user.click(screen.getByRole('button', { name: /Xác nhận|Khôi phục/i }));
    await waitFor(() => expect((editor as HTMLTextAreaElement).value).toBe('def solve(n):\n    pass'));
    await user.click(screen.getByRole('button', { name: /Chạy thử/i }));
    await waitFor(() => expect(runSpy).toHaveBeenCalledTimes(2));
    expect(runSpy.mock.calls[1]?.[0]?.code).toBe('def solve(n):\n    pass');

    // 3. Đổi bài sang prob-2 -> Chạy thử gửi code của prob-2
    view.rerender(<CodeWorkspaceView problemId="prob-2" />);
    await waitFor(() => expect((screen.getByTestId('mock-code-editor') as HTMLTextAreaElement).value).toBe('def solve(x):\n    return x * 2'));
    await user.click(screen.getByRole('button', { name: /Chạy thử/i }));
    await waitFor(() => expect(runSpy).toHaveBeenCalledTimes(3));
    expect(runSpy.mock.calls[2]?.[0]).toMatchObject({
      problemId: 'prob-2',
      language: 'python',
      code: 'def solve(x):\n    return x * 2',
    });
  });
});
