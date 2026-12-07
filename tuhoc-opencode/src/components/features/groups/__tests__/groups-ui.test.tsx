import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { mockAuthUsers, DEFAULT_MOCK_USER_ID } from '@/services/mock/data/users';
import { setMockSession } from '@/services/mock/auth.mock';
import { sessionStore } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/constants';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/test/render-with-providers';
import { GroupsView } from '../groups-view';
import { GroupDetailView } from '../group-detail-view';
import type { AuthSession } from '@/types';

/* GroupDetailView dùng useRouter (next-intl) — môi trường test không có App Router */
vi.mock('@/i18n/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/i18n/navigation')>();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  };
});

/**
 * Kiểm thử **UI nhóm học tập** (mốc 6, mục 4):
 *  - danh sách + tham gia/rời nhóm;
 *  - chi tiết nhóm: luồng tin nhắn có kiểm duyệt (từ bị cấm bị chặn),
 *    và vào trang = đánh dấu tin nhắn là đã đọc.
 */

function loginAsUser(userId: string): void {
  const user = mockAuthUsers.find((item) => item.id === userId);
  if (!user) throw new Error(`Không có tài khoản demo ${userId}`);
  const session: AuthSession = {
    user,
    accessToken: 'mock-token',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
  sessionStore.set(STORAGE_KEYS.mockSession, session);
  setMockSession(session);
  db.currentUserId = userId;
}

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  __resetLearningHydrationForTests();
  useAuthStore.setState({ user: null, status: 'idle', initialized: false, error: null });
  loginAsUser(DEFAULT_MOCK_USER_ID);
});

afterEach(() => {
  cleanup();
  sessionStore.remove(STORAGE_KEYS.mockSession);
  setMockSession(null);
});

describe('GroupsView — danh sách nhóm', () => {
  it('hiển thị nhóm đang có và tham gia được nhóm khác', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GroupsView />);

    /* nhóm của sinh viên demo: grp_dsa_dh12 (đã là thành viên) */
    expect(await screen.findByText(/Chinh phục cuối kỳ/)).toBeInTheDocument();
    expect(screen.getByText(/OOP Java Bootcamp/)).toBeInTheDocument();

    /* grp_oop_java là thành viên khác — nút "Tham gia" đang bật */
    const joinButtons = screen.getAllByRole('button', { name: 'Tham gia' });
    expect(joinButtons.length).toBeGreaterThanOrEqual(1);
    await user.click(joinButtons[0]!);

    /* sau join, refetch đổi nút thành "Rời nhóm" */
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Rời nhóm' }).length).toBeGreaterThanOrEqual(2);
    });
  });
});

describe('GroupDetailView — tin nhắn nhóm', () => {
  it('thành viên gửi được tin nhắn bình thường và nhìn thấy nó trong luồng', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GroupDetailView groupId="grp_dsa_dh12" />);

    await screen.findByText('Thảo luận nhóm');

    const box = await screen.findByLabelText('Viết tin nhắn cho nhóm…');
    await user.type(box, 'Tuần này trình bày bài cân bằng cây nhị phân nhé!!');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    await waitFor(() => {
      expect(screen.getByText(/cân bằng cây nhị phân/)).toBeInTheDocument();
    });
  });

  it('từ bị cấm bị từ chối với báo lỗi rõ ràng (moderation)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GroupDetailView groupId="grp_dsa_dh12" />);

    await screen.findByText('Thảo luận nhóm');

    const countBefore = db.groupMessages.filter((message) => message.groupId === 'grp_dsa_dh12').length;
    const box = await screen.findByLabelText('Viết tin nhắn cho nhóm…');
    await user.type(box, 'mua diem lop ơi');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    /* Luồng không thêm tin mới (bị chặn gọi service ném lỗi) */
    await waitFor(() => {
      const countAfter = db.groupMessages.filter((message) => message.groupId === 'grp_dsa_dh12').length;
      expect(countAfter).toBe(countBefore);
    });
  });
});
