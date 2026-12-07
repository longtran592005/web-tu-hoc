'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { env } from '@/lib/env';
import { offlineQueue } from '@/lib/storage';
import { createId } from '@/lib/id';
import {
  acquireStudyLock,
  createTabId,
  isLockHeldByOther,
  refreshStudyLock,
  releaseStudyLock,
} from '@/lib/study-lock';
import { appendSegment, computeEffectiveSeconds, coveragePercent } from '@/lib/study-time';
import { READING_INTERACTION_WINDOW_MS, decideTick } from '@/lib/study-clock';
import { useSettingsStore } from '@/stores/settings.store';
import { useStudySessionStore, type StudyResourceType } from '@/stores/study-session.store';
import { studyService } from '@/services/study.service';
import type { StudyHeartbeatPayload, StudyPauseReason, StudySessionState, WatchSegment } from '@/types';

/** Các sự kiện được coi là "còn tương tác" */
const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'mousemove',
  'mousedown',
  'keydown',
  'scroll',
  'touchstart',
  'pointerdown',
];

/**
 * Khoảng thử lại khi tab khác đang giữ khoá phiên học. Nhờ vậy tab đang chờ sẽ
 * tự tiếp quản ngay khi tab kia đóng/reload (khoá hết hạn sau 8 giây) thay vì
 * kẹt vĩnh viễn ở trạng thái "Tạm dừng (tab khác đang học)".
 */
const LOCK_RETRY_MS = 2_000;

function detectDevice(): StudyHeartbeatPayload['device'] {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth < 640) return 'mobile';
  if (window.innerWidth < 1024) return 'tablet';
  return 'desktop';
}

export interface UseStudyTrackerOptions {
  resourceId: string;
  resourceTitle: string;
  resourceType: StudyResourceType;
  courseId?: string;
  /** Bật/tắt theo dõi (ví dụ chỉ bật khi trình xem đã tải xong) */
  enabled?: boolean;
  /** Với video: media đang phát hay không. Với PDF: để trống. */
  playing?: boolean;
  /**
   * Với tài liệu đọc (PDF/slide): chỉ tính thời gian khi có tương tác trong
   * 60 giây gần nhất (mục 7, ý 2). Bật cho trình xem PDF.
   */
  requireInteraction?: boolean;
  /** Vị trí phát hiện tại (giây) để ghi nhận vùng đã xem */
  currentTime?: number;
  /** Thời lượng video (giây) */
  durationSeconds?: number;
  /** Dấu thời gian tương tác gần nhất với tài liệu PDF (ms) */
  lastInteractionAt?: number;
}

export interface UseStudyTrackerResult {
  state: StudySessionState;
  activeSeconds: number;
  idleCountdown: number | null;
  offlineQueued: number;
  todayMinutes: number;
  segments: WatchSegment[];
  effectiveSeconds: number;
  coverage: number;
  /** Lý do đang không ghi nhận (để hiện "Tạm dừng (lý do)") */
  pauseReason: StudyPauseReason | null;
  acknowledgeStillStudying: () => void;
  pause: () => void;
  resume: () => void;
  finish: () => void;
}

/**
 * Động cơ ghi nhận thời gian học thực tế (mục 7).
 *
 * Nguyên tắc:
 * - Chỉ tính khi tab đang hiển thị VÀ cửa sổ đang được chọn (mặc định).
 * - Video: chỉ tính khi media thực sự đang phát; đoạn xem được gộp nên tua lại
 *   không tăng thời gian.
 * - Sau `idleTimeoutMinutes` không tương tác, hỏi "Bạn còn đang học không?" và
 *   đếm ngược 60 giây; không phản hồi thì tự tạm dừng.
 * - Heartbeat gửi mỗi 15 giây; khi mất mạng thì xếp vào hàng đợi ngoại tuyến và
 *   gửi lại khi có mạng.
 * - Chỉ một tab được ghi nhận nhờ khoá phiên học (localStorage + BroadcastChannel).
 */
