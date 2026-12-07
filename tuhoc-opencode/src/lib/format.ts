import { format, formatDistanceToNowStrict, isToday, isYesterday, parseISO } from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import type { SupportedLocale } from './constants';

const LOCALES = { vi, en: enUS } as const;

function getLocale(locale: SupportedLocale = 'vi') {
  return LOCALES[locale] ?? vi;
}

export function toDate(value?: string | number | Date | null): Date {
  if (!value) return new Date();
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  try {
    const parsed = parseISO(String(value));
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  } catch {
    return new Date();
  }
}

/** 14/03/2026 */
export function formatDate(value?: string | number | Date | null, locale: SupportedLocale = 'vi'): string {
  if (!value) return '—';
  try {
    return format(toDate(value), 'dd/MM/yyyy', { locale: getLocale(locale) });
  } catch {
    return '—';
  }
}

/** 14 tháng 3, 2026 */
export function formatDateLong(value?: string | number | Date | null, locale: SupportedLocale = 'vi'): string {
  if (!value) return '—';
  try {
    return format(toDate(value), locale === 'vi' ? "d 'tháng' M, yyyy" : 'MMMM d, yyyy', {
      locale: getLocale(locale),
    });
  } catch {
    return '—';
  }
}

/** 14/03/2026 08:30 */
export function formatDateTime(value?: string | number | Date | null, locale: SupportedLocale = 'vi'): string {
  if (!value) return '—';
  try {
    return format(toDate(value), 'dd/MM/yyyy HH:mm', { locale: getLocale(locale) });
  } catch {
    return '—';
  }
}

export function formatTime(value: string | number | Date): string {
  return format(toDate(value), 'HH:mm');
}

/** Thứ Hai, 14/03 */
export function formatWeekdayDate(value: string | number | Date, locale: SupportedLocale = 'vi'): string {
  return format(toDate(value), locale === 'vi' ? 'EEEE, dd/MM' : 'EEE, MMM d', { locale: getLocale(locale) });
}

/** Nhãn thứ ngắn cho biểu đồ: T2, T3… (vi) hoặc Mon, Tue… (en) */
export function formatWeekdayShort(value: string | number | Date, locale: SupportedLocale = 'vi'): string {
  return format(toDate(value), locale === 'vi' ? 'EEEEEE' : 'EEE', { locale: getLocale(locale) });
}

/** "3 giờ trước", "trong 2 ngày" */
export function formatRelative(value: string | number | Date, locale: SupportedLocale = 'vi'): string {
  const date = toDate(value);
  if (isToday(date)) {
    const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (Math.abs(diffMinutes) < 1) return locale === 'vi' ? 'vừa xong' : 'just now';
    if (Math.abs(diffMinutes) < 60) {
      return locale === 'vi'
        ? diffMinutes > 0
          ? `${diffMinutes} phút trước`
          : `${Math.abs(diffMinutes)} phút nữa`
        : formatDistanceToNowStrict(date, { addSuffix: true, locale: getLocale(locale) });
    }
  }
  if (isYesterday(date)) {
    return locale === 'vi' ? 'hôm qua' : 'yesterday';
  }
  return formatDistanceToNowStrict(date, { addSuffix: true, locale: getLocale(locale) });
}

/**
 * Định dạng thời lượng từ số giây.
 * 3725 -> "1 giờ 2 phút"
 */
export function formatDuration(seconds: number, locale: SupportedLocale = 'vi'): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const h = locale === 'vi' ? 'giờ' : 'h';
  const m = locale === 'vi' ? 'phút' : 'm';
  const s = locale === 'vi' ? 'giây' : 's';

  if (hours > 0) {
    return minutes > 0 ? `${hours} ${h} ${minutes} ${m}` : `${hours} ${h}`;
  }
  if (minutes > 0) {
    return secs > 0 && minutes < 5 ? `${minutes} ${m} ${secs} ${s}` : `${minutes} ${m}`;
  }
  return `${secs} ${s}`;
}

