import type { StudyPauseReason, StudySessionState } from '@/types';

/**
 * Máy trạng thái thuần cho vòng lặp 1 giây của `useStudyTracker`.
 *
 * Tách toàn bộ quyết định "giây này có được tính là thời gian học hiệu quả không?"
 * ra khỏi React để có thể kiểm thử bằng fake timers (mục 7 yêu cầu test logic
 * tính thời gian hiệu quả). Hàm ở đây **không** chạm tới DOM, store hay service.
 */

/** Số giây đếm ngược khi hỏi "Bạn còn đang học không?" */
export const IDLE_PROMPT_SECONDS = 60;

/** Cửa sổ tương tác coi là "còn đang đọc" với tài liệu PDF (mục 7, ý 2) */
export const READING_INTERACTION_WINDOW_MS = 60_000;

export interface StudyClockInput {
  /** Thời điểm của nhịp hiện tại (ms epoch) */
  now: number;
  state: StudySessionState;
  /** Tab đang hiển thị (document.visibilityState === 'visible') */
  visible: boolean;
  /** Cửa sổ/tab đang được chọn (document.hasFocus()) */
  focused: boolean;
  /** Cài đặt: chỉ tính khi tab được chọn */
  trackOnlyWhenFocused: boolean;
  /** Media đang thực sự phát (với PDF luôn true) */
  playing: boolean;
  /**
   * Với tài liệu đọc (PDF/slide): chỉ tính khi có tương tác trong
   * `READING_INTERACTION_WINDOW_MS` gần nhất.
   */
  requireInteraction: boolean;
  /** Thời điểm ghi nhận tương tác gần nhất (ms epoch) */
  lastActivityAt: number;
  /** Ngưỡng không tương tác (ms) */
  idleTimeoutMs: number;
  /** Đếm ngược hiện tại khi đang hỏi */
  idleCountdown: number | null;
}

export interface StudyClockDecision {
  /** Cộng 1 giây vào thời gian học hiệu quả? */
  count: boolean;
  /** Lý do tạm dừng để hiển thị "Tạm dừng (lý do)" */
  reason?: StudyPauseReason;
  /** Trạng thái mới nếu máy quyết định chuyển */
  nextState?: StudySessionState;
  /** Đếm ngược mới (undefined = giữ nguyên) */
  nextCountdown?: number | null;
  /** Có cập nhật lại mốc tương tác gần nhất không */
  resetActivity: boolean;
}

/**
 * Quyết định cho một nhịp 1 giây.
 *
 * Thứ tự ưu tiên: phiên không chạy → tab ẩn → mất focus (nếu bật) → đang hỏi
 * người học → hết thời gian không tương tác → media dừng → cửa sổ tương tác của
 * tài liệu đọc → đếm.
 */
export function decideTick(input: StudyClockInput): StudyClockDecision {
  const { state } = input;

  if (state === 'idle') return { count: false, resetActivity: false };
  if (state === 'blocked') return { count: false, resetActivity: false, reason: 'other-tab-active' };

  if (!input.visible) return { count: false, resetActivity: false, reason: 'hidden-tab' };

  if (input.trackOnlyWhenFocused && !input.focused) {
    return { count: false, resetActivity: false, reason: 'window-blur' };
  }

  if (state === 'idle-warning') {
    const remaining = (input.idleCountdown ?? IDLE_PROMPT_SECONDS) - 1;
    if (remaining <= 0) {
      return { count: false, resetActivity: false, nextState: 'paused', nextCountdown: null, reason: 'idle' };
    }
    return { count: false, resetActivity: false, nextCountdown: remaining, reason: 'idle' };
  }

  if (state === 'paused') return { count: false, resetActivity: false, reason: 'user' };

  // state === 'active'
  if (input.now - input.lastActivityAt > input.idleTimeoutMs) {
    return {
      count: false,
      resetActivity: false,
      nextState: 'idle-warning',
      nextCountdown: IDLE_PROMPT_SECONDS,
      reason: 'no-interaction',
    };
  }

  if (!input.playing) return { count: false, resetActivity: false, reason: 'video-paused' };

  if (input.requireInteraction) {
    if (input.now - input.lastActivityAt > READING_INTERACTION_WINDOW_MS) {
      return { count: false, resetActivity: false, reason: 'no-interaction' };
    }
    // Tài liệu đọc: chỉ **tương tác thật** (cuộn, lật trang, bôi đen) mới gia hạn
    // cửa sổ 60 giây. Đồng hồ không được tự gia hạn, nếu không thì việc mở tab
    // là đủ để tính giờ và cửa sổ tương tác trở nên vô nghĩa.
    return { count: true, resetActivity: false };
  }

  return { count: true, resetActivity: true };
}
