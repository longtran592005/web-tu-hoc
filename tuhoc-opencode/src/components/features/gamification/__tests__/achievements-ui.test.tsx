import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetMockDb, db } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { setLeaderboardAnonymous } from '@/services/mock/gamification-store';
import { mockAuthUsers } from '@/services/mock/data/users';
import { renderWithProviders } from '@/test/render-with-providers';
import { AchievementsView } from '../achievements-view';
import type { LearningEvent } from '@/types';

/**
 * Kiểm thử **UI thành tích** (mốc 6, yêu cầu bắt buộc):
 *  - (b) dữ liệu CÁ NHÂN của tài khoản A KHÔNG hiện ở B khi "mở vai trò demo khác";
 *  - (d) bảng xếp hạng loại trừ giảng viên (giảng viên không có XP) + chế độ
 *        ẩn danh phủ toàn bảng.
 */

let eventSeq = 0;

function xpEvent(userId: string, type: LearningEvent['type'] = 'code-solved'): LearningEvent {
  eventSeq += 1;
  return {
    id: `lev_ui_${eventSeq}`,
    type,
    userId,
    conceptIds: [],
    payload: { problemId: `cp_ui_${eventSeq}`, solutionViewed: false },
    occurredAt: new Date().toISOString(),
    processed: false,
  };
}

/** Tên 2 từ cuối của mỗi giảng viên trong bộ dữ liệu demo */
function teacherNameSuffixes(): string[] {
  return mockAuthUsers
    .filter((user) => user.id.startsWith('usr_teacher'))
    .map((user) => {
      const parts = user.fullName.split(' ');
      return parts.slice(-2).join(' ');
    });
}

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  /* Trạng thái TRẮNG cho XP (như test động cơ): không có sự kiện/phiên cố định
     từ fixture — mỗi test tự sinh dữ liệu của mình */
  db.gamificationByUser = {};
  db.gamification = null;
  db.learningEvents = [];
  db.studySessions = [];
  setLeaderboardAnonymous(false);
});

describe('AchievementsView · dữ liệu cá nhân theo tài khoản (cách ly A/B)', () => {
  it('A hiện XP của A; đổi sang B hiển thị 0 — tuyệt đối không kế thừa XP của A', async () => {
    /* A giải một bài code hợp lệ ⇒ 60 XP (mục 1) */
    db.learningEvents = [xpEvent('usr_student_01')];
    db.currentUserId = 'usr_student_01';

    const first = renderWithProviders(<AchievementsView />);
    await waitFor(() => expect(screen.getByTestId('achievements-xp').textContent).toContain('60'));
    first.unmount();

    /* "Mở vai trò demo khác" → B: lại từ 0 */
    db.currentUserId = 'usr_student_02';
    __resetLearningHydrationForTests();
    renderWithProviders(<AchievementsView />);
    await waitFor(() => expect(screen.getByTestId('achievements-xp').textContent).toContain('0'));
    expect(screen.getByTestId('achievements-xp').textContent).not.toContain('60');

    cleanup();
  });
});

describe('AchievementsView · bảng xếp hạng (loại giảng viên + ẩn danh)', () => {
  it('không có giảng viên nào trong bảng xếp hạng', async () => {
    renderWithProviders(<AchievementsView />);
    await waitFor(() => {
      expect(screen.getAllByTestId(/^leaderboard-row-/).length).toBeGreaterThan(0);
    });

    const suffixes = teacherNameSuffixes();
    expect(suffixes.length).toBeGreaterThan(0);

    const rows = screen.getAllByTestId(/^leaderboard-row-/).map((row) => row.textContent ?? '');
    for (const suffix of suffixes) {
      expect(rows.some((row) => row.includes(suffix))).toBe(false);
    }

    cleanup();
  });

  it('bật ẩn danh ⇒ dòng "của bạn" chuyển sang ẩn danh với người khác nhưng vẫn rõ tên với chính mình', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AchievementsView />);

    /* Người xem với XP 0 nằm ngoài top 10 ⇒ dòng của bạn được ghim riêng */
    const ownRow = await screen.findByTestId('leaderboard-row-usr_student_01');
    expect(ownRow.getAttribute('data-leaderboard-row')).toBe('named');
    expect(ownRow.textContent).toContain('(Bạn)');

    await user.click(screen.getByRole('switch', { name: 'Ẩn danh bảng xếp hạng' }));

    await waitFor(() => {
      const row = screen.getByTestId('leaderboard-row-usr_student_01');
      expect(row.getAttribute('data-leaderboard-row')).toBe('anonymous');
    });

    /* Bản ghi của CHÍNH NGƯỜI XEM luôn hiện tên rõ — không bị che dù đã bật ẩn danh */
    expect(screen.getByTestId('leaderboard-row-usr_student_01').textContent).toContain('(Bạn)');

    setLeaderboardAnonymous(false); /* trả lại trạng thái cho test khác */
    cleanup();
  });
});
