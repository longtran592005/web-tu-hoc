import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { AppError } from '@/lib/errors';
import { POMODORO } from '@/lib/constants';
import { db } from './db';
import { ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import { vnDateKey } from '@/lib/vn-date';
import type { PomodoroSession, PomodoroSettings } from '@/types';
import type { CompletePomodoroPayload, PomodoroService } from '../pomodoro.service';

/**
 * Mock **Pomodoro** (mốc 6, mục 1/công cụ học tập).
 *
 * Phiên hoàn thành được ghi vào `db.pomodoroSessions` (per-user snapshot) và
 * phát sự kiện `pomodoro-complete` cho nhật ký học tập. Phần **thời gian học
 * hiệu quả** cộng XP vẫn theo các phiên `studySessions` — Pomodoro chỉ là
 * "đồng hồ", không cộng XP trực tiếp để không lạm dụng treo trang cho XP.
 */

export function defaultPomodoroSettings(): PomodoroSettings {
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

export const mockPomodoroService: PomodoroService = {
  async getSettings(): Promise<PomodoroSettings> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return { ...db.pomodoroSettings };
  },

  async updateSettings(patch: Partial<PomodoroSettings>): Promise<PomodoroSettings> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const next: PomodoroSettings = { ...db.pomodoroSettings, ...patch };
    const limitError = (value: number, min: number, max: number, label: string) =>
      value < min || value > max ? AppError.validation(`${label} phải trong khoảng ${min}–${max} phút.`) : null;
    const focusError = limitError(next.focusMinutes, POMODORO.minMinutes, POMODORO.maxFocusMinutes, 'Thời lượng tập trung');
    if (focusError) throw focusError;
    const breakError = limitError(next.breakMinutes, 1, POMODORO.maxBreakMinutes, 'Nghỉ ngắn');
    if (breakError) throw breakError;
    const longBreakError = limitError(next.longBreakMinutes, 1, POMODORO.maxBreakMinutes, 'Nghỉ dài');
    if (longBreakError) throw longBreakError;
    if (next.sessionsBeforeLongBreak < 1 || next.sessionsBeforeLongBreak > 8) {
      throw AppError.validation('Số phiên trước nghỉ dài phải từ 1 đến 8.');
    }
    db.pomodoroSettings = next;
    persistLearning();
    return { ...db.pomodoroSettings };
  },

  async listSessions(): Promise<PomodoroSession[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    return db.pomodoroSessions
      .filter((session) => session.userId === db.currentUserId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  },

  async completeSession(payload: CompletePomodoroPayload): Promise<PomodoroSession> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    if (payload.actualMinutes < 0 || payload.plannedMinutes <= 0) {
      throw AppError.validation('Dữ liệu phiên Pomodoro không hợp lệ.');
    }
    const session: PomodoroSession = {
      id: makeId('pomo'),
      userId: db.currentUserId,
      courseId: payload.courseId,
      taskLabel: payload.taskLabel.trim() || 'Phiên tập trung',
      mode: payload.mode,
      startedAt: payload.startedAt,
      endedAt: payload.endedAt,
      plannedMinutes: payload.plannedMinutes,
      actualMinutes: Math.round(payload.actualMinutes),
      completed: payload.completed,
      countedStudySeconds: Math.round(payload.actualMinutes * 60),
      pauseCount: payload.pauseCount ?? 0,
    };
    db.pomodoroSessions = [...db.pomodoroSessions, session];
    /* Nhật ký học tập biết Pomodoro chạy đủ buổi (không FileWriter XP). */
    db.learningEvents = [
      ...db.learningEvents,
      {
        id: makeId('lev'),
        type: 'pomodoro-complete',
        userId: db.currentUserId,
        conceptIds: [],
        payload: {
          sessionId: session.id,
          minutes: session.actualMinutes,
          completed: payload.completed,
          mode: payload.mode,
        },
        occurredAt: payload.endedAt,
        processed: false,
      },
    ];
    persistLearning();
    return session;
  },
};

/** Thống kê phút tập trung theo ngày (Dashboard + tham khảo cho heat map) */
export function pomodoroMinutesToday(now = new Date()): number {
  ensureLearningHydrated();
  const today = vnDateKey(now);
  return db.pomodoroSessions
    .filter((session) => session.userId === db.currentUserId && vnDateKey(new Date(session.startedAt)) === today)
    .reduce((sum, session) => sum + session.actualMinutes, 0);
}
