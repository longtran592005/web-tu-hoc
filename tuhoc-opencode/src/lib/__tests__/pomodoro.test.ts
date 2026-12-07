import { describe, expect, it } from 'vitest';
import {
  abandonPomodoro,
  advancePomodoro,
  createPomodoro,
  defaultPomodoroConfig,
  elapsedMs,
  pause,
  remainingMs,
  resume,
  roundsUntilLongBreak,
  startFocus,
  totalCycleMinutes,
} from '@/lib/pomodoro';
import type { PomodoroConfig } from '@/lib/pomodoro';

/**
 * Máy trạng thái Pomodoro phải ổn định dù tab bị ẩn, máy sleep hay tải lại trang:
 * mọi bước đều nhận `now` tường minh.
 */

const CONFIG: PomodoroConfig = {
  focusMinutes: 2,
  breakMinutes: 1,
  longBreakMinutes: 3,
  sessionsBeforeLongBreak: 2,
  autoStartBreak: false,
  autoStartFocus: false,
  soundEnabled: true,
};

const START = new Date('2026-10-19T02:00:00.000Z');

describe('pomodoro · luồng cơ bản', () => {
  it('bắt đầu ở trạng thái idle', () => {
    const state = createPomodoro(CONFIG);
    expect(state.phase).toBe('idle');
    expect(state.endsAt).toBeNull();
    expect(remainingMs(state, START)).toBe(0);
  });

  it('startFocus đặt đúng mốc kết thúc (tính theo mốc tuyệt đối)', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    expect(state.phase).toBe('focus');
    expect(state.endsAt).toBe(new Date(START.getTime() + 2 * 60_000).toISOString());
  });

  it('focus kết thúc ⇒ sang break và sinh phiên tập trung', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    const ended = new Date(START.getTime() + 2 * 60_000);
    const { state: next, finishedSession } = advancePomodoro(state, CONFIG, ended);
    expect(finishedSession).not.toBeNull();
    expect(finishedSession!.actualMinutes).toBe(2);
    /* autoStartBreak = false ⇒ dừng ở idle, chờ người dùng bấm */
    expect(next.phase).toBe('idle');
    expect(next.focusSessions).toBe(1);
    expect(next.completedRounds).toBe(1);
  });

  it('hoàn thành đủ số vòng focus ⇒ vào nghỉ dài rồi lại focus', () => {
    /* autoStart bật để đi qua hết chu kỳ mà không cần bấm */
    const auto: PomodoroConfig = { ...CONFIG, autoStartBreak: true, autoStartFocus: true };
    let state = startFocus(createPomodoro(auto), auto, START);
    let now = START;

    /* Vòng 1: focus 2' → break 1' (mốc tuyệt đối) */
    now = new Date(START.getTime() + 2 * 60_000);
    state = advancePomodoro(state, auto, now).state;
    expect(state.phase).toBe('break');

    now = new Date(START.getTime() + 3 * 60_000);
    state = advancePomodoro(state, auto, now).state;
    expect(state.phase).toBe('focus');

    /* Vòng 2: đủ `sessionsBeforeLongBreak` (2) ⇒ nghỉ dài */
    now = new Date(START.getTime() + 5 * 60_000);
    const { state: longState, finishedSession } = advancePomodoro(state, auto, now);
    state = longState;
    expect(state.phase).toBe('long-break');
    expect(state.focusSessions).toBe(2);
    expect(state.completedRounds).toBe(2);
    expect(state.endsAt).toBe(new Date(START.getTime() + 8 * 60_000).toISOString());
    expect(finishedSession!.actualMinutes).toBe(2);
    expect(state.totalFocusMinutes).toBe(4);

    /* Hết nghỉ dài ⇒ lại focus */
    now = new Date(START.getTime() + 8 * 60_000);
    state = advancePomodoro(state, auto, now).state;
    expect(state.phase).toBe('focus');
    expect(state.focusSessions).toBe(2);
    expect(roundsUntilLongBreak(state, auto)).toBe(2);
  });

  it('bỏ phiên thì về idle và không sinh phiên', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    const abandoned = abandonPomodoro(state, CONFIG);
    expect(abandoned.phase).toBe('idle');
    expect(abandoned.completedRounds).toBe(0);
  });
});

describe('pomodoro · tạm dừng và F5', () => {
  it('tạm dừng giữ nguyên mốc còn lại', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    const paused = pause(state, new Date(START.getTime() + 60_000));
    expect(paused.pauseStartedAt).not.toBeNull();
    /* Đang tạm dừng ⇒ hết giờ cũng không tự chuyển pha */
    expect(advancePomodoro(paused, CONFIG, new Date(START.getTime() + 5 * 60_000)).finishedSession).toBeNull();
  });

  it('tiếp tục thì mốc kết thúc được đẩy thêm đúng thời gian đã dừng', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    const paused = pause(state, new Date(START.getTime() + 60_000));
    const resumed = resume(paused, new Date(START.getTime() + 3 * 60_000));
    /* 2 giây focus, dừng thêm 2 phút ⇒ kết thúc lúc 04:00 */
    expect(resumed.endsAt).toBe(new Date(START.getTime() + 4 * 60_000).toISOString());
    expect(resumed.pauseStartedAt).toBeNull();
  });

  it('elapsed trừ đúng thời gian tạm dừng', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    const paused = pause(state, new Date(START.getTime() + 60_000));
    const at = new Date(START.getTime() + 4 * 60_000);
    /* Tổng 4 phút, đã dừng 3 phút ⇒ đã chạy 1 phút */
    expect(elapsedMs(paused, at)).toBe(60_000);
  });

  it('F5 giữa chu kỳ vẫn biết còn bao lâu (không đếm tick)', () => {
    const state = startFocus(createPomodoro(CONFIG), CONFIG, START);
    /* Giả lập mở lại trang sau 1 phút */
    const later = new Date(START.getTime() + 60_000);
    expect(remainingMs(state, later)).toBe(60_000);
    /* Hết giờ rồi nhưng chưa ai gọi advance ⇒ vẫn trả 0 (không tự nhảy pha) */
    expect(remainingMs(state, new Date(START.getTime() + 10 * 60_000))).toBe(0);
  });

  it('tổng thời lượng một chu kỳ khớp cấu hình', () => {
    expect(totalCycleMinutes(CONFIG)).toBe(2 * 2 + 1 * 1 + 3);
  });
});
