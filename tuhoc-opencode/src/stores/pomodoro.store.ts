'use client';

import { create } from 'zustand';
import { POMODORO } from '@/lib/constants';
import { gamificationService, pomodoroService } from '@/services';
import type { PomodoroSettings } from '@/types';

/**
 * **Đồng hồ Pomodoro dùng chung cho Topbar và trang công cụ** (mốc 6, mục 6).
 *
 * Vì sao là zustand store: widget trên Topbar phải **tiếp tục chạy khi người
 * dùng chuyển trang** — trạng thái nằm ngoài React tree của từng trang. Widget
 * và trang /tools/pomodoro đọc cùng một nguồn sự thật duy nhất.
 *
 * Quy tắc XP (mục 1): Pomodoro chỉ là **đồng hồ tập trung**, KHÔNG cộng XP trực
 * tiếp — thời gian học hiệu quả tính theo phiên tài liệu/video (đã có test loại
 * trừ đếm kép). Phiên focus đăng ký vào nhật ký (`pomodoro-complete`) và làm
 * mới số liệu streak ngay.
 */

export type PomodoroPhase = 'idle' | 'focus' | 'break' | 'long-break';

interface PomodoroState {
  settings: PomodoroSettings | null;
  phase: PomodoroPhase;
  running: boolean;
  /** Giây còn lại của pha hiện tại */
  remainingSec: number;
  /** Giây toàn bộ pha (tính % hoàn thành) */
  phaseTotalSec: number;
  /** Tên công việc người dùng đặt cho phiên tập trung */
  taskLabel: string;
  /** Số phiên tập trung hoàn tất trong chu kỳ hiện tại */
  cycleCount: number;
  /** Số lần pause của phiên đang chạy (ghi lên bản ghi phiên) */
  pauseCount: number;
  startedAtIso: string | null;
  hydrated: boolean;

  initialize: () => Promise<void>;
  start: () => void;
  pause: () => void;
  /** Dừng lại giữa chừng — phiên focus chạy được ≥ 1 phút vẫn được ghi nhật ký */
  stopAndLog: () => Promise<void>;
  /** Chuyển sang pha tiếp theo ngay (focus → nghỉ → focus) */
  skipPhase: () => Promise<void>;
  setTaskLabel: (label: string) => void;
}

/** @internal — một timer duy nhất cho toàn ứng dụng, tránh hai interval chạy song song */
let tickInterval: ReturnType<typeof setInterval> | null = null;

function phaseMinutes(phase: Exclude<PomodoroPhase, 'idle'>, settings: PomodoroSettings): number {
  if (phase === 'focus') return settings.focusMinutes;
  if (phase === 'break') return settings.breakMinutes;
  return settings.longBreakMinutes;
}

function defaultSettings(): PomodoroSettings {
  return {
    focusMinutes: POMODORO.defaults.focusMinutes,
    breakMinutes: POMODORO.defaults.breakMinutes,
    longBreakMinutes: POMODORO.defaults.longBreakMinutes,
    sessionsBeforeLongBreak: POMODORO.defaults.sessionsBeforeLongBreak,
    autoStartBreak: false,
    autoStartFocus: false,
    soundEnabled: true,
  };
}

