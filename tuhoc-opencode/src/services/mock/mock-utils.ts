import { sleep } from '@/lib/utils';
import type { Paginated } from '@/types';

/**
 * Tiện ích dùng chung cho tầng mock: độ trễ giả lập, phân trang, lọc, sắp xếp.
 * Giúp các hàm mock có cùng hành vi với backend thật (độ trễ, lỗi, phân trang).
 */

/** Độ trễ giả lập mặc định (ms) - đủ để thấy skeleton loading */
export const MOCK_LATENCY = {
  instant: 60,
  fast: 180,
  normal: 380,
  slow: 750,
  stream: 900,
};

export async function mockDelay(ms: number = MOCK_LATENCY.normal): Promise<void> {
  const jitter = Math.random() * 80;
  await sleep(ms + jitter);
}

export function paginate<T>(items: T[], page = 1, pageSize = 12): Paginated<T> {
  const safePageSize = Math.max(1, pageSize);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages,
  };
}

/** Lọc theo từ khoá không phân biệt dấu */
export function matchKeyword(haystack: string, keyword?: string): boolean {
  if (!keyword?.trim()) return true;
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .toLowerCase();
  return normalize(haystack).includes(normalize(keyword.trim()));
}

export function sortItems<T>(items: T[], compare: (a: T, b: T) => number, direction: 'asc' | 'desc' = 'asc'): T[] {
  const sorted = [...items].sort(compare);
  return direction === 'asc' ? sorted : sorted.reverse();
}

export function clampPage(page: number | undefined, total: number, pageSize: number): number {
  if (!page) return 1;
  return Math.min(Math.max(1, page), Math.max(1, Math.ceil(total / pageSize)));
}

/** Tạo chuỗi ngày yyyy-MM-dd từ Date */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Lấy ngày cách hôm nay `days` ngày (âm = quá khứ).
 *
 * Hỗ trợ hai cách gọi:
 * - `dayOffset(-2)` → ngày, giữ nguyên giờ hiện tại
 * - `dayOffset(-2, 21, 30)` → ngày kèm giờ:phút cụ thể (dùng cho dữ liệu mẫu)
 * - `dayOffset(-2, someDate)` → tính từ một mốc thời gian cho trước
 */
export function dayOffset(days: number, base?: Date): Date;
export function dayOffset(days: number, hours?: number, minutes?: number): Date;
export function dayOffset(days: number, baseOrHours?: Date | number, minutes = 0): Date {
  const date = baseOrHours instanceof Date ? new Date(baseOrHours) : new Date();
  date.setDate(date.getDate() + days);
  if (typeof baseOrHours === 'number') {
    date.setHours(baseOrHours, minutes, 0, 0);
  }
  return date;
}

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/**
 * Sinh chuỗi dữ liệu giả lập ổn định theo seed (tránh re-render khác nhau
 * giữa các lần gọi của cùng một API).
 */
export function seeded(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T,
    bool: (probability = 0.5) => next() < probability,
  };
}
