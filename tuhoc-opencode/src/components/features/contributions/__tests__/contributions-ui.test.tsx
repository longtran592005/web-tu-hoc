import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { mockAuthUsers } from '@/services/mock/data/users';
import { setMockSession } from '@/services/mock/auth.mock';
import { loadLearningSnapshot } from '@/services/mock/persistence';
import { sessionStore } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/constants';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/test/render-with-providers';
import { ContributionsView } from '../contributions-view';
import type { AuthSession } from '@/types';

/**
 * Kiểm thử **UI đóng góp học liệu** (mốc 6, mục 3b):
 *  - sinh viên KHÔNG có nút duyệt (quyết định duyệt chỉ giảng viên/admin — mục 1);
 *  - giảng viên duyệt qua **ConfirmDialog thật** ⇒_learning event đi cho
 *    NGƯỜI ĐÓNG GÓP (không cộng vào XP của giảng viên đang duyệt);
 *  - chấm điểm sao cho bài KHÔNG phải của chính mình.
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
});

afterEach(() => {
  cleanup();
  sessionStore.remove(STORAGE_KEYS.mockSession);
  setMockSession(null);
});

describe('ContributionsView — vai trò & quyền duyệt', () => {
  it('sinh viên không thấy nút duyệt (chỉ giảng viên/admin)', async () => {
    loginAsUser('usr_student_01');
    renderWithProviders(<ContributionsView />);

    await waitFor(() => {
      expect(screen.getAllByText('Chờ duyệt').length).toBeGreaterThan(0);
    });
    expect(screen.queryAllByRole('button', { name: 'Duyệt' })).toHaveLength(0);
    /* nhưng vẫn nộp được đóng góp mới */
    expect(screen.getByRole('button', { name: 'Đóng góp học liệu' })).toBeInTheDocument();
  });

  it('giảng viên duyệt qua ConfirmDialog: bài chuyển "Đã duyệt" và XP event thuộc về người đóng góp', async () => {
    loginAsUser('usr_teacher_01');
    renderWithProviders(<ContributionsView />);

    /* seed có ctr_* đang 'pending' (student_01, student_10) */
    const pendingBadges = await screen.findAllByText('Chờ duyệt');
    expect(pendingBadges.length).toBeGreaterThan(0);

    // Xác định bài đang được duyệt bằng thẻ chứa nút bấm đầu tiên
    const approveButton = (await screen.findAllByRole('button', { name: 'Duyệt' }))[0]!;
    const card = approveButton.closest('.rounded-lg.border');
    if (!card) throw new Error('Không tìm thấy thẻ đóng góp quanh nút duyệt');
    const targetTitle = card.querySelector('p.font-medium')?.textContent ?? '';
    const target = db.contributions.find((item) => item.title === targetTitle && item.status === 'pending');
    if (!target) throw new Error(`Không khớp đóng góp pending: ${targetTitle}`);
    const contributorId = target.contributor.id;

    await userEvent.setup().click(approveButton);

    /* ConfirmDialog thật hiển thị */
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/Duyệt đóng góp\?/);

    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Duyệt' }));

    await waitFor(() => {
      /* dialog đóng = mutation đã kết thúc (đã duyệt hoặc lỗi) */
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    }, { timeout: 4000 });

    await waitFor(() => {
      expect(db.contributions.find((item) => item.id === target.id)?.status).toBe('approved');
    });
    /* (mục 1) XP-event trao cho người đóng góp trong SNAPSHOT của họ, KHÔNG cho
       giảng viên đang duyệt — như cách "rewarding other users" hoạt động ở mock */
    const contributorSnapshot = loadLearningSnapshot(contributorId);
    const contributorEvents = (contributorSnapshot?.learningEvents ?? []).filter((item) => item.type === 'contribution-approved');
    expect(contributorEvents.length).toBe(1);

    const teacherSnapshot = loadLearningSnapshot('usr_teacher_01');
    expect((teacherSnapshot?.learningEvents ?? []).some((item) => item.type === 'contribution-approved')).toBe(false);
  });

  it('người đóng góp KHÔNG tự chấm điểm bài của mình; bài của người khác thì được', async () => {
    loginAsUser('usr_student_04'); /* người đóng góp ctr_os_summary (approved) */
    renderWithProviders(<ContributionsView />);

    const approvedBadges = await screen.findAllByText('Đã duyệt');
    expect(approvedBadges.length).toBeGreaterThan(0);

    const ownTitle = await screen.findByText('Tóm tắt Hệ điều hành — chương Tiến trình');
    expect(screen.getAllByText('Bài của bạn — không tự đánh giá').length).toBeGreaterThan(0);

    /* Card của bài của MÌNH: KHÔNG có dãy sao đánh giá */
    const ownCard = ownTitle.closest('.rounded-lg.border');
    expect(ownCard).not.toBeNull();
    expect(within(ownCard as HTMLElement).queryAllByRole('radio')).toHaveLength(0);
  });

  it('sinh viên khác chấm được điểm sao (aria-checked phản ánh)', async () => {
    loginAsUser('usr_student_01'); /* ctr_os_summary do student_04 đóng góp */
    renderWithProviders(<ContributionsView />);

    const groups = await screen.findAllByRole('radiogroup');
    expect(groups.length).toBeGreaterThan(0);
    const stars = within(groups[0]!).getAllByRole('radio');
    expect(stars).toHaveLength(5);

    await userEvent.setup().click(stars[3]!); /* 4 sao */
    await waitFor(() => {
      const current = screen.getAllByRole('radiogroup')[0]!.querySelectorAll('[role="radio"]')[3];
      expect(current?.getAttribute('aria-checked')).toBe('true');
    });
  });
});
