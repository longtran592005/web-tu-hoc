import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { mockAuthUsers } from '@/services/mock/data/users';
import { setMockSession } from '@/services/mock/auth.mock';
import { recordEventForUser } from '@/services/mock/persistence';
import { notesService } from '@/services/notes.service';
import { calendarService } from '@/services/calendar.service';
import { studyService } from '@/services/study.service';
import { sessionStore } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/constants';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/test/render-with-providers';
import { NotesView } from '@/components/features/notes/notes-view';
import { CalendarView } from '@/components/features/calendar/calendar-view';
import { BookmarksView } from '@/components/features/bookmarks/bookmarks-view';
import { NotificationsView } from '@/components/features/notifications/notifications-view';
import { AchievementsView } from '@/components/features/gamification/achievements-view';
import type { AuthSession, LearningEvent } from '@/types';

/**
 * Kiểm thử **Mốc 6.1 — mục 2**: cách ly dữ liệu cá nhân **ở tầng UI** (render
 * thật, không chỉ ở tầng service).
 *
 * Người dùng A (usr_student_01) tự tạo: ghi chú, sự kiện lịch, điểm ghi nhớ
 * video, thông báo, XP (+40 đóng góp được duyệt). Sau khi **đăng nhập tài khoản
 * B** (usr_student_02), render từng view ⇒ **không một dữ liệu nào của A còn
 * xuất hiện** trong giao diện của B.
 */

const USER_A = 'usr_student_01';
const USER_B = 'usr_student_02';

/* Một số view (thành tích/thông báo) dùng useRouter — môi trường test không có App Router */
vi.mock('@/i18n/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/i18n/navigation')>();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  };
});

const NOTE_TITLE = 'Ghi chú riêng của Long — Hoare partition';
const EVENT_TITLE = 'Nhóm ôn thi của riêng Long';
const BOOKMARK_LABEL = 'Mốc xem lại của riêng Long';
const NOTIF_BODY = 'Chỉ Long mới nhìn thấy thông báo này';

function setSessionUser(userId: string): void {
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
  /* Ép nạp lại snapshot của tài khoản MỚI — chặn mọi cache của tài khoản cũ */
  __resetLearningHydrationForTests();
}

describe('Cách ly dữ liệu cá nhân ở tầng UI (mốc 6.1, mục 2)', () => {
  beforeEach(() => {
    resetMockDb();
    resetLearningDemoData(); // xoá snapshot per-user + cờ hydration ⇒ B thực sự trống
    db.currentUserId = USER_A;
    /* Xoá các phiên học seed của NGÀY HÔM NAY: XP học liệu có mức ưu tiên cao
       hơn XP cộng đồng trong cùng một ngày (compact trong `lib/xp.ts`), nếu để
       lại thì sự kiện "contribution-approved +40" của A sẽ bị gạt khỏi feed. */
    db.studySessions = [];
    db.learningEvents = [];
    db.pomodoroSessions = [];
    useAuthStore.setState({ user: null, status: 'idle', initialized: false, error: null });
  });

  afterEach(() => {
    cleanup();
    sessionStore.remove(STORAGE_KEYS.mockSession);
    setMockSession(null);
  });

  it('đổi tài khoản A → B: XP, ghi chú, lịch, thông báo, điểm ghi nhớ của A không còn trong UI của B', async () => {
    /* ============ 1) Tài khoản A đăng nhập, tự tạo dữ liệu cá nhân ============ */
    setSessionUser(USER_A);
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86_400_000);

    await notesService.create({
      title: NOTE_TITLE,
      content: 'Chỉ có A nhìn thấy ghi chú này khi render UI.',
      targetType: 'general',
      tags: ['chinh-minh-long'],
      color: 'yellow',
    });
    await calendarService.createEvent({
      title: EVENT_TITLE,
      type: 'personal',
      startAt: tomorrow.toISOString(),
      endAt: new Date(tomorrow.getTime() + 3_600_000).toISOString(),
      allDay: false,
      reminderMinutes: [],
      priority: 'normal',
    });
    await studyService.createBookmark({
      videoId: 'doc_dsa_youtube_linkedlist',
      timeSeconds: 120,
      label: BOOKMARK_LABEL,
    });
    db.notifications.push({
      id: 'notif_m61_a',
      userId: USER_A,
      type: 'system',
      title: 'Thông báo riêng của A',
      body: NOTIF_BODY,
      read: false,
      priority: 'normal',
      createdAt: now.toISOString(),
    });
    /* XP +40 cho A (đóng góp được duyệt) — ghi thẳng vào snapshot của A */
    const xpEvent: LearningEvent = {
      id: 'lev_m61_a',
      type: 'contribution-approved',
      userId: USER_A,
      conceptIds: [],
      payload: { itemId: 'ctr_m61', title: 'Slide ôn tập OOP của Long' },
      occurredAt: now.toISOString(),
      processed: false,
    };
    recordEventForUser(USER_A, xpEvent);
    /* recordEventForUser ghi vào snapshot persisted của A — làm mới cờ hydration
       để lần render kế tiếp nạp lại db từ snapshot (mô phỏng "đăng nhập lại"). */
    __resetLearningHydrationForTests();

    /* Chốt ngay trên UI của A: seed KHÔNG rỗng — XP +40 phải hiện */

    renderWithProviders(<AchievementsView />);
    await waitFor(() => {
      expect(screen.getByText(/XP gần đây/)).toBeInTheDocument();
    });
    expect(await screen.findByText('+40')).toBeInTheDocument();
    expect(screen.queryByText(/Chưa có XP nào được ghi nhận\./)).not.toBeInTheDocument();
    cleanup();

    /* ============ 2) Đăng nhập tài khoản B, render từng view của B ============ */
    setSessionUser(USER_B);

    /* — Ghi chú: danh sách của B không có ghi chú của A */
    renderWithProviders(<NotesView />);
    await waitFor(() => {
      expect(screen.queryByText(NOTE_TITLE)).not.toBeInTheDocument();
    });
    expect(screen.queryByText(NOTE_TITLE)).not.toBeInTheDocument();
    cleanup();

    /* — Lịch: UI của B không có sự kiện cá nhân của A */
    renderWithProviders(<CalendarView />);
    await waitFor(() => {
      expect(screen.queryByText(EVENT_TITLE)).not.toBeInTheDocument();
    });

    cleanup();

    /* — Điểm ghi nhớ: thẻ video của B không có mốc của A */
    renderWithProviders(<BookmarksView />);
    await waitFor(() => {
      expect(screen.queryByText(BOOKMARK_LABEL)).not.toBeInTheDocument();
    });

    cleanup();

    /* — Thông báo: hộp thư của B không có thông báo của A */
    renderWithProviders(<NotificationsView />);
    await waitFor(() => {
      expect(screen.queryByText(NOTIF_BODY)).not.toBeInTheDocument();
    });

    cleanup();

    /* — XP: Bảng thành tích của B, nguồn XP "Đóng góp +40" không tồn tại */
    renderWithProviders(<AchievementsView />);
    await waitFor(() => {
      expect(screen.getByText(/XP gần đây/)).toBeInTheDocument();
    });
    expect(screen.queryByText('+40')).not.toBeInTheDocument();
    expect(await screen.findByText('Chưa có XP nào được ghi nhận.')).toBeInTheDocument();

    /* Khẳng định ngược: đăng nhập lại A thì UI của A có đủ dữ liệu của chính mình */
    cleanup();
    setSessionUser(USER_A);
    renderWithProviders(<NotesView />);
    expect(await screen.findByText(NOTE_TITLE)).toBeInTheDocument();
  });
});
