import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { renderWithProviders } from '@/test/render-with-providers';
import { NotesView } from '../notes-view';
import type { Note } from '@/types';

/**
 * Kiểm thử **UI ghi chú** (mốc 6, mục 5.2): tạo qua dialog, ghim/bỏ ghim và
 * **xoá phải qua ConfirmDialog thật** (không xoá khi bấm Huỷ).
 */

let seq = 0;

function seedNote(patch: Partial<Note> = {}): Note {
  seq += 1;
  const now = new Date().toISOString();
  const note: Note = {
    id: `note_test_${seq}`,
    userId: db.currentUserId,
    title: `Ghi chú kiểm thử ${seq}`,
    content: 'Nội dung ghi chú dùng cho kiểm thử mốc 6.',
    targetType: 'general',
    tags: ['kiem-thu'],
    color: 'yellow',
    pinned: false,
    createdAt: now,
    updatedAt: now,
    wordCount: 7,
    ...patch,
  };
  db.notes = [...db.notes, note];
  return note;
}

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  __resetLearningHydrationForTests();
});

afterEach(() => {
  cleanup();
});

describe('NotesView — thao tác ghi chú', () => {
  it('tạo ghi chú mới qua dialog và hiện trong danh sách', async () => {
    const user = userEvent.setup();
    const countBefore = db.notes.length;
    renderWithProviders(<NotesView />);

    const createButtons = await screen.findAllByRole('button', { name: 'Tạo ghi chú' });
    await user.click(createButtons[0]!);

    await user.type(await screen.findByLabelText('Tiêu đề'), 'Kiểm thử UI ghi chú');
    await user.type(screen.getByLabelText('Nội dung'), 'Nội dung kiểm thử tự động cho mốc 6');
    const submit = screen
      .getAllByRole('button', { name: 'Tạo ghi chú' })
      .find((button) => !(button as HTMLButtonElement).disabled);
    await user.click(submit!);

    await waitFor(() => {
      expect(db.notes.length).toBe(countBefore + 1);
    });
    expect(db.notes.at(-1)!.title).toBe('Kiểm thử UI ghi chú');
  });

  it('ghim ghi chú gọi update { pinned } đúng hướng', async () => {
    const user = userEvent.setup();
    const note = seedNote({ pinned: false });
    renderWithProviders(<NotesView />);

    const pinButton = await screen.findAllByRole('button', { name: 'Ghim lên đầu' });
    await user.click(pinButton[0]!);

    await waitFor(() => {
      const reloaded = db.notes.find((item) => item.id === note.id);
      expect(reloaded?.pinned).toBe(true);
    });
  });

  it('xoá ghi chú yêu cầu xác nhận — bấm Huỷ KHÔNG xoá, bấm Xoá mới xoá', async () => {
    const user = userEvent.setup();
    const note = seedNote();
    renderWithProviders(<NotesView />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Xoá ghi chú' }).length).toBeGreaterThan(0);
    });

    await user.click(screen.getAllByRole('button', { name: 'Xoá ghi chú' })[0]!);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/Xoá ghi chú\?/);

    await user.click(within(dialog).getByRole('button', { name: 'Giữ lại' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(db.notes.some((item) => item.id === note.id)).toBe(true);

    await user.click(screen.getAllByRole('button', { name: 'Xoá ghi chú' })[0]!);
    const second = await screen.findByRole('alertdialog');
    await user.click(within(second).getByRole('button', { name: 'Xoá' }));
    await waitFor(() => {
      expect(db.notes.some((item) => item.id === note.id)).toBe(false);
    });
  });
});
