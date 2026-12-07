import { describe, expect, it } from 'vitest';
import {
  HINT_LEVELS,
  SOLUTION_HINT_LEVEL,
  canOpenHint,
  canOpenHintLevel,
  canViewSolution,
  hasViewedSolution,
  hintGateReason,
  nextHintLevel,
  openedHintCount,
  withHintOpened,
} from '@/lib/hints';

/**
 * Kiểm thử **gating gợi ý theo tầng** (mốc 5, mục 3).
 *
 * Quy tắc: mở theo thứ tự 1 → 2 → 3; tầng 3 (lời giải) cần đã mở gợi ý 2 và đủ
 * số lần nộp. Đây là phần bảo vệ để sinh viên không nhảy thẳng tới lời giải.
 */

const base = { hintsUsed: [], attemptCount: 0, minSubmissionsForSolution: 2 };

describe('hints · tầng kế tiếp', () => {
  it('bắt đầu từ tầng 1 và đi lần lượt', () => {
    expect(nextHintLevel([])).toBe(1);
    expect(nextHintLevel([1])).toBe(2);
    expect(nextHintLevel([1, 2])).toBe(3);
    expect(nextHintLevel([1, 2, 3])).toBeNull();
  });

  it('chỉ mở được đúng tầng kế tiếp', () => {
    expect(canOpenHintLevel([], 1)).toBe(true);
    expect(canOpenHintLevel([], 2)).toBe(false);
    expect(canOpenHintLevel([1], 2)).toBe(true);
    expect(canOpenHintLevel([1], 3)).toBe(false);
  });
});

describe('hints · lý do chưa mở được', () => {
  it('đã mở rồi thì báo already-opened', () => {
    expect(hintGateReason({ ...base, hintsUsed: [1] }, 1)).toBe('already-opened');
  });

  it('mở sai thứ tự thì báo out-of-order', () => {
    expect(hintGateReason(base, 2)).toBe('out-of-order');
    expect(hintGateReason({ ...base, hintsUsed: [1, 2] }, 1)).toBe('already-opened');
    /* Tầng 3 ưu tiên thông báo cụ thể (thiếu Gợi ý 2) hơn thông báo chung */
    expect(hintGateReason({ ...base, hintsUsed: [] }, 3)).toBe('needs-hint-2');
  });

  it('lời giải cần đã mở gợi ý 2', () => {
    expect(hintGateReason({ ...base, hintsUsed: [1] }, 3)).toBe('needs-hint-2');
  });

  it('lời giải cần đủ số lần nộp', () => {
    expect(hintGateReason({ ...base, hintsUsed: [1, 2], attemptCount: 1 }, 3)).toBe('needs-attempts');
    expect(hintGateReason({ ...base, hintsUsed: [1, 2], attemptCount: 2 }, 3)).toBe('ok');
  });

  it('gợi ý 1 và 2 không bị chặn bởi số lần nộp', () => {
    expect(hintGateReason(base, 1)).toBe('ok');
    expect(hintGateReason({ ...base, hintsUsed: [1] }, 2)).toBe('ok');
  });
});

describe('hints · lời giải', () => {
  it('canViewSolution đúng khi đã đủ điều kiện hoặc đã xem', () => {
    expect(canViewSolution({ ...base, hintsUsed: [1, 2], attemptCount: 2 })).toBe(true);
    expect(canViewSolution({ ...base, hintsUsed: [1, 2, 3] })).toBe(true);
    expect(canViewSolution({ ...base, hintsUsed: [1, 2], attemptCount: 1 })).toBe(false);
  });

  it('đánh dấu đã xem lời giải', () => {
    expect(hasViewedSolution([1, 2])).toBe(false);
    expect(hasViewedSolution([1, 2, SOLUTION_HINT_LEVEL])).toBe(true);
  });
});

describe('hints · tiện ích danh sách', () => {
  it('đếm số tầng đã mở', () => {
    expect(openedHintCount([])).toBe(0);
    expect(openedHintCount([1, 3])).toBe(2);
  });

  it('thêm tầng giữ thứ tự và không trùng', () => {
    expect(withHintOpened([], 1)).toEqual([1]);
    expect(withHintOpened([1, 2], 2)).toEqual([1, 2]);
    expect(withHintOpened([1], 2)).toEqual([1, 2]);
    expect(HINT_LEVELS).toEqual([1, 2, 3]);
  });

  it('canOpenHint là dạng boolean của hintGateReason', () => {
    expect(canOpenHint(base, 1)).toBe(true);
    expect(canOpenHint(base, 3)).toBe(false);
  });
});