export const usePomodoroStore = create<PomodoroState>((set, get) => {
  function clearTick(): void {
    if (tickInterval !== null) {
      clearInterval(tickInterval);
      tickInterval = null;
    }
  }

  function ensureTicking(): void {
    clearTick();
    tickInterval = setInterval(() => {
      const state = get();
      if (!state.running) {
        clearTick();
        return;
      }
      if (state.remainingSec <= 1) {
        void onPhaseFinished();
        return;
      }
      set({ remainingSec: state.remainingSec - 1 });
    }, 1000);
  }

  /** Pha vừa kết thúc — ghi phiên focus rồi chuyển sang pha kế tiếp */
  async function onPhaseFinished(): Promise<void> {
    clearTick();
    const state = get();
    const settings = state.settings;
    if (!settings) return;

    if (state.phase === 'focus') {
      set({ remainingSec: 0 });
      await logSession({ completed: true });
      const nextPhase: PomodoroPhase =
        (state.cycleCount + 1) % Math.max(1, settings.sessionsBeforeLongBreak) === 0 ? 'long-break' : 'break';
      set((prev) => ({ cycleCount: prev.cycleCount + 1, startedAtIso: null }));
      if (settings.autoStartBreak) {
        beginPhase(nextPhase, true);
        return;
      }
      set({ phase: nextPhase, running: false });
      return;
    }

    /* Nghỉ xong → về trạng thái chờ */
    if (settings.autoStartFocus) {
      beginPhase('focus', true);
      return;
    }
    set({ phase: 'idle', running: false, remainingSec: 0, startedAtIso: null });
  }

  function beginPhase(phase: Exclude<PomodoroPhase, 'idle'>, running: boolean): void {
    const settings = get().settings;
    if (!settings) return;
    const seconds = Math.round(phaseMinutes(phase, settings) * 60);
    set({
      phase,
      running,
      remainingSec: seconds,
      phaseTotalSec: seconds,
      startedAtIso: phase === 'focus' ? new Date().toISOString() : null,
      pauseCount: 0,
    });
    if (running) ensureTicking();
    else clearTick();
  }

  /** Ghi một phiên focus vào nhật ký + làm mới số liệu streak */
  async function logSession(options: { completed: boolean }): Promise<void> {
    const state = get();
    if (state.phase !== 'focus' || !state.startedAtIso) return;
    const settings = state.settings ?? defaultSettings();
    const elapsedMinutes = Math.round(((state.phaseTotalSec - state.remainingSec) / 60) * 10) / 10;
    if (elapsedMinutes < 1) return;
    await pomodoroService.completeSession({
      taskLabel: state.taskLabel.trim() || 'Phiên tập trung',
      mode: 'focus',
      startedAt: state.startedAtIso,
      endedAt: new Date().toISOString(),
      plannedMinutes: settings.focusMinutes,
      actualMinutes: elapsedMinutes,
      completed: options.completed,
      pauseCount: state.pauseCount,
    });
    /* Số phút hôm nay trên chip streak + trang thành tích cập nhật theo */
    void gamificationService.getStreak().catch(() => undefined);
  }

  return {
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

    async initialize() {
      if (get().hydrated) return;
      set({ hydrated: true });
      try {
        const settings = await pomodoroService.getSettings();
        set({ settings });
      } catch {
        set({ settings: defaultSettings() });
      }
    },

    start() {
      const state = get();
      /* Idle: bắt đầu phiên focus mới (dùng cài đặt đã nạp, nếu chưa có thì mặc định) */
      if (state.phase === 'idle') {
        if (!state.settings) set({ settings: defaultSettings() });
        beginPhase('focus', true);
        return;
      }
      if (!state.running) {
        set({ running: true });
        ensureTicking();
      }
    },

    pause() {
      if (!get().running) return;
      set((state) => ({ running: false, pauseCount: state.pauseCount + 1 }));
      clearTick();
    },

    async stopAndLog() {
      clearTick();
      const state = get();
      if (state.phase === 'focus' && state.startedAtIso) {
        set({ remainingSec: 0 });
        await logSession({ completed: false });
      }
      set({ phase: 'idle', running: false, remainingSec: 0, startedAtIso: null });
    },

    async skipPhase() {
      clearTick();
      set({ remainingSec: Math.min(get().remainingSec, 1) });
      await onPhaseFinished();
    },

    setTaskLabel(value) {
      set({ taskLabel: value });
    },
  };
});

/** Định dạng mm:ss cho đồng hồ đếm ngược */
export function formatPomodoroClock(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const seconds = Math.max(0, totalSeconds) % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