export function useStudyTracker(options: UseStudyTrackerOptions): UseStudyTrackerResult {
  const {
    resourceId,
    resourceTitle,
    resourceType,
    courseId,
    enabled = true,
    playing = true,
    requireInteraction = false,
    currentTime,
    durationSeconds,
    lastInteractionAt,
  } = options;

  const store = useStudySessionStore();
  const trackOnlyWhenFocused = useSettingsStore((state) => state.settings.study.trackOnlyWhenFocused);
  const idleTimeoutMinutes = useSettingsStore((state) => state.settings.study.idleTimeoutMinutes);

  const [segments, setSegments] = useState<WatchSegment[]>([]);
  const [effectiveSeconds, setEffectiveSeconds] = useState(0);
  /** Bản sao ref của effectiveSeconds — dùng trong handler unload (stale closure) */
  const effectiveSecondsRef = useRef(0);
  const [coverage, setCoverage] = useState(0);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [pauseReason, setPauseReason] = useState<StudyPauseReason | null>(null);

  const tabIdRef = useRef<string>('');
  const lastActivityRef = useRef<number>(Date.now());
  const startedRef = useRef(false);
  const playingRef = useRef(playing);
  const currentTimeRef = useRef(currentTime);
  const segmentsRef = useRef<WatchSegment[]>([]);
  const todayMinutesRef = useRef(0);
  /** Hàm xin khoá + mở phiên, dùng lại được khi bị tab khác chặn */
  const claimAndStartRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  /** Đánh dấu người dùng còn tương tác */
  const markActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    const current = useStudySessionStore.getState();
    if (current.state === 'idle-warning') current.setState('active');
  }, []);

  const acknowledgeStillStudying = useCallback(() => markActivity(), [markActivity]);

  const pause = useCallback(() => useStudySessionStore.getState().pause(), []);
  const resume = useCallback(() => useStudySessionStore.getState().resume(), []);

  /** Gửi heartbeat hiện tại; mất mạng thì xếp hàng chờ */
  const flushHeartbeat = useCallback(
    async (useBeacon = false) => {
      const current = useStudySessionStore.getState();
      if (!current.sessionId || !current.resourceId || !current.resourceType) return;
      const pending = current.consumePending();
      if (pending <= 0 && !useBeacon) return;

      const payload: StudyHeartbeatPayload = {
        eventId: createId('evt'),
        sessionId: current.sessionId,
        resourceId: current.resourceId,
        resourceType: current.resourceType,
        courseId: current.courseId,
        activeSeconds: Math.max(1, Math.round(pending)),
        position: current.position,
        segments: segmentsRef.current,
        occurredAt: new Date().toISOString(),
        device: detectDevice(),
      };

      if (useBeacon) {
        studyService.sendHeartbeatBeacon(payload);
        return;
      }

      try {
        const result = await studyService.sendHeartbeat(payload);
        todayMinutesRef.current = result.todayMinutes;
        setTodayMinutes(result.todayMinutes);
        useStudySessionStore.getState().setOfflineQueued(offlineQueue.size());
      } catch (err: unknown) {
        const isLocked =
          (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 423) ||
          (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'SESSION_LOCKED') ||
          (err instanceof Error && err.message.includes('SESSION_LOCKED'));
        if (isLocked) {
          useStudySessionStore.getState().setState('blocked');
          return;
        }
        offlineQueue.push({
          id: createId('hq'),
          endpoint: '/study/heartbeat',
          method: 'POST',
          payload,
          createdAt: new Date().toISOString(),
          attempts: 0,
        });
        useStudySessionStore.getState().setOfflineQueued(offlineQueue.size());
      }
    },
    [],
  );

  /** Đồng bộ hàng đợi khi có mạng trở lại */
  const syncOffline = useCallback(async () => {
    const items = offlineQueue.all();
    if (items.length === 0) return;
    const payloads = items.map((item) => item.payload as StudyHeartbeatPayload);
    try {
      const { synced } = await studyService.syncOfflineHeartbeats(payloads);
      offlineQueue.replaceAll(items.slice(synced));
      useStudySessionStore.getState().setOfflineQueued(offlineQueue.size());
    } catch {
      /* thử lại ở lần có mạng kế tiếp */
    }
  }, []);

  const finish = useCallback(() => {
    void flushHeartbeat(true);
    useStudySessionStore.getState().end();
  }, [flushHeartbeat]);

  /* ---------- Khởi tạo phiên + khoá liên tab ---------- */
  useEffect(() => {
    if (!enabled || startedRef.current) return;
    startedRef.current = true;

    const tabId = createTabId();
    tabIdRef.current = tabId;
    lastActivityRef.current = Date.now();

    let cancelled = false;
    let retryTimer: number | null = null;

    /**
     * Xin khoá phiên học rồi mở phiên.
     * Nếu tab khác đang giữ khoá (đang là tab ghi nhận), tab này chuyển sang
     * `blocked` và thử lại mỗi 2 giây — khi tab kia đóng/reload thì khoá hết hạn
     * và tab này tự tiếp quản, không bị kẹt ở trạng thái tạm dừng.
     */
    const claimAndStart = () => {
      if (cancelled) return;

      if (!acquireStudyLock(tabId, resourceTitle) || isLockHeldByOther(tabId)) {
        useStudySessionStore.getState().setState('blocked');
        retryTimer = window.setTimeout(claimAndStart, LOCK_RETRY_MS);
        return;
      }

      void studyService
        .startSession({ resourceId, resourceType, courseId })
        .then((session) => {
          if (cancelled) return;
          useStudySessionStore.getState().begin({
            sessionId: session.id,
            resourceId,
            resourceTitle,
            resourceType,
            courseId,
            position: session.positionStart,
          });
          useStudySessionStore.getState().setState('active');
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const isLocked =
            (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 423) ||
            (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'SESSION_LOCKED') ||
            (err instanceof Error && err.message.includes('SESSION_LOCKED'));
          if (isLocked) {
            useStudySessionStore.getState().setState('blocked');
            retryTimer = window.setTimeout(claimAndStart, LOCK_RETRY_MS);
            return;
          }
          // Vẫn tạo phiên tạm ở client để không mất dữ liệu học
          useStudySessionStore.getState().begin({
            sessionId: createId('ses'),
            resourceId,
            resourceTitle,
            resourceType,
            courseId,
          });
        });
    };

    claimAndStartRef.current = claimAndStart;
    claimAndStart();

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      claimAndStartRef.current = null;
      startedRef.current = false;
      const sId = useStudySessionStore.getState().sessionId;
      if (sId) {
        studyService.endSession({
          sessionId: sId,
          activeSeconds: effectiveSeconds,
          position: currentTimeRef.current ?? 0,
        }).catch(() => {});
      }
      void flushHeartbeat(true);
      releaseStudyLock(tabId);
      useStudySessionStore.getState().reset();
      setSegments([]);
      segmentsRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, resourceId, resourceType, courseId, resourceTitle]);

  /* ---------- Kênh liên tab ---------- */
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('alh-study');
    channel.onmessage = (event: MessageEvent<{ type: string; tabId: string }>) => {
      const state = useStudySessionStore.getState();
      if (event.data.type === 'claim' && event.data.tabId !== tabIdRef.current) {
        if (state.state === 'active') state.setState('blocked');
      }
      if (event.data.type === 'release') {
        refreshStudyLock(tabIdRef.current, resourceTitle);
        const current = useStudySessionStore.getState();
        // Tab chưa kịp mở phiên (đang chờ khoá) thì xin khoá lại ngay
        if (!current.sessionId) claimAndStartRef.current?.();
        else if (current.state === 'blocked') current.setState('active');
      }
    };
    channel.postMessage({ type: 'claim', tabId: tabIdRef.current });
    return () => channel.close();
  }, [resourceTitle]);

  /* ---------- Sự kiện tương tác / hiển thị ---------- */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleActivity = () => markActivity();

    const handleVisibility = () => {
      const state = useStudySessionStore.getState();
      if (document.hidden) state.pause();
      else if (state.state === 'paused') state.resume();
    };

    const handleBlur = () => {
      if (trackOnlyWhenFocused) useStudySessionStore.getState().pause();
    };
    const handleFocus = () => {
      const state = useStudySessionStore.getState();
      markActivity();
      if (state.state === 'paused') state.resume();
    };

    const handlePageHide = () => {
      void flushHeartbeat(true);
      // Full navigation / đóng tab: React cleanup KHÔNG chạy trên unload, nên
      // phiên không được end → lần mở sau bị 423 (khoá còn giữ) tới ~20s. Gửi
      // beacon end-session để backend chốt phiên và nhả khoá ngay.
      const current = useStudySessionStore.getState();
      if (current.sessionId) {
        studyService.sendEndSessionBeacon({
          sessionId: current.sessionId,
          activeSeconds: effectiveSecondsRef.current,
          position: currentTimeRef.current ?? 0,
        });
      }
    };

    const handleOnline = () => {
      void syncOffline();
    };

    ACTIVITY_EVENTS.forEach((eventName) => window.addEventListener(eventName, handleActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      ACTIVITY_EVENTS.forEach((eventName) => window.removeEventListener(eventName, handleActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [markActivity, trackOnlyWhenFocused, flushHeartbeat, syncOffline]);

  /* ---------- Vòng lặp đếm giây ---------- */
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      const state = useStudySessionStore.getState();

      // Với PDF, coi tương tác gần đây là dấu hiệu còn học
      if (typeof lastInteractionAt === 'number' && now - lastInteractionAt < READING_INTERACTION_WINDOW_MS) {
        lastActivityRef.current = Math.max(lastActivityRef.current, lastInteractionAt);
      }

      const decision = decideTick({
        now,
        state: state.state,
        visible: !document.hidden,
        focused: document.hasFocus(),
        trackOnlyWhenFocused,
        playing: playingRef.current,
        requireInteraction,
        lastActivityAt: lastActivityRef.current,
        idleTimeoutMs: idleTimeoutMinutes * 60_000,
        idleCountdown: state.idleCountdown,
      });

      if (decision.nextState) state.setState(decision.nextState);
      if (decision.nextCountdown !== undefined) state.setIdleCountdown(decision.nextCountdown);
      setPauseReason(decision.count ? null : (decision.reason ?? null));

      console.log('[StudyTick]', JSON.stringify({
        state: state.state,
        playing: playingRef.current,
        trackOnlyWhenFocused,
        focused: document.hasFocus(),
        count: decision.count,
        reason: decision.reason,
        pending: state.pendingSeconds,
      }));

      if (!decision.count) return;

      state.addSeconds(1);
      if (decision.resetActivity) lastActivityRef.current = now;

      // Ghi nhận vùng đã xem từ vị trí media
      if (typeof currentTimeRef.current === 'number' && currentTimeRef.current > 0) {
        const next = appendSegment(segmentsRef.current, {
          start: Math.max(0, currentTimeRef.current - 1),
          end: currentTimeRef.current,
        });
        segmentsRef.current = next;
        setSegments(next);
        setEffectiveSeconds(computeEffectiveSeconds(next, durationSeconds));
        effectiveSecondsRef.current = computeEffectiveSeconds(next, durationSeconds);
        if (durationSeconds && durationSeconds > 0) setCoverage(coveragePercent(next, durationSeconds));
      }
    }, 1_000);

    return () => window.clearInterval(interval);
  }, [idleTimeoutMinutes, trackOnlyWhenFocused, requireInteraction, durationSeconds, lastInteractionAt]);

  /* ---------- Làm mới khoá + heartbeat định kỳ ---------- */
  useEffect(() => {
    if (!enabled) return;
    const lockInterval = window.setInterval(() => refreshStudyLock(tabIdRef.current, resourceTitle), 4_000);
    const heartbeatInterval = window.setInterval(
      () => void flushHeartbeat(false),
      Math.max(5, env.heartbeatIntervalSeconds) * 1_000,
    );
    void syncOffline();
    return () => {
      window.clearInterval(lockInterval);
      window.clearInterval(heartbeatInterval);
    };
  }, [enabled, resourceTitle, flushHeartbeat, syncOffline]);

  /* ---------- Vị trí media ---------- */
  useEffect(() => {
    if (typeof currentTime === 'number') useStudySessionStore.getState().setPosition(currentTime);
  }, [currentTime]);

  return useMemo(
    () => ({
      state: store.state,
      activeSeconds: store.activeSeconds,
      idleCountdown: store.idleCountdown,
      offlineQueued: store.offlineQueued,
      todayMinutes,
      segments,
      effectiveSeconds,
      coverage,
      pauseReason: store.state === 'blocked' ? ('other-tab-active' as const) : pauseReason,
      acknowledgeStillStudying,
      pause,
      resume,
      finish,
    }),
    [
      store.state,
      store.activeSeconds,
      store.idleCountdown,
      store.offlineQueued,
      todayMinutes,
      segments,
      effectiveSeconds,
      coverage,
      pauseReason,
      acknowledgeStillStudying,
      pause,
      resume,
      finish,
    ],
  );
}
