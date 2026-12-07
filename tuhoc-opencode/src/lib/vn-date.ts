import type { DateString } from '@/types';

/**
 * Tiện ích ngày/giờ theo **múi giờ Việt Nam (UTC+7)**.
 *
 * Mọi mốc "hôm nay", "ngày đến hạn ôn tập", "hạn chót của tuần lộ trình" đều
 * tính theo ranh giới ngày giờ Việt Nam — không phụ thuộc múi giờ máy người dùng.
 * Nhờ vậy sinh viên học lúc 23:30 (giờ VN) vẫn được tính cho đúng ngày hôm đó,
 * còn 00:30 sáng hôm sau đã sang ngày mới.
 *
 * Đây là nguồn sự thật dùng chung cho quota AI (`lib/ai-quota.ts`), lịch ôn
 * flashcard (`lib/sm2.ts`), lộ trình và sự kiện học tập (mốc 4).
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Dịch một thời điểm sang "đồng hồ Việt Nam" nhưng vẫn đọc bằng API UTC */
export function toVietnamClock(date: Date): Date {
  return new Date(date.getTime() + VN_OFFSET_MS);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Khoá ngày (yyyy-MM-dd) theo giờ Việt Nam */
export function vnDateKey(date: Date = new Date()): DateString {
  const vn = toVietnamClock(date);
  return `${vn.getUTCFullYear()}-${pad(vn.getUTCMonth() + 1)}-${pad(vn.getUTCDate())}`;
}

/** Chuỗi ngày yyyy-MM-dd → mốc UTC của 00:00 giờ Việt Nam ngày đó */
export function vnDayStart(dateKey: DateString): Date {
  const [year, month, day] = dateKey.split('-').map((part) => Number(part));
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0) - VN_OFFSET_MS);
}

/** Thời điểm 00:00 giờ Việt Nam của ngày kế tiếp (dùng cho quota/nhắc nhở) */
export function nextVnMidnight(date: Date = new Date()): Date {
  const vn = toVietnamClock(date);
  return new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate() + 1, 0, 0, 0, 0) - VN_OFFSET_MS);
}

/** Số ngày lệch giữa hai khoá ngày (âm nếu `to` ở trước `from`) */
export function diffVnDays(from: DateString, to: DateString): number {
  return Math.round((vnDayStart(to).getTime() - vnDayStart(from).getTime()) / MS_PER_DAY);
}

/** Cộng/trừ `days` ngày trên một khoá ngày, trả về khoá ngày mới */
export function addVnDays(dateKey: DateString, days: number): DateString {
  const next = new Date(vnDayStart(dateKey).getTime() + days * MS_PER_DAY);
  return vnDateKey(next);
}

/** Ngày kế tiếp kể từ một thời điểm, theo giờ Việt Nam */
export function vnDateKeyPlus(date: Date, days: number): DateString {
  return addVnDays(vnDateKey(date), days);
}

/** Ngày (khoá) của một thời điểm cách hiện tại `days` ngày */
export function vnToday(date: Date = new Date()): DateString {
  return vnDateKey(date);
}

/** Số ngày tính từ hôm nay tới một khoá ngày (1 = ngày mai) */
export function daysFromToday(dateKey: DateString, now: Date = new Date()): number {
  return diffVnDays(vnDateKey(now), dateKey);
}

/** Đã quá hạn chưa (theo ranh giới ngày Việt Nam) */
export function isOverdueVn(dateKey: DateString | null, now: Date = new Date()): boolean {
  if (!dateKey) return false;
  return diffVnDays(dateKey, vnDateKey(now)) > 0;
}

/**
 * Mốc thời gian ISO của 00:00 giờ Việt Nam của một khoá ngày.
 * Dùng khi backend cần một `ISODateString` thay vì chuỗi ngày.
 */
export function vnDayStartIso(dateKey: DateString): string {
  return vnDayStart(dateKey).toISOString();
}
