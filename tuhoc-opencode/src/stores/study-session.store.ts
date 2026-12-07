import { create } from 'zustand';
import { IDLE_PROMPT_SECONDS } from '@/lib/study-clock';
import type { StudyHeartbeatPayload, StudySessionState } from '@/types';

export type StudyResourceType = StudyHeartbeatPayload['resourceType'];

interface BeginInput {
  sessionId: string;
  resourceId: string;
  resourceTitle: string;
  resourceType: StudyResourceType;
  courseId?: string;
  position?: number;
}

/**
 * Trạng thái phiên học đang chạy, dùng chung giữa hook theo dõi và giao diện
 * (đồng hồ trên topbar, huy hiệu trạng thái, hộp thoại "Bạn còn đang học không?").
 */
interface StudySessionStoreState {
  state: StudySessionState;
  sessionId: string | null;
  resourceId: string | null;
  resourceTitle: string | null;
  resourceType: StudyResourceType | null;
  courseId?: string;
  /** Số giây học hiệu quả đã tích luỹ trong phiên */
  activeSeconds: number;
  /** Số giây chưa gửi lên server (chờ heartbeat kế tiếp) */
  pendingSeconds: number;
  startedAt: number | null;
  position: number;
  /** Đếm ngược khi hỏi "Bạn còn đang học không?" (giây) */
  idleCountdown: number | null;
  /** Số bản ghi heartbeat đang chờ gửi khi mất mạng */
  offlineQueued: number;

  begin: (input: BeginInput) => void;
  addSeconds: (seconds: number) => void;
  consumePending: () => number;
  setPosition: (position: number) => void;
  setState: (state: StudySessionState) => void;
  setIdleCountdown: (seconds: number | null) => void;
  setOfflineQueued: (count: number) => void;
  pause: () => void;
  resume: () => void;
  end: () => void;
  reset: () => void;
}

export const useStudySessionStore = create<StudySessionStoreState>((set, get) => ({
  state: 'idle',
  sessionId: null,
  resourceId: null,
  resourceTitle: null,
  resourceType: null,
  courseId: undefined,
  activeSeconds: 0,
  pendingSeconds: 0,
  startedAt: null,
  position: 0,
  idleCountdown: null,
  offlineQueued: 0,

  begin: (input) =>
    set({
      state: 'active',
      sessionId: input.sessionId,
      resourceId: input.resourceId,
      resourceTitle: input.resourceTitle,
      resourceType: input.resourceType,
      courseId: input.courseId,
      activeSeconds: 0,
      pendingSeconds: 0,
      startedAt: Date.now(),
      position: input.position ?? 0,
      idleCountdown: null,
    }),

  addSeconds: (seconds) =>
    set((state) => ({
      activeSeconds: state.activeSeconds + seconds,
      pendingSeconds: state.pendingSeconds + seconds,
    })),

  consumePending: () => {
    const pending = get().pendingSeconds;
    set({ pendingSeconds: 0 });
    return pending;
  },

  setPosition: (position) => set({ position }),

  setState: (state) => set({ state, ...(state === 'active' ? { idleCountdown: null } : {}) }),

  setIdleCountdown: (seconds) => set({ idleCountdown: seconds }),

  setOfflineQueued: (count) => set({ offlineQueued: count }),

  pause: () => set({ state: 'paused', idleCountdown: null }),

  resume: () => set({ state: 'active', idleCountdown: null }),

  end: () => set({ state: 'idle', idleCountdown: null }),

  reset: () =>
    set({
      state: 'idle',
      sessionId: null,
      resourceId: null,
      resourceTitle: null,
      resourceType: null,
      courseId: undefined,
      activeSeconds: 0,
      pendingSeconds: 0,
      startedAt: null,
      position: 0,
      idleCountdown: null,
    }),
}));

export { IDLE_PROMPT_SECONDS };