/** Rút gọn cho nhãn nhỏ: 3725 -> "1g 2p" */
export function formatDurationShort(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${hours}g ${minutes}p` : `${hours}g`;
  if (minutes > 0) return `${minutes}p`;
  return `${total % 60}s`;
}

/** 3725 -> "01:02:05", 125 -> "02:05" */
export function formatTimecode(seconds: number, forceHours = false): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0 || forceHours) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/** Phút -> "1 giờ 30 phút" */
export function formatMinutes(minutes: number, locale: SupportedLocale = 'vi'): string {
  return formatDuration(minutes * 60, locale);
}

/** Kích thước file: 1.2 MB */
export function formatBytes(bytes: number | null | undefined, decimals = 1): string {
  const num = typeof bytes === 'number' && Number.isFinite(bytes) ? bytes : 0;
  if (num <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(num) / Math.log(1024)), units.length - 1);
  const value = num / Math.pow(1024, index);
  return `${value.toFixed(index === 0 ? 0 : decimals)} ${units[index]}`;
}

/** Số kiểu Việt Nam: 1.234.567 */
export function formatNumber(value: number | null | undefined, locale: SupportedLocale = 'vi'): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(num);
}

/** 1234567 -> "1,2 tr" cho nhãn gọn */
export function formatCompactNumber(value: number | null | undefined, locale: SupportedLocale = 'vi'): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(num);
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${num.toFixed(digits)}%`;
}

export function formatUsd(value: number | null | undefined, digits = 2): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const fractionDigits = Math.abs(num) < 1 ? 4 : digits;
  return `$${num.toFixed(fractionDigits)}`;
}

export function formatVnd(value: number | null | undefined): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${formatNumber(Math.round(num))}₫`;
}

export function formatXp(value: number | null | undefined): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${formatNumber(num)} XP`;
}

export function formatScore(value: number | null | undefined, max = 10): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${num.toFixed(num % 1 === 0 ? 0 : 1)}/${max}`;
}

/**
 * Khoá lời chào theo giờ trong ngày (dùng i18n).
 */
export function getGreetingKey(date: Date = new Date()): 'morning' | 'afternoon' | 'evening' | 'night' {
  const hour = date.getHours();
  if (hour < 11) return 'morning';
  if (hour < 14) return 'afternoon';
  if (hour < 18) return 'afternoon';
  if (hour < 23) return 'evening';
  return 'night';
}

/** Nhãn thứ trong tuần (2 -> Chủ nhật) theo kiểu Việt Nam */
export const WEEKDAY_LABELS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
export const WEEKDAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function getWeekdayLabels(locale: SupportedLocale = 'vi'): readonly string[] {
  return locale === 'vi' ? WEEKDAY_LABELS_VI : WEEKDAY_LABELS_EN;
}

/** "14/03 - 20/03" */
export function formatDateRange(from: string | Date, to: string | Date): string {
  return `${format(toDate(from), 'dd/MM')} - ${format(toDate(to), 'dd/MM')}`;
}

/** Khoảng thời gian phiên học: "08:30 - 09:15" */
export function formatSessionRange(startAt: string, endAt?: string): string {
  if (!endAt) return `${formatTime(startAt)} - ...`;
  return `${formatTime(startAt)} - ${formatTime(endAt)}`;
}

/** Nhãn còn lại tới deadline */
export function formatDeadlineLabel(dueDate: string, locale: SupportedLocale = 'vi'): string {
  const due = toDate(dueDate);
  const diffMs = due.getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / 86_400_000);
  if (diffDays < 0) return locale === 'vi' ? `Quá hạn ${Math.abs(diffDays)} ngày` : `${Math.abs(diffDays)}d overdue`;
  if (diffDays === 0) return locale === 'vi' ? 'Hôm nay' : 'Today';
  if (diffDays === 1) return locale === 'vi' ? 'Ngày mai' : 'Tomorrow';
  if (diffDays <= 7) return locale === 'vi' ? `Còn ${diffDays} ngày` : `${diffDays}d left`;
  return locale === 'vi' ? `Còn ${Math.ceil(diffDays / 7)} tuần` : `${Math.ceil(diffDays / 7)}w left`;
}

/** Chuyển giây thành mốc thời gian hiển thị cho transcript: "12:30" */
export function formatTranscriptTime(seconds: number): string {
  return formatTimecode(seconds);
}

/** Định dạng ngày cho input type="date" */
export function toDateInputValue(value: string | Date): string {
  return format(toDate(value), 'yyyy-MM-dd');
}
