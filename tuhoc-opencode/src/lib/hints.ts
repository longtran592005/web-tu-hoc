import type { HintLevel } from '@/types';

/**
 * Luật mở **gợi ý theo tầng** (mốc 5, mục 3) — hàm thuần, có unit test.
 *
 * Quy tắc:
 * 1. Ba tầng phải mở **theo thứ tự**: Gợi ý 1 → Gợi ý 2 → Lời giải (tầng 3).
 * 2. Mỗi lần mở một tầng mới đều phải qua hộp thoại xác nhận (`confirmed`).
 * 3. Tầng 3 (xem lời giải) chỉ mở được khi **đã mở Gợi ý 2** và số lần nộp đạt
 *    ngưỡng cấu hình (`minSubmissionsForSolution`).
 * 4. Bài đạt sau khi xem lời giải vẫn được ghi nhận nhưng bị đánh dấu
 *    `solutionViewed` để mốc 6 không cộng điểm thưởng.
 */

export const HINT_LEVELS: HintLevel[] = [1, 2, 3];
/** Tầng 3 chính là "xem lời giải" */
export const SOLUTION_HINT_LEVEL: HintLevel = 3;

export type HintGateReason = 'ok' | 'already-opened' | 'out-of-order' | 'needs-hint-2' | 'needs-attempts';

export interface HintGateState {
  hintsUsed: HintLevel[];
  attemptCount: number;
  minSubmissionsForSolution: number;
}

/** Tầng gợi ý kế tiếp được phép mở, `null` nếu đã mở hết */
export function nextHintLevel(hintsUsed: HintLevel[]): HintLevel | null {
  return HINT_LEVELS.find((level) => !hintsUsed.includes(level)) ?? null;
}

/** Đã mở lời giải chưa */
export function hasViewedSolution(hintsUsed: HintLevel[]): boolean {
  return hintsUsed.includes(SOLUTION_HINT_LEVEL);
}

export function canOpenHintLevel(hintsUsed: HintLevel[], level: HintLevel): boolean {
  return nextHintLevel(hintsUsed) === level;
}

/** Lý do một tầng gợi ý chưa mở được (để hiển thị đúng thông báo) */
export function hintGateReason(state: HintGateState, level: HintLevel): HintGateReason {
  const { hintsUsed, attemptCount, minSubmissionsForSolution } = state;
  if (hintsUsed.includes(level)) return 'already-opened';
  /* Với tầng "xem lời giải", thông báo cụ thể (thiếu Gợi ý 2 / thiếu số lần nộp)
     hữu ích hơn thông báo chung "sai thứ tự" nên được ưu tiên kiểm tra trước. */
  if (level === SOLUTION_HINT_LEVEL) {
    if (!hintsUsed.includes(2)) return 'needs-hint-2';
    if (attemptCount < minSubmissionsForSolution) return 'needs-attempts';
  }
  if (!canOpenHintLevel(hintsUsed, level)) return 'out-of-order';
  return 'ok';
}

export function canOpenHint(state: HintGateState, level: HintLevel): boolean {
  return hintGateReason(state, level) === 'ok';
}

/**
 * Cho phép xem lời giải hay chưa — dùng để quyết định có hiện nút "Xem lời giải"
 * và trả về nội dung lời giải từ server hay không.
 */
export function canViewSolution(state: HintGateState): boolean {
  return hasViewedSolution(state.hintsUsed) || canOpenHint(state, SOLUTION_HINT_LEVEL);
}

/** Số tầng gợi ý đã mở (kể cả lời giải) */
export function openedHintCount(hintsUsed: HintLevel[]): number {
  return HINT_LEVELS.filter((level) => hintsUsed.includes(level)).length;
}

/** Thêm một tầng gợi ý vào danh sách (giữ thứ tự, không trùng) */
export function withHintOpened(hintsUsed: HintLevel[], level: HintLevel): HintLevel[] {
  if (hintsUsed.includes(level)) return [...hintsUsed];
  return HINT_LEVELS.filter((candidate) => hintsUsed.includes(candidate) || candidate === level);
}
