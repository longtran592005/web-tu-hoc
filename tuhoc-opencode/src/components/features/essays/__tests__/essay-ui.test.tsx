import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { EssayComposer } from '../essay-composer';
import { EssayPrecheckPanel } from '../essay-precheck-panel';
import { essaysService } from '@/services';
import { mockEssaysService } from '@/services/mock/essays.mock';
import { findMockEssay } from '@/services/mock/data/essays';
import { db, resetMockDb } from '@/services/mock/db';
import { __resetHydrationForTests, currentAiQuotaRemaining } from '@/services/mock/ai.mock';
import { __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { runEssayPrecheck } from '@/lib/essay-precheck';
import { ESSAY } from '@/lib/constants';
import type { Essay } from '@/types';

/**
 * Kiểm thử **giao diện bài tự luận** (mốc 5, mục 5 & 7).
 *
 * Nguyên tắc bắt buộc phải giữ trên giao diện:
 *  - Tự kiểm tra và nộp bài **miễn phí** (không trừ lượt AI).
 *  - Chỉ tệp `.pdf`/`.docx` trong giới hạn dung lượng mới được nhận.
 *  - Nộp bài phải qua hộp thoại xác nhận.
 */

const assignment: Essay = findMockEssay('ess_net_01')!;

/** Bài viết đủ dài, đủ từ khoá và có nguồn tham khảo */
function longEssay(): string {
  const filler = new Array(30)
    .fill('Mô hình OSI và TCP/IP mô tả cách dữ liệu đi qua các tầng của hệ thống mạng máy tính.')
    .join(' ');
  return [
    'Mở bài: mô hình OSI và TCP/IP là hai mô hình tham chiếu quan trọng trong mạng máy tính.',
    `Thân bài: OSI chia thành 7 tầng, còn TCP/IP gộp lại thành 4 tầng. ${filler}`,
    'Kết luận: hai mô hình giúp chuẩn hoá giao tiếp giữa các hệ thống khác nhau.',
    'Tài liệu tham khảo: [1] Tanenbaum 2021, [2] (Nguyễn, 2023).',
  ].join('\n');
}

beforeEach(() => {
  window.localStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
  db.currentUserId = 'usr_student_01';
});

/* ============================== KHUNG TỰ KIỂM TRA ============================== */

describe('EssayPrecheckPanel · khung tự kiểm tra miễn phí', () => {
  it('ghi rõ miễn phí và không phải điểm chính thức', () => {
    const result = runEssayPrecheck({
      content: longEssay(),
      wordLimitMin: assignment.wordLimitMin,
      wordLimitMax: assignment.wordLimitMax,
      requiredKeywords: assignment.requiredKeywords,
      requiredSections: assignment.requiredSections,
      minReferences: assignment.minReferences,
      maxScore: assignment.maxScore,
    });
    renderWithProviders(<EssayPrecheckPanel result={result} />);

    expect(screen.getByText('Miễn phí — không tốn lượt AI')).toBeInTheDocument();
    expect(screen.getByText(/Điểm tự kiểm tra/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${result.passedCount}/${result.totalCount} tiêu chí đạt`))).toBeInTheDocument();
    expect(screen.getByText(/KHÔNG phải điểm chính thức/)).toBeInTheDocument();
  });
});

/* ================================ TRÌNH SOẠN BÀI ================================ */

describe('EssayComposer · trình soạn bài tự luận', () => {
  it('mở ra ở trạng thái trống, chưa cho nộp và hiện số lượt còn lại', async () => {
    renderWithProviders(
      <EssayComposer assignment={assignment} submissionCount={0} latestSubmission={null} onSubmitted={vi.fn()} />,
    );

    expect(await screen.findByLabelText('Nội dung bài viết (Markdown)')).toBeInTheDocument();
    expect(screen.getByText(/^0 từ/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeDisabled();
    expect(screen.getByText('Còn 3/3 lần nộp')).toBeInTheDocument();
    expect(screen.getByText('Chưa có tệp đính kèm.')).toBeInTheDocument();
  });

  it('đếm từ theo nội dung và tự lưu bản nháp', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <EssayComposer assignment={assignment} submissionCount={0} latestSubmission={null} onSubmitted={vi.fn()} />,
    );

    const textarea = await screen.findByLabelText('Nội dung bài viết (Markdown)');
    await user.click(textarea);
    await user.paste('Một hai ba bốn năm');

    expect(screen.getByText(/5 từ/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeEnabled();

    /* Nháp được tự lưu sau khoảng `ESSAY.autosaveMs` */
    await waitFor(
      async () => {
        const draft = await mockEssaysService.getDraft(assignment.id);
        expect(draft?.content).toBe('Một hai ba bốn năm');
      },
      { timeout: ESSAY.autosaveMs + 3_000 },
    );
  });

  it('tự kiểm tra miễn phí hiện checklist mà KHÔNG trừ lượt AI', async () => {
    const user = userEvent.setup();
    const before = currentAiQuotaRemaining();
    renderWithProviders(
      <EssayComposer assignment={assignment} submissionCount={0} latestSubmission={null} onSubmitted={vi.fn()} />,
    );

    const textarea = await screen.findByLabelText('Nội dung bài viết (Markdown)');
    await user.click(textarea);
    await user.paste(longEssay());

    await user.click(screen.getByRole('button', { name: 'Tự kiểm tra miễn phí' }));

    expect(await screen.findByText('Miễn phí — không tốn lượt AI', {}, { timeout: 6_000 })).toBeInTheDocument();
    expect(currentAiQuotaRemaining()).toBe(before);
  });

  it('chỉ nhận tệp .pdf/.docx đúng dung lượng', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <EssayComposer assignment={assignment} submissionCount={0} latestSubmission={null} onSubmitted={vi.fn()} />,
    );

    const fileInput = await screen.findByLabelText('Tệp đính kèm');

    /* Sai định dạng: không được thêm vào danh sách */
    await user.upload(fileInput, new File(['nội dung'], 'ghi-chu.txt', { type: 'text/plain' }));
    await waitFor(() => expect(screen.getByText('Chưa có tệp đính kèm.')).toBeInTheDocument());

    /* Quá dung lượng: cũng bị từ chối */
    const tooLarge = new File([new ArrayBuffer(1024)], 'to.pdf', { type: 'application/pdf' });
    Object.defineProperty(tooLarge, 'size', { value: (ESSAY.maxAttachmentMb + 1) * 1024 * 1024 });
    await user.upload(fileInput, tooLarge);
    await waitFor(() => expect(screen.getByText('Chưa có tệp đính kèm.')).toBeInTheDocument());

    /* Hợp lệ */
    await user.upload(fileInput, new File(['nội dung'], 'bao-cao.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText('bao-cao.pdf', {}, { timeout: 6_000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xoá tệp bao-cao.pdf' })).toBeInTheDocument();
  });

  it('nộp bài phải qua hộp thoại xác nhận và KHÔNG trừ lượt AI', async () => {
    const user = userEvent.setup();
    const onSubmitted = vi.fn();
    const before = currentAiQuotaRemaining();
    renderWithProviders(
      <EssayComposer assignment={assignment} submissionCount={0} latestSubmission={null} onSubmitted={onSubmitted} />,
    );

    const textarea = await screen.findByLabelText('Nội dung bài viết (Markdown)');
    await user.click(textarea);
    await user.paste(longEssay());

    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Nộp bài lần thứ 1?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1), { timeout: 8_000 });
    const submission = onSubmitted.mock.calls[0]![0];
    expect(submission.version).toBe(1);
    expect(submission.status).toBe('submitted');
    expect(submission.aiFeedback).toBeUndefined();
    expect(currentAiQuotaRemaining()).toBe(before);
  });

  it('giảng viên mở lại bài thì mở khoá nút nộp dù đã hết lượt', async () => {
    const submitted = await essaysService.submit({ assignmentId: assignment.id, content: longEssay(), requestAiFeedback: false });
    renderWithProviders(
      <EssayComposer
        assignment={assignment}
        submissionCount={assignment.maxSubmissions}
        latestSubmission={{ ...submitted, reopened: true }}
        onSubmitted={vi.fn()}
      />,
    );

    expect(await screen.findByText('Giảng viên đã mở lại bài để bạn nộp bản sửa.')).toBeInTheDocument();
    /* Nội dung bản nộp gần nhất được nạp sẵn vào khung soạn */
    await waitFor(() => expect(screen.getByText(/từ \(yêu cầu/)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeEnabled();
  });
});
