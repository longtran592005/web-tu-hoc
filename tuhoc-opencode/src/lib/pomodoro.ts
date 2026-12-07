import { POMODORO } from './constants';
import type { ID, ISODateString, PomodoroSession } from '@/types';

/**
 * **Máy trạng thái Pomodoro** (mốc 6, mục 6).
 *
 * Luồng: `idle → focus → (break → focus)* → long-break`.
 * - Nhận `now` từ ngoài vào nên **có thể kiểm thử mọi tình huống** (qua nhiều chu kỳ,
 *   tạm dừng/tiếp tục, F5 giữa chu kỳ, bỏ phiên).
 * - Tính thời gian theo **mốc tuyệt đối** (`endsAt`), không đếm tick ⇒ tab bị ẩn hay
 *   máy sleep vẫn đúng.
 */

export type PomodoroPhase = 'idle' | 'focus' | 'break' | 'long-break';

export interface PomodoroConfig {
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
  soundEnabled: boolean;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  /** Vòng focus đã hoàn thành (bắt đầu từ 0) */
  completedRounds: number;
  /** Mốc bắt đầu của giai đoạn hiện tại (null khi idle) */
  startedAt: ISODateString | null;
  /** Mốc kết thúc của giai đoạn hiện tại (null khi idle) */
  endsAt: ISODateString | null;
  /** Số ms đã tạm dừng cộng dồn (trừ khỏi thời gian chạy thực) */
  pausedMs: number;
  pauseStartedAt: ISODateString | null;
  /** Số phiên focus đã hoàn thành trong chuỗi hiện tại */
  focusSessions: number;
  /** Số phút tập trung thực tế (đã trừ lúc tạm dừng) */
  totalFocusMinutes: number;
}

export function defaultPomodoroConfig(overrides: Partial<PomodoroConfig> = {}): PomodoroConfig {
  return { ...POMODORO.defaults, autoStartBreak: false, autoStartFocus: false, soundEnabled: true, ...overrides };
}

export function createPomodoro(config: Partial<PomodoroConfig> = {}): PomodoroState {
  return {
    phase: 'idle',
    completedRounds: 0,
    startedAt: null,
    endsAt: null,
    pausedMs: 0,
    pauseStartedAt: null,
    focusSessions: 0,
    totalFocusMinutes: 0,
  };
}

function phaseMinutes(config: PomodoroConfig, phase: PomodoroPhase): number {
  switch (phase) {
    case 'focus':
      return config.focusMinutes;
    case 'break':
      return config.breakMinutes;
    case 'long-break':
      return config.longBreakMinutes;
    default:
      return 0;
  }
}

function addMinutes(from: Date, minutes: number): Date {
  return new Date(from.getTime() + minutes * 60_000);
}

/** Bắt đầu một giai đoạn mới tại `now` */
export function startPhase(state: PomodoroState, config: PomodoroConfig, phase: PomodoroPhase, now: Date = new Date()): PomodoroState {
  if (phase === 'idle') return createPomodoro(config);
  const startedAt = now.toISOString();
  return {
    ...state,
    phase,
    startedAt,
    endsAt: addMinutes(now, phaseMinutes(config, phase)).toISOString(),
    pauseStartedAt: null,
    pausedMs: state.pauseStartedAt ? state.pausedMs : state.pausedMs,
  };
}

/** Bắt đầu phiên tập trung */
export function startFocus(state: PomodoroState, config: PomodoroConfig, now: Date = new Date()): PomodoroState {
  return startPhase(state, config, 'focus', now);
}

export function pause(state: PomodoroState, now: Date = new Date()): PomodoroState {
  if (state.phase === 'idle' || state.pauseStartedAt) return state;
  return { ...state, pauseStartedAt: now.toISOString() };
}

export function resume(state: PomodoroState, now: Date = new Date()): PomodoroState {
  if (!state.pauseStartedAt || !state.endsAt) return state;
  const pausedFor = now.getTime() - new Date(state.pauseStartedAt).getTime();
  const endsAt = new Date(new Date(state.endsAt).getTime() + pausedFor);
  return { ...state, endsAt: endsAt.toISOString(), pausedMs: state.pausedMs + pausedFor, pauseStartedAt: null };
}

/** Còn bao nhiêu mili-giây nữa tới khi giai đoạn kết thúc (0 nếu đã tới) */
export function remainingMs(state: PomodoroState, now: Date = new Date()): number {
  if (!state.endsAt || state.pauseStartedAt) return 0;
  return Math.max(0, new Date(state.endsAt).getTime() - now.getTime());
}

