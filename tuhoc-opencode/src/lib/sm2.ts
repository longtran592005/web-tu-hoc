import { SM2 } from './constants';
import { addVnDays, diffVnDays, vnDateKey, vnDateKeyPlus } from './vn-date';
import type { DateString, ReviewPreview, ReviewRating, Sm2State } from '@/types';

/**
 * Thuật toán lặp lại ngắt quãng **SM-2** (mốc 4, mục 1).
 *
 * Quy ước chất lượng trả lời:
 * - `Quên` → 1 (không nhớ)
 * - `Khó`  → 3
 * - `Được` → 4
 * - `Dễ`   → 5
 *
 * Luật:
 * 1. `q < 3` ⇒ `repetitions = 0`, `interval = 1 ngày`, `lapses += 1`.
 * 2. `q ≥ 3` ⇒ lần 1 = 1 ngày, lần 2 = 6 ngày, từ lần 3 = `round(interval × EF)`.
 * 3. `EF' = EF + (0.1 − (5−q)(0.08 + (5−q)·0.02))`, sàn `1.3`, khởi tạo `2.5`.
 *
 * Mọi hàm trong file này là **hàm thuần**: nhận `now` từ bên ngoài, không đọc
 * đồng hồ hệ thống, không sửa đổi tham số đầu vào — nhờ vậy unit test tái lập
 * được và backend thật có thể dùng lại cùng công thức.
 *
 * Ngày đến hạn luôn tính theo **ranh giới ngày giờ Việt Nam (UTC+7)**.
 */

/** Điểm chất lượng SM-2 tương ứng từng nút đánh giá */
export const RATING_QUALITY: Record<ReviewRating, number> = {
  0: 1,
  1: 3,
  2: 4,
  3: 5,
};

/** Trạng thái SM-2 khởi tạo cho một thẻ mới */
export function initialSm2State(now: Date = new Date()): Sm2State {
  return {
    easeFactor: SM2.initialEaseFactor,
    repetitions: 0,
    intervalDays: 0,
    lastReviewedAt: null,
    dueDate: vnDateKey(now),
    lapses: 0,
    totalReviews: 0,
    correctReviews: 0,
  };
}

/** Hệ số dễ mới sau một lần đánh giá (đã áp sàn `1.3`) */
export function nextEaseFactor(easeFactor: number, rating: ReviewRating): number {
  const quality = RATING_QUALITY[rating];
  const diff = 5 - quality;
  const delta = 0.1 - diff * (0.08 + diff * 0.02);
  return Math.max(SM2.minEaseFactor, Number((easeFactor + delta).toFixed(4)));
}

/** Khoảng cách (ngày) tới lần ôn kế tiếp nếu chấm bằng một nút */
export function nextIntervalDays(state: Sm2State, rating: ReviewRating): number {
  if (rating === 0) return SM2.lapseIntervalDays;

  const base =
    state.repetitions === 0
      ? SM2.firstIntervalDays
      : state.repetitions === 1
        ? SM2.secondIntervalDays
        : Math.round(state.intervalDays * state.easeFactor);

  const withBonus = rating === 3 ? Math.round(base * SM2.easyBonus) : base;
  return Math.max(1, withBonus);
}

/** Xếp lịch ôn kế tiếp sau khi người học chấm một thẻ (hàm thuần) */
export function applyReview(state: Sm2State, rating: ReviewRating, now: Date = new Date()): Sm2State {
  const intervalDays = nextIntervalDays(state, rating);
  const easeFactor = nextEaseFactor(state.easeFactor, rating);
  const passed = rating !== 0;

  return {
    easeFactor,
    // Quên ⇒ mất chuỗi đúng liên tiếp
    repetitions: passed ? state.repetitions + 1 : 0,
    intervalDays,
    lastReviewedAt: now.toISOString(),
    dueDate: vnDateKeyPlus(now, intervalDays),
    lapses: state.lapses + (passed ? 0 : 1),
    totalReviews: state.totalReviews + 1,
    correctReviews: state.correctReviews + (passed ? 1 : 0),
  };
}

/** Nhãn khoảng thời gian dạng tiếng Việt (dùng khi không có i18n, ví dụ trong test) */
export function describeInterval(intervalDays: number): string {
  if (intervalDays <= 0) return '< 1 ngày';
  if (intervalDays === 1) return '1 ngày';
  if (intervalDays < 30) return `${intervalDays} ngày`;
  const months = Math.round(intervalDays / 30);
  return `${months} tháng`;
}

/** Lịch ôn dự kiến cho cả 4 nút — hiển thị ngay dưới các nút trong phiên ôn */
export function previewReviews(state: Sm2State, now: Date = new Date()): ReviewPreview[] {
  return ([0, 1, 2, 3] as ReviewRating[]).map((rating) => {
    const intervalDays = nextIntervalDays(state, rating);
    return {
      rating,
      intervalDays,
      dueDate: vnDateKeyPlus(now, intervalDays),
      label: rating === 0 ? '< 1 ngày' : describeInterval(intervalDays),
    };
  });
}

/** Thẻ đã đến hạn ôn tại thời điểm `now` chưa (theo ranh giới ngày Việt Nam) */
export function isDue(state: Sm2State, now: Date = new Date()): boolean {
  if (!state.dueDate) return true;
  return diffVnDays(state.dueDate, vnDateKey(now)) >= 0;
}

/** Thẻ chưa từng được ôn */
export function isNewCard(state: Sm2State): boolean {
  return state.totalReviews === 0;
}

/** Thẻ đang trong giai đoạn học (đã ôn nhưng chưa đạt ngưỡng vững) */
export function isLearningCard(state: Sm2State, now: Date = new Date()): boolean {
  return state.totalReviews > 0 && state.intervalDays < 21 && !isDue(state, now);
}

/** Thẻ đã vững: khoảng cách ôn từ 21 ngày trở lên */
export function isMasteredCard(state: Sm2State): boolean {
  return state.intervalDays >= 21 && state.repetitions >= 3;
}

/** Tỉ lệ trả lời đúng của một thẻ (0-1), `null` nếu chưa ôn lần nào */
export function retentionRate(state: Sm2State): number | null {
  if (state.totalReviews === 0) return null;
  return state.correctReviews / state.totalReviews;
}

/** Ngày đến hạn kế tiếp của một tập thẻ (bỏ qua thẻ treo) */
export function nextDueDate(states: Sm2State[]): DateString | null {
  const pending = states.filter((state) => state.dueDate);
  if (pending.length === 0) return null;
  return pending.map((state) => state.dueDate as DateString).sort()[0] ?? null;
}

/** Cộng thêm `days` ngày vào một khoá ngày (tiện cho test và lịch ôn) */
export function addDaysToDateKey(dateKey: DateString, days: number): DateString {
  return addVnDays(dateKey, days);
}
