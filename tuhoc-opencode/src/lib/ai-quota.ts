import { AI_QUOTA } from './constants';
import { nextVnMidnight, toVietnamClock, vnDateKey } from './vn-date';
import type { AiQuota, QuotaLevel, QuotaState, UserRole } from '@/types';

/**
 * Lõi toán học cho quota AI (mốc 3).
 *
 * QUAN TRỌNG: quota được tính theo **ngày giờ Việt Nam (UTC+7)** và làm mới vào
 * 00:00 giờ Việt Nam. Mọi phép tính dùng chung file này để UI, mock service và
 * unit test luôn khớp nhau (backend thật sẽ làm tương tự ở phía máy chủ).
 *
 * Các tiện ích ngày giờ Việt Nam nằm ở `lib/vn-date.ts` (dùng chung với mốc 4).
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export { toVietnamClock };

/** Ngày quota (yyyy-MM-dd) theo giờ Việt Nam */
export function quotaDateString(date: Date = new Date()): string {
  return vnDateKey(date);
}

/** Thời điểm làm mới quota kế tiếp (00:00 giờ Việt Nam của ngày hôm sau) */
export function nextResetAt(date: Date = new Date()): Date {
  return nextVnMidnight(date);
}

/** Số giây còn lại tới lần làm mới quota */
export function secondsUntilReset(state: Pick<QuotaState, 'resetsAt'>, date: Date = new Date()): number {
  const target = new Date(state.resetsAt).getTime();
  return Math.max(0, Math.round((target - date.getTime()) / 1000));
}

export interface CreateQuotaStateInput {
  userId: string;
  role: UserRole;
  dailyLimit: number;
  usedToday?: number;
  bonusFromBadges?: number;
  savedToday?: number;
  now?: Date;
}

/** Tạo trạng thái quota đã chuẩn hoá */
export function createQuotaState(input: CreateQuotaStateInput): QuotaState {
  const now = input.now ?? new Date();
  const dailyLimit = Math.max(0, input.dailyLimit);
  const usedToday = Math.max(0, input.usedToday ?? 0);
  const remaining = Math.max(0, dailyLimit - usedToday);
  return {
    userId: input.userId,
    role: input.role,
    dailyLimit,
    usedToday,
    remaining,
    bonusFromBadges: input.bonusFromBadges ?? 0,
    savedToday: input.savedToday ?? 0,
    quotaDate: quotaDateString(now),
    resetsAt: nextResetAt(now).toISOString(),
    exhausted: remaining <= 0,
  };
}

/**
 * Chuyển `AiQuota` (hợp đồng API) sang `QuotaState`.
 * Nếu ngày quota đã đổi (qua nửa đêm giờ Việt Nam) thì coi như đã làm mới.
 */
export function fromAiQuota(quota: AiQuota, now: Date = new Date()): QuotaState {
  const today = quotaDateString(now);
  // `resetsAt` là 00:00 giờ Việt Nam ngày kế tiếp ⇒ lùi 1 ngày sẽ ra ngày quota.
  const storedDate = quotaDateString(new Date(new Date(quota.resetsAt).getTime() - MS_PER_DAY));
  const sameDay = storedDate === today;
  const usedToday = sameDay ? quota.usedToday : 0;
  const savedToday = sameDay ? quota.savedToday : 0;
  return createQuotaState({
    userId: quota.userId,
    role: quota.role,
    dailyLimit: quota.dailyLimit,
    usedToday,
    bonusFromBadges: quota.bonusFromBadges,
    savedToday,
    now,
  });
}

/** Đã hết lượt trong ngày hay chưa */
export function isQuotaExhausted(state: Pick<QuotaState, 'remaining'>): boolean {
  return state.remaining <= 0;
}

/**
 * Trừ lượt. Hàm thuần: trả về trạng thái mới, không sửa trạng thái cũ.
 * Số lượt dùng không bao giờ vượt quá hạn mức (chống âm).
 */
export function applyUsage(state: QuotaState, count: number, now: Date = new Date()): QuotaState {
  if (count <= 0) return state;
  const usedToday = Math.min(state.dailyLimit, state.usedToday + count);
  return {
    ...state,
    usedToday,
    remaining: Math.max(0, state.dailyLimit - usedToday),
    exhausted: state.dailyLimit - usedToday <= 0,
    quotaDate: quotaDateString(now),
    resetsAt: nextResetAt(now).toISOString(),
  };
}

/** Cộng thêm lượt tiết kiệm được nhờ kênh miễn phí */
export function addSavedToday(state: QuotaState, count: number): QuotaState {
  if (count <= 0) return state;
  return { ...state, savedToday: state.savedToday + count };
}

/** Làm mới quota nếu đã sang ngày mới (giờ Việt Nam) */
export function refreshQuotaDay(state: QuotaState, now: Date = new Date()): QuotaState {
  if (state.quotaDate === quotaDateString(now)) {
    return { ...state, resetsAt: nextResetAt(now).toISOString() };
  }
  return createQuotaState({
    userId: state.userId,
    role: state.role,
    dailyLimit: state.dailyLimit,
    usedToday: 0,
    bonusFromBadges: state.bonusFromBadges,
    savedToday: 0,
    now,
  });
}

/** Mức độ còn lại để đổi màu chip cảnh báo */
export function quotaLevel(state: Pick<QuotaState, 'remaining' | 'dailyLimit'>): QuotaLevel {
  if (state.remaining <= 0) return 'exhausted';
  if (state.remaining <= AI_QUOTA.criticalRemaining) return 'critical';
  const ratio = state.dailyLimit > 0 ? state.remaining / state.dailyLimit : 0;
  if (ratio <= AI_QUOTA.lowPercent) return 'low';
  return 'ok';
}

/** Tỉ lệ đã dùng (0-1) để vẽ thanh tiến trình */
export function quotaUsedRatio(state: Pick<QuotaState, 'usedToday' | 'dailyLimit'>): number {
  if (state.dailyLimit <= 0) return 0;
  return Math.min(1, state.usedToday / state.dailyLimit);
}
