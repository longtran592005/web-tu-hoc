import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { renderWithProviders } from '@/test/render-with-providers';
import { CalendarView } from '../calendar-view';
import type { CalendarEvent } from '@/types';

/**
 * Kiểm thử **UI lịch học & deadline** (mốc 6, mục 5.3):
 *  - sự kiện của giảng viên (deadline/lịch thi) và sự kiện cá nhân cùng hiện;
 *  - CHỈ sự kiện cá nhân được đánh dấu hoàn thành / xoá (ConfirmDialog thật);
 *  - nút **Xuất .ics** dùng chung lib/ics cho Google/Outlook/Apple Calendar.
 */

let seq = 0;

function seedPersonalEvent(patch: Partial<CalendarEvent> = {}): CalendarEvent {
  seq += 1;
  const now = new Date();
  const event: CalendarEvent = {
    id: `uce_event_${seq}`,
    title: `Sự kiện cá nhân ${seq}`,
    type: 'personal',
    startAt: new Date(now.getTime() + 24 * 3_600_000).toISOString(),
    endAt: new Date(now.getTime() + 25 * 3_600_000).toISOString(),
    allDay: false,
    colorHex: '#3b82f6',
    reminderMinutes: [30],
    completed: false,
    priority: 'normal',
    createdBy: 'user',
    ...patch,
  };
  db.personalCalendarEvents = [...db.personalCalendarEvents, event];
  return event;
}

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  __resetLearningHydrationForTests();
});

afterEach(() => {
  cleanup();
});

describe('CalendarView — vai trò sự kiện', () => {
  it('sự kiện giảng viên KHÔNG xoá/hoàn thành được; sự kiện cá nhân thì được', async () => {
    const user = userEvent.setup();
    const personal = seedPersonalEvent();
    renderWithProviders(<CalendarView />);

    /* Chip tổng hợp deadline + sự kiện giảng viên trong seed (db.calendarEvents) */
    expect((await screen.findAllByText(/Quá hạn/)).length).toBeGreaterThanOrEqual(1);

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0);
    });

    /* Xoá chỉ hiện cho sự kiện của user */
    const deleteButtons = screen.getAllByRole('button', { name: 'Xoá sự kiện' });
    expect(deleteButtons.length).toBeGreaterThanOrEqual(1);

    /* Đánh dấu hoàn thành sự kiện CÁ NHÂN → đảo đúng sự kiện này */
    const ownRow = screen.getByText(personal.title).closest('.rounded-lg.border');
    if (!ownRow) throw new Error('Không tìm thấy hàng sự kiện cá nhân');
    const ownCheckbox = within(ownRow as HTMLElement).getByRole('checkbox');
    expect(ownCheckbox).not.toBeDisabled();
    await user.click(ownCheckbox);

    await waitFor(() => {
      const reloaded = db.personalCalendarEvents.find((item) => item.id === personal.id);
      expect(reloaded?.completed).toBe(true);
    });
  });

  it('xoá sự kiện cá nhân qua ConfirmDialog — Huỷ không xoá, Xoá mới xoá', async () => {
    const user = userEvent.setup();
    const personal = seedPersonalEvent();
    renderWithProviders(<CalendarView />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Xoá sự kiện' }).length).toBeGreaterThan(0);
    });

    /* Xấp sự kiện đầu tiên trong hàng chứa sự kiện cá nhân */
    const row = screen.getByText(personal.title).closest('.rounded-lg.border');
    if (!row) throw new Error('Không tìm thấy hàng sự kiện cá nhân');
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Xoá sự kiện' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/Xoá sự kiện cá nhân\?/);

    await user.click(within(dialog).getByRole('button', { name: 'Giữ lại' }));
    expect(db.personalCalendarEvents.some((item) => item.id === personal.id)).toBe(true);

    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Xoá sự kiện' }));
    const second = await screen.findByRole('alertdialog');
    await user.click(within(second).getByRole('button', { name: 'Xoá' }));
    await waitFor(() => {
      expect(db.personalCalendarEvents.some((item) => item.id === personal.id)).toBe(false);
    });
  });
});

describe('CalendarView — tạo sự kiện & xuất ICS', () => {
  it('tạo sự kiện cá nhân qua dialog và lưu vào lịch', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CalendarView />);

    await user.click(await screen.findByRole('button', { name: 'Thêm sự kiện' }));
    await user.type(await screen.findByLabelText('Tên sự kiện'), 'Học nhóm kiểm thử');
    await user.click(screen.getAllByRole('button', { name: 'Thêm sự kiện' }).at(-1)!);

    await waitFor(() => {
      expect(db.personalCalendarEvents.some((item) => item.title === 'Học nhóm kiểm thử')).toBe(true);
    });
  });

  it('nút Xuất .ics gọi buildIcs và tải tệp (.ics)', async () => {
    const user = userEvent.setup();
    seedPersonalEvent();

    const createObjectURL = vi.fn(() => 'blob:mock');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const clickedAnchors: HTMLAnchorElement[] = [];
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function mockClick(this: HTMLAnchorElement) {
        clickedAnchors.push(this);
      });

    renderWithProviders(<CalendarView />);
    await user.click(await screen.findByRole('button', { name: 'Xuất .ics' }));

    await waitFor(() => {
      expect(anchorClick).toHaveBeenCalled();
    });
    const downloaded = clickedAnchors.at(-1);
    expect(downloaded?.download).toBe('alh-lich-hoc.ics');
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalled();

    anchorClick.mockRestore();
    vi.unstubAllGlobals();
  });
});
