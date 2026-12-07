import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetMockDb, db } from '@/services/mock/db';
import { __resetLearningHydrationForTests, resetLearningDemoData } from '@/services/mock/learning-store';
import { renderWithProviders } from '@/test/render-with-providers';
import { createLectureNoteBlock } from '@/lib/lecture-notes';
import { LectureNotesEditor } from '../lecture-notes-editor';

/**
 * Mốc 8b.1 — nháp bài giảng phải đi qua service và sống sót khi F5.
 *
 * Hai kịch bản:
 *  1. debounce 2 giây lưu lên “máy chủ” (mock DB) — không đọc localStorage;
 *  2. `pagehide` (F5/đóng tab) flush ngay bản đang chờ bằng `keepalive`.
 */

const DOCUMENT_ID = 'doc_dsa_youtube_linkedlist';
const MARKDOWN_PLACEHOLDER = 'Viết nội dung bằng Markdown, hỗ trợ công thức KaTeX...';

function savedMarkdown(): string {
  return (
    db.lectureNotes
      .find((note) => note.documentId === DOCUMENT_ID)
      ?.blocks.find((block) => block.type === 'markdown')?.markdown ?? ''
  );
}

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  __resetLearningHydrationForTests();
});

describe('LectureNotesEditor — tự lưu nháp qua service', () => {
  it('lưu lên server sau debounce 2 giây', async () => {
    const user = userEvent.setup();
    const block = createLectureNoteBlock('markdown');
    renderWithProviders(
      <LectureNotesEditor
        documentId={DOCUMENT_ID}
        initialBlocks={[block]}
        mode="document"
        onCancel={() => {}}
        onSaved={() => {}}
      />,
    );

    await user.type(screen.getByLabelText(MARKDOWN_PLACEHOLDER), ' Nội dung debounce');
    await waitFor(() => expect(savedMarkdown()).toContain('Nội dung debounce'), { timeout: 5_000 });
  });

  it('F5 giữa lúc soạn: pagehide flush ngay và mở lại vẫn còn nội dung', async () => {
    const user = userEvent.setup();
    const block = createLectureNoteBlock('markdown');
    const view = renderWithProviders(
      <LectureNotesEditor
        documentId={DOCUMENT_ID}
        initialBlocks={[block]}
        mode="document"
        onCancel={() => {}}
        onSaved={() => {}}
      />,
    );

    const textarea = screen.getByLabelText(MARKDOWN_PLACEHOLDER);
    await user.type(textarea, ' Nội dung trước khi F5');

    /* F5 xảy ra TRƯỚC mốc debounce 2 giây. */
    window.dispatchEvent(new Event('pagehide'));

    await waitFor(() => expect(savedMarkdown()).toContain('Nội dung trước khi F5'), { timeout: 2_000 });

    /* “Mở lại trang”: unmount rồi đọc lại từ service, không đọc localStorage. */
    view.unmount();
    const reopened = await (await import('@/services')).documentsService.getLectureNotes(DOCUMENT_ID);
    expect(reopened.blocks.some((item) => item.type === 'markdown' && item.markdown.includes('Nội dung trước khi F5'))).toBe(true);
    expect(window.localStorage.getItem(`alh:lecture-note:${DOCUMENT_ID}`)).toBeNull();
  });
});