/** Số mili-giây đã trôi qua của giai đoạn hiện tại (đã trừ lúc tạm dừng) */
export function elapsedMs(state: PomodoroState, now: Date = new Date()): number {
  if (!state.startedAt || !state.endsAt) return 0;
  const total = new Date(state.endsAt).getTime() - new Date(state.startedAt).getTime();
  const pause = state.pauseStartedAt ? now.getTime() - new Date(state.pauseStartedAt).getTime() : 0;
  return Math.max(0, Math.min(total, now.getTime() - new Date(state.startedAt).getTime() - (state.pausedMs + pause)));
}

/**
 * Bước thời gian: nếu giai đoạn hiện tại đã kết thúc thì chuyển sang giai đoạn kế tiếp.
 * Trả về `{ state, finishedSession }` — `finishedSession` chỉ có khi một phiên focus kết thúc.
 */
export function advancePomodoro(
  state: PomodoroState,
  config: PomodoroConfig,
  now: Date = new Date(),
): { state: PomodoroState; finishedSession: PomodoroSession | null } {
  if (state.phase === 'idle' || !state.endsAt) return { state, finishedSession: null };
  if (state.pauseStartedAt) return { state, finishedSession: null };
  if (now.getTime() < new Date(state.endsAt).getTime()) return { state, finishedSession: null };

  const endedAt = new Date(state.endsAt);
  const focusDuration = Math.round(((endedAt.getTime() - new Date(state.startedAt!).getTime() - state.pausedMs) / 60_000) * 10) / 10;

  if (state.phase === 'focus') {
    const focusSessions = state.focusSessions + 1;
    const completedRounds = state.completedRounds + 1;
    const totalFocusMinutes = Math.round((state.totalFocusMinutes + focusDuration) * 10) / 10;
    const finishedSession: PomodoroSession = {
      id: `ps_${Math.round(now.getTime())}`,
      userId: '',
      taskLabel: '',
      mode: 'focus',
      startedAt: state.startedAt!,
      endedAt: endedAt.toISOString(),
      plannedMinutes: config.focusMinutes,
      actualMinutes: focusDuration,
      pauseCount: Math.round(state.pausedMs / 60_000),
      completed: true,
      countedStudySeconds: Math.round(focusDuration * 60),
      excludedFromStudyTime: false,
    };
    const nextPhase: PomodoroPhase =
      focusSessions % config.sessionsBeforeLongBreak === 0 ? 'long-break' : 'break';
    const next = startPhase(
      { ...state, focusSessions, completedRounds, totalFocusMinutes, pausedMs: 0 },
      config,
      nextPhase,
      endedAt,
    );
    const stopped: PomodoroState = { ...next, phase: 'idle', startedAt: null, endsAt: null };
    return { state: config.autoStartBreak ? next : stopped, finishedSession };
  }

  /* break / long-break kết thúc ⇒ sẵn sàng cho vòng focus kế tiếp */
  const next = startPhase(
    { ...state, pausedMs: 0 },
    config,
    'focus',
    endedAt,
  );
  const resumed: PomodoroState = config.autoStartFocus ? next : { ...next, phase: 'idle', startedAt: null, endsAt: null };
  return { state: resumed, finishedSession: null };
}

/** Bỏ phiên đang chạy — không sinh phiên tập trung */
export function abandonPomodoro(state: PomodoroState, config: Partial<PomodoroConfig> = {}): PomodoroState {
  return createPomodoro(config);
}

/** Nhãn hiển thị của một pha */
export function phaseLabelKey(phase: PomodoroPhase): string {
  switch (phase) {
    case 'focus':
      return 'pomodoro.phase.focus';
    case 'break':
      return 'pomodoro.phase.break';
    case 'long-break':
      return 'pomodoro.phase.longBreak';
    default:
      return 'pomodoro.phase.idle';
  }
}

/** Số vòng còn lại trước khi được nghỉ dài */
export function roundsUntilLongBreak(state: PomodoroState, config: PomodoroConfig): number {
  const target = Math.max(1, config.sessionsBeforeLongBreak);
  return target - (state.focusSessions % target);
}

/** Tổng số phút của một cấu hình (dùng cho bảng cài đặt) */
export function totalCycleMinutes(config: PomodoroConfig): number {
  return config.focusMinutes * config.sessionsBeforeLongBreak + config.breakMinutes * (config.sessionsBeforeLongBreak - 1) + config.longBreakMinutes;
}

/** id phiên ổn định theo mốc thời gian bắt đầu (dùng cho thống kê) */
export function pomodoroSessionId(startedAt: ISODateString, userId: ID): ID {
  return `ps_${userId}_${startedAt.replace(/[^0-9]/g, '')}`;
}
