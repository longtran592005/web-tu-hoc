import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '@/services/mock/db';
import { resetLearningDemoData } from '@/services/mock/learning-store';
import { usePomodoroStore } from '@/stores/pomodoro.store';
import { renderWithProviders } from '@/test/render-with-providers';
import { PomodoroWidget } from '../pomodoro-widget';

/**
 * Kiểm thử **widget Pomodoro trên Topbar** (mốc 6, mục 6):
 *  - trạng thái gốc + mở bảng điều khiển nhanh;
 *  - bắt đầu ⇒ pha focus chạy; tạm dừng ⇒ dừng và đếm lần pause;
 *  - pha focus kết thúc ⇒ ghi nhật ký `pomodoro-complete` **KHÔNG cộng XP**
 *    (quy tắc chống lạm dụng — XP học liệu vẫn theo phiên video/tài liệu).
 *
 * Không dùng fake timers toàn cục: chúng chặn `mockDelay` của mock và làm
 * `findBy*` khác treo. Thay vào đó, phần "hết phiên" được tạo bằng cách đặt
 * `remainingSec` nhỏ rồi gọi `skipPhase()` — vẫn đi qua đúng đường mã
 * `onPhaseFinished → logSession → completeSession` của production.
 */

const user = userEvent.setup();

beforeEach(() => {
  vi.restoreAllMocks();
  resetLearningDemoData();
  /* Trạng thái XP TRẮNG: loại bỏ sự kiện/phiên fixture để chỉ đo tác động Pomodoro */
  db.gamificationByUser = {};
  db.gamification = null;
  db.learningEvents = [];
  db.studySessions = [];
  usePomodoroStore.setState({
    settings: null,
    phase: 'idle',
    running: false,
    remainingSec: 0,
    phaseTotalSec: 0,
    taskLabel: '',
    cycleCount: 0,
    pauseCount: 0,
    startedAtIso: null,
    hydrated: false,
  });
});

afterEach(async () => {
  /* Kết thúc mọi pha còn dang dở để interval của store không dò qua test sau */
  await usePomodoroStore.getState().stopAndLog();
  cleanup();
});

describe('PomodoroWidget · hiển thị và điều khiển nhanh', () => {
  it('hiển thị thời lượng mặc định 25:00 khi rảnh', async () => {
    renderWithProviders(<PomodoroWidget />);
    /* Cài đặt nạp bất đồng bộ — đợi đồng hồ hiển thị thay vì chỉ tìm nút */
    expect(await screen.findByText('25:00')).toBeInTheDocument();
    expect(usePomodoroStore.getState().settings?.focusMinutes).toBe(25);
    expect(usePomodoroStore.getState().phase).toBe('idle');
  });

  it('Bắt đầu ⇒ pha focus chạy; Tạm dừng ⇒ dừng lại và đếm lần pause', async () => {
    renderWithProviders(<PomodoroWidget />);
    await screen.findByRole('button', { name: /Đồng hồ đếm ngược/ });
    await user.click(screen.getByRole('button', { name: /Đồng hồ đếm ngược/ }));

    await user.click(screen.getByRole('button', { name: 'Bắt đầu' }));
    const running = usePomodoroStore.getState();
    expect(running.phase).toBe('focus');
    expect(running.running).toBe(true);
    expect(running.remainingSec).toBeLessThanOrEqual(25 * 60);

    await user.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    const paused = usePomodoroStore.getState();
    expect(paused.running).toBe(false);
    expect(paused.pauseCount).toBe(1);
  });

  it('kết thúc phiên focus ⇒ ghi nhật ký pomodoro-complete, KHÔNG cộng XP', async () => {
    /* Đi qua đúng luồng kết thúc phiên: onPhaseFinished → logSession → service */
    usePomodoroStore.setState({
      settings: {
        focusMinutes: 25,
        breakMinutes: 5,
        longBreakMinutes: 15,
        sessionsBeforeLongBreak: 4,
        autoStartBreak: false,
        autoStartFocus: false,
        soundEnabled: true,
      },
      phase: 'focus',
      running: true,
      remainingSec: 10_000, /* còn ~8,3 phút ⇒ đã học ≥ 1 phút, đủ điều kiện ghi */
      phaseTotalSec: 25 * 60,
      taskLabel: 'Ôn quicksort',
      startedAtIso: new Date().toISOString(),
    });
    await usePomodoroStore.getState().skipPhase();

    const state = usePomodoroStore.getState();
    expect(state.phase).toBe('break'); /* autoStartBreak = false ⇒ chờ nghỉ ngắn */
    expect(state.cycleCount).toBe(1);

    /* Phiên đã ghi nhật ký cho người dùng hiện tại */
    const sessions = db.pomodoroSessions.filter((session) => session.userId === 'usr_student_01');
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.completed).toBe(true);
    expect(sessions[0]?.actualMinutes).toBe(25); /* skipPhase đặt remaining=0 ⇒ elapsed đủ 25 phút */

    expect(db.learningEvents.some((event) => event.type === 'pomodoro-complete' && event.userId === 'usr_student_01')).toBe(true);

    /* Quy tắc (c): Pomodoro KHÔNG cộng XP — tổng XP vẫn là 0 */
    expect(db.gamificationByUser['usr_student_01']?.totalXp ?? 0).toBe(0);
  });
});
