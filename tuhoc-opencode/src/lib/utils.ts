import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Gộp class Tailwind, xử lý xung đột. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Tạo chuỗi initials từ họ tên (tối đa 2 ký tự). */
export function getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

/** Chuyển chuỗi tiếng Việt thành slug không dấu. */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** Bỏ dấu tiếng Việt, phục vụ tìm kiếm không phân biệt dấu. */
export function removeDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Tìm kiếm mờ (fuzzy) đơn giản: người dùng gõ không dấu vẫn khớp. */
export function fuzzyMatch(haystack: string, needle: string): boolean {
  if (!needle.trim()) return true;
  const h = removeDiacritics(haystack).toLowerCase();
  const n = removeDiacritics(needle).toLowerCase().trim();
  if (h.includes(n)) return true;
  // khớp theo thứ tự ký tự (kiểu "ctdlgt" ~ "cấu trúc dữ liệu và giải thuật")
  let index = 0;
  for (const char of n) {
    if (char === ' ') continue;
    index = h.indexOf(char, index);
    if (index === -1) return false;
    index += 1;
  }
  return true;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function range(count: number, start = 0): number[] {
  return Array.from({ length: count }, (_, i) => i + start);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Sắp xếp danh sách theo khoá, trả về mảng mới. */
export function sortBy<T>(items: T[], key: keyof T, direction: 'asc' | 'desc' = 'asc'): T[] {
  return [...items].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av === bv) return 0;
    const result = av > bv ? 1 : -1;
    return direction === 'asc' ? result : -result;
  });
}

/** Nhóm mảng theo hàm lấy khoá. */
export function groupBy<T, K extends string | number>(items: T[], getKey: (item: T) => K): Record<K, T[]> {
  return items.reduce(
    (acc, item) => {
      const key = getKey(item);
      (acc[key] ||= []).push(item);
      return acc;
    },
    {} as Record<K, T[]>,
  );
}

export function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

export function sum(items: number[]): number {
  return items.reduce((total, value) => total + value, 0);
}

export function average(items: number[]): number {
  if (items.length === 0) return 0;
  return sum(items) / items.length;
}

export function percent(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((value / total) * 100);
}

/** Rút gọn văn bản dài. */
export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Trộn ổn định (deterministic) - dùng cho mock data để tránh re-render khác nhau. */
export function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Bỏ ký tự điều khiển & mã hoá HTML cơ bản (lớp phòng vệ đầu tiên trước khi sanitize). */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** Tạo mã màu ổn định theo chuỗi (avatar, tag, môn học). */
export function colorFromString(input: string): string {
  const palette = [
    '#2563eb',
    '#7c3aed',
    '#0d9488',
    '#db2777',
    '#ea580c',
    '#0891b2',
    '#4f46e5',
    '#16a34a',
    '#d97706',
    '#dc2626',
  ];
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return palette[Math.abs(hash) % palette.length]!;
}
