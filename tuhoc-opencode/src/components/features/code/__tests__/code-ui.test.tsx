import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { TestResultTable } from '../test-result-table';
import { HintPanel } from '../hint-panel';
import { AiExplainPanel } from '../ai-explain-panel';
import { findMockCodeProblem } from '@/services/mock/data/code';
import { db, resetMockDb } from '@/services/mock/db';
import { __resetHydrationForTests, currentAiQuotaRemaining } from '@/services/mock/ai.mock';
import { __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import type { CodeProblem, TestCaseResult } from '@/types';

/**
 * Kiểm thử **giao diện luyện code** (mốc 5, mục 7).
 *
 * Trọng tâm là ba quy tắc người học nhìn thấy:
 *  1. **Test ẩn chỉ hiện `*`** — không bao giờ lộ dữ liệu vào/đáp án.
 *  2. **Gợi ý mở theo tầng** — nút bị khoá kèm lý do, mở phải qua hộp thoại xác nhận.
 *  3. **AI giải thích lỗi** — xem trước đúng dữ liệu gửi đi và tốn 1 lượt AI thật.
 */

/* --------------------------------- Fixtures --------------------------------- */

function testResult(overrides: Partial<TestCaseResult> = {}): TestCaseResult {
  return {
    testCaseId: 't_1',
    index: 0,
    isHidden: false,
    status: 'passed',
    input: '2 3',
    expectedOutput: '5',
    actualOutput: '5',
    stderr: null,
    executionMs: 3,
    memoryKb: 1024,
    weight: 1,
    earnedWeight: 1,
    ...overrides,
  };
}

function problem(overrides: Partial<CodeProblem> = {}): CodeProblem {
  return {
    id: 'cp_c_01',
    slug: 'c-tong-mang',
    title: 'Tính tổng các phần tử của mảng',
    statement: 'Cho một mảng số nguyên gồm **n** phần tử.',
    inputFormat: 'Dòng 1: n. Dòng 2: n số nguyên.',
    outputFormat: 'Một số nguyên là tổng.',
    constraints: '1 ≤ n ≤ 1000.',
    examples: [{ input: '5\\n1 2 3 4 5', output: '15' }],
    hints: [
      { level: 1, content: 'Duyệt từng phần tử và cộng dồn vào biến tổng.' },
      { level: 2, content: 'Khởi tạo biến tổng bằng 0 trước vòng lặp.' },
    ],
    solutionApproach: 'Cộng dồn từng phần tử.',
    solutionCode: [],
    courseId: 'crs_c',
    courseName: 'Kỹ thuật lập trình C',
    courseShortName: 'C',
    chapterId: 'ch_c_3',
    chapterTitle: 'Chương 3. Mảng và chuỗi',
    conceptId: 'cpt_c_array_string',
    topic: 'Mảng',
    difficulty: 'easy',
    languages: ['c', 'cpp'],
    judgeKind: 'simulated',
    starterCode: [{ language: 'c', code: 'int tinhTong(int a[], int n) { return 0; }' }],
    tags: ['mảng'],
    totalSubmissions: 120,
    acceptedSubmissions: 84,
    acceptanceRate: 0.7,
    averageAttempts: 1.8,
    createdBy: 'system',
    approved: true,
    isOfficial: true,
    estimatedMinutes: 20,
    minSubmissionsForSolution: 2,
    createdAt: '2026-01-05T00:00:00.000Z',
    userStatus: 'not-started',
    userAttemptCount: 0,
    hintsUsed: [],
    solutionViewed: false,
    nextHintLevel: 1,
    canViewSolution: false,
    cooldownSeconds: 0,
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
  db.currentUserId = 'usr_student_01';
});

/* ============================== BẢNG KẾT QUẢ TEST ============================== */

describe('TestResultTable · bảng kết quả từng test', () => {
  it('hiện dữ liệu của test công khai nhưng che hoàn toàn test ẩn', () => {
    renderWithProviders(
      <TestResultTable
        results={[
          testResult(),
          /* Cố tình để lộ dữ liệu để kiểm chứng giao diện vẫn che */
          testResult({ testCaseId: 't_2', index: 1, isHidden: true, status: 'wrong_answer', input: '9 9', expectedOutput: '18', actualOutput: '17', weight: 3, earnedWeight: 0 }),
        ]}
      />,
    );

    expect(screen.getByText('2 3')).toBeInTheDocument();
    expect(screen.getByText('Đạt')).toBeInTheDocument();
    expect(screen.getByText('Sai')).toBeInTheDocument();

    /* Test ẩn: chỉ còn dấu * ở cột dữ liệu vào và mong đợi */
    expect(screen.queryByText('9 9')).toBeNull();
    expect(screen.queryByText('18')).toBeNull();
    expect(screen.getAllByText('*')).toHaveLength(2);
  });

  it('mở chi tiết test ẩn thì chỉ hiện thông báo giữ dữ liệu ở máy chủ', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <TestResultTable results={[testResult({ testCaseId: 't_2', index: 0, isHidden: true, input: '9 9', expectedOutput: '18' })]} />,
    );

    await user.click(screen.getByRole('button', { name: 'Xem chi tiết test 1' }));

    expect(await screen.findByText(/dữ liệu được giữ ở phía máy chủ/)).toBeInTheDocument();
    expect(screen.queryByText('9 9')).toBeNull();
  });

  it('mở chi tiết test công khai thì hiện bảng so sánh mong đợi / thực tế', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <TestResultTable results={[testResult({ status: 'wrong_answer', actualOutput: '4', earnedWeight: 0 })]} />,
    );

    await user.click(screen.getByRole('button', { name: 'Xem chi tiết test 1' }));

    expect(await screen.findByText('Thực tế')).toBeInTheDocument();
    const diffTable = screen.getAllByRole('table').at(-1)!;
    expect(within(diffTable).getByText('5')).toBeInTheDocument();
    expect(within(diffTable).getByText('4')).toBeInTheDocument();
  });

  it('bài chấm mô phỏng luôn ghi rõ số liệu là mô phỏng', () => {
    renderWithProviders(<TestResultTable results={[testResult()]} simulated />);
    expect(screen.getByText(/số mô phỏng/)).toBeInTheDocument();
  });

  it('không có kết quả thì không render bảng', () => {
    const { container } = renderWithProviders(<TestResultTable results={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

/* ============================== GỢI Ý THEO TẦNG ============================== */

describe('HintPanel · gợi ý theo tầng', () => {
  it('khoá gợi ý 2 và lời giải khi chưa mở tầng trước', () => {
    renderWithProviders(<HintPanel problem={problem()} language="c" unlockingLevel={null} onUnlock={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Mở gợi ý 1' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Mở gợi ý 2' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Xem lời giải' })).toBeDisabled();
    expect(screen.getByText('Phải mở gợi ý theo thứ tự 1 → 2 → 3.')).toBeInTheDocument();
    expect(screen.getByText('Hãy mở Gợi ý 2 trước khi xem lời giải.')).toBeInTheDocument();
  });

  it('mở gợi ý phải qua hộp thoại xác nhận rồi mới gọi onUnlock', async () => {
    const user = userEvent.setup();
    const onUnlock = vi.fn();
    renderWithProviders(<HintPanel problem={problem()} language="c" unlockingLevel={null} onUnlock={onUnlock} />);

    await user.click(screen.getByRole('button', { name: 'Mở gợi ý 1' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Mở gợi ý 1?')).toBeInTheDocument();
    expect(onUnlock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Đồng ý mở' }));
    expect(onUnlock).toHaveBeenCalledWith(1);
  });

  it('gợi ý đã mở thì hiện nội dung và mở khoá tầng kế tiếp', () => {
    renderWithProviders(
      <HintPanel problem={problem({ hintsUsed: [1], nextHintLevel: 2 })} language="c" unlockingLevel={null} onUnlock={vi.fn()} />,
    );

    expect(screen.getByText('Đã mở')).toBeInTheDocument();
    expect(screen.getByText('Duyệt từng phần tử và cộng dồn vào biến tổng.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở gợi ý 2' })).toBeEnabled();
    expect(screen.getByText(/Gợi ý 2 sẽ hiện sau khi bạn xác nhận mở/)).toBeInTheDocument();
  });

  it('lời giải yêu cầu đã mở Gợi ý 2 rồi mới xét số lần nộp', () => {
    const { rerender } = renderWithProviders(
      <HintPanel problem={problem({ hintsUsed: [1], userAttemptCount: 0 })} language="c" unlockingLevel={null} onUnlock={vi.fn()} />,
    );
    expect(screen.getByText('Hãy mở Gợi ý 2 trước khi xem lời giải.')).toBeInTheDocument();

    rerender(<HintPanel problem={problem({ hintsUsed: [1, 2], userAttemptCount: 1 })} language="c" unlockingLevel={null} onUnlock={vi.fn()} />);
    expect(screen.getByText('Cần nộp ít nhất 2 lần (bạn đã nộp 1 lần) trước khi xem lời giải.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xem lời giải' })).toBeDisabled();
  });

  it('đủ điều kiện thì mở được lời giải và hiện mã kèm cảnh báo mất điểm thưởng', async () => {
    const user = userEvent.setup();
    const onUnlock = vi.fn();
    renderWithProviders(
      <HintPanel
        problem={problem({ hintsUsed: [1, 2], userAttemptCount: 2, canViewSolution: true, nextHintLevel: 3 })}
        language="c"
        unlockingLevel={null}
        onUnlock={onUnlock}
        solution={{ code: 'int tinhTong(int a[], int n) { return 0; }', approach: 'Cộng dồn.', language: 'c' }}
      />,
    );

    const solutionButton = screen.getByRole('button', { name: 'Xem lời giải' });
    expect(solutionButton).toBeEnabled();
    await user.click(solutionButton);

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Xem lời giải tham khảo?')).toBeInTheDocument();
    expect(within(dialog).getByText('Bạn đã nộp 2 lần cho bài này.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Đồng ý mở' }));
    expect(onUnlock).toHaveBeenCalledWith(3);
  });

  it('đã xem lời giải thì gắn nhãn "Đã xem lời giải"', () => {
    renderWithProviders(
      <HintPanel
        problem={problem({ hintsUsed: [1, 2, 3], solutionViewed: true, nextHintLevel: null })}
        language="cpp"
        unlockingLevel={null}
        onUnlock={vi.fn()}
      />,
    );
    expect(screen.getByText('Đã xem lời giải')).toBeInTheDocument();
    expect(screen.getByText(/Chưa có lời giải tham khảo cho C\+\+/)).toBeInTheDocument();
  });
});

/* ============================== AI GIẢI THÍCH LỖI ============================== */

describe('AiExplainPanel · AI giải thích lỗi', () => {
  const errorOutput = "main.c:3:5: error: expected ';' before '}' token";

  it('xem trước đúng dữ liệu gửi đi trước khi tốn lượt', async () => {
    const user = userEvent.setup();
    const before = currentAiQuotaRemaining();
    renderWithProviders(
      <AiExplainPanel
        problem={findMockCodeProblem('cp_c_01')!}
        language="c"
        code={'int tinhTong(int a[], int n) {\n    int tong = 0\n    return tong;\n}'}
        errorOutput={errorOutput}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'AI giải thích lỗi' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Dữ liệu sẽ gửi cho AI')).toBeInTheDocument();
    expect(within(dialog).getByText('Hành động này tốn 1 lượt AI.')).toBeInTheDocument();
    expect(within(dialog).getByText(/C · bài “Tính tổng các phần tử của mảng”/)).toBeInTheDocument();
    /* Chưa bấm gửi thì chưa tốn lượt nào */
    expect(currentAiQuotaRemaining()).toBe(before);

    await user.click(within(dialog).getByRole('button', { name: 'Gửi và giải thích' }));

    expect(await screen.findByText('Lỗi cú pháp', {}, { timeout: 8_000 })).toBeInTheDocument();
    await waitFor(() => expect(currentAiQuotaRemaining()).toBe(before - 1), { timeout: 4_000 });
  });

  it('gửi lại lỗi y hệt thì dùng lại kho chung miễn phí', async () => {
    const user = userEvent.setup();
    const props = {
      problem: findMockCodeProblem('cp_c_01')!,
      language: 'c' as const,
      code: 'int tinhTong(int a[], int n) {\n    return 0;\n}',
      errorOutput,
    };
    const { unmount } = renderWithProviders(<AiExplainPanel {...props} />);
    await user.click(screen.getByRole('button', { name: 'AI giải thích lỗi' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Gửi và giải thích' }));
    expect(await screen.findByText('Lỗi cú pháp', {}, { timeout: 8_000 })).toBeInTheDocument();
    const afterFirst = currentAiQuotaRemaining();
    unmount();

    /* Lần thứ hai: cùng bài, cùng lỗi ⇒ nhãn "Giải thích có sẵn" và không trừ lượt */
    renderWithProviders(<AiExplainPanel {...props} />);
    await user.click(screen.getByRole('button', { name: 'AI giải thích lỗi' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Gửi và giải thích' }));
    expect(await screen.findByText('Giải thích có sẵn', {}, { timeout: 8_000 })).toBeInTheDocument();
    expect(currentAiQuotaRemaining()).toBe(afterFirst);
  });
});

/* ============================== HỘP THOẠI XÁC NHẬN ============================== */

describe('ConfirmDialog · hộp thoại xác nhận dùng chung', () => {
  it('mở được với mô tả dạng CHUỖI (lỗi cũ của mốc 4) và trả về kết quả xác nhận', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Khôi phục mã gốc?"
        description="Mã hiện tại sẽ bị thay bằng khung mã ban đầu của bài."
        confirmLabel="Khôi phục"
        onConfirm={onConfirm}
      />,
    );

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Khôi phục mã gốc?')).toBeInTheDocument();
    expect(within(dialog).getByText('Mã hiện tại sẽ bị thay bằng khung mã ban đầu của bài.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Khôi phục' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('nhận mô tả dạng phần tử React nhiều dòng', async () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="Xoá bản nháp?"
        description={<span>Thao tác này không thể hoàn tác.</span>}
        destructive
        onConfirm={vi.fn()}
      />,
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Thao tác này không thể hoàn tác.')).toBeInTheDocument();
  });

  it('khoá cả hai nút khi đang xử lý (loading)', async () => {
    render(<ConfirmDialog open loading onOpenChange={vi.fn()} title="Đang gửi" description="Vui lòng chờ." onConfirm={vi.fn()} />);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('button', { name: /Xác nhận/ })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  });
});
