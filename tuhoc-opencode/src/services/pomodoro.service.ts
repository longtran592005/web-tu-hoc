import { env } from '@/lib/env';
import { http } from './http-client';
import { mockPomodoroService } from './mock/pomodoro.mock';
import type { PomodoroSession, PomodoroSettings } from '@/types';

export interface CompletePomodoroPayload {
  /** Nhãn công việc người dùng đặt trước khi bắt đầu */
  taskLabel: string;
  mode: PomodoroSession['mode'];
  startedAt: string;
  endedAt: string;
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  pauseCount?: number;
  courseId?: string;
}

export interface PomodoroService {
  getSettings(): Promise<PomodoroSettings>;
  updateSettings(patch: Partial<PomodoroSettings>): Promise<PomodoroSettings>;
  /** Danh sách phiên đã hoàn thành (mới nhất trước) */
  listSessions(): Promise<PomodoroSession[]>;
  /** Lưu một phiên vừa chạy xong; trả về phiên + thông điệp khuyến khích */
  completeSession(payload: CompletePomodoroPayload): Promise<PomodoroSession>;
}

export const httpPomodoroService: PomodoroService = {
  getSettings: () => http.get<PomodoroSettings>('/pomodoro/settings'),
  updateSettings: (patch) => http.patch<PomodoroSettings>('/pomodoro/settings', patch),
  listSessions: () => http.get<PomodoroSession[]>('/pomodoro/sessions'),
  completeSession: (payload) => http.post<PomodoroSession>('/pomodoro/sessions', payload),
};

export const pomodoroService: PomodoroService = env.useMock ? mockPomodoroService : httpPomodoroService;

export { mockPomodoroService };
