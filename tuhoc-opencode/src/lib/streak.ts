import { POMODORO } from './constants';
import { addVnDays, diffVnDays, vnDateKey } from './vn-date';
import type { DateString } from '@/types';

/**
 * **Chuỗi ngày học (streak) theo giờ Việt Nam** (mốc 6, mục 1).
 *
 * Quy tắc:
 * - Một ngày được coi là "đã học" khi có **ít nhất `minMinutes` phút học hiệu quả**
 *   (mặc định 10 phút) — không chỉ cần mở ứng dụng.
 * - Mốc "hôm nay" tính theo **ranh giới ngày giờ Việt Nam** (UTC+7), không theo máy người dùng.
 * - Hôm nay chưa học nhưng hôm qua đã học ⇒ streak **vẫn còn** nhưng `atRisk = true`
 *   và cảnh báo sẽ hiện sau `streakWarningHour` giờ (mặc định 20:00).
 * - Bỏ lỡ **một ngày** liên tiếp ⇒ streak về 0.
 * - "Đóng băng streak" (freeze) có giới hạn số lần/tháng; mỗi lần đóng băng cứu **một**
 *   ngày bị bỏ lỡ.
 */

export const STREAK_MIN_MINUTES = 10;

export interface StreakInput {
  /** Số phút học hiệu quả theo ngày (khoá = `vnDateKey`) */
  minutesByDay: Record<DateString, number>;
  /** Thời điểm hiện tại */
  now?: Date;
  /** Ngưỡng phút tối thiểu để coi là đã học trong ngày */
  minMinutes?: number;
  /** Số lần đóng băng streak còn lại trong tháng */
  freezeAvailable?: number;
}

export interface StreakDay {
  date: DateString;
  studied: boolean;
  minutes: number;
}

export interface StreakResult {
  current: number;
  longest: number;
  lastStudyDate: DateString | null;
  studiedToday: boolean;
  todayMinutes: number;
  atRisk: boolean;
  /** Số giờ còn lại trong ngày trước khi mất streak (0 nếu không nguy hiểm) */
  hoursUntilLose: number;
  freezeAvailable: number;
  /** 7 ngày của tuần hiện tại (thứ 2 → chủ nhật) */
  weekMap: StreakDay[];
}

function studied(minutes: number, minMinutes: number): boolean {
  return minutes >= minMinutes;
}

/** Số ngày liên tiếp đã học, đếm ngược từ `fromKey` (kể cả `fromKey` nếu đã học) */
function countBackwards(minutesByDay: Record<DateString, number>, fromKey: DateString, minMinutes: number): number {
  let count = 0;
  let cursor = fromKey;
  for (let index = 0; index < 366; index += 1) {
    const minutes = minutesByDay[cursor] ?? 0;
    if (!studied(minutes, minMinutes)) break;
    count += 1;
    cursor = addVnDays(cursor, -1);
  }
  return count;
}

/** Dãy dài nhất các ngày đã học liên tiếp trong toàn bộ dữ liệu */
export function longestStreak(minutesByDay: Record<DateString, number>, minMinutes = STREAK_MIN_MINUTES): number {
  const keys = Object.keys(minutesByDay)
    .filter((key) => studied(minutesByDay[key] ?? 0, minMinutes))
    .sort();
  let longest = 0;
  let run = 0;
  let previous: DateString | null = null;
  for (const key of keys) {
    run = previous !== null && diffVnDays(previous, key) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    previous = key;
  }
  return longest;
}

/** Giờ hiện tại theo đồng hồ Việt Nam (0-23) */
export function vietnamHour(now: Date = new Date()): number {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).getUTCHours();
}

/** Có đang nguy hiểm mất streak không (hôm nay chưa học và đã qua giờ cảnh báo) */
export function streakAtRisk(now: Date, studiedToday: boolean, hasStreak: boolean): { atRisk: boolean; hoursUntilLose: number } {
  if (studiedToday || !hasStreak) return { atRisk: false, hoursUntilLose: 0 };
  const hour = vietnamHour(now);
  if (hour < POMODORO.streakWarningHour) return { atRisk: false, hoursUntilLose: POMODORO.streakWarningHour - hour };
  return { atRisk: true, hoursUntilLose: 24 - hour };
}

/** Tính streak từ số phút học theo ngày */
export function computeStreak(input: StreakInput): StreakResult {
  const now = input.now ?? new Date();
  const minMinutes = input.minMinutes ?? STREAK_MIN_MINUTES;
  const today = vnDateKey(now);
  const todayMinutes = input.minutesByDay[today] ?? 0;
  const studiedToday = studied(todayMinutes, minMinutes);

  const yesterday = addVnDays(today, -1);
  const studiedYesterday = studied(input.minutesByDay[yesterday] ?? 0, minMinutes);

  let current = 0;
  if (studiedToday) {
    current = countBackwards(input.minutesByDay, today, minMinutes);
  } else if (studiedYesterday) {
    /* Hôm nay chưa học nhưng hôm qua đã học ⇒ streak vẫn sống, đang nguy hiểm */
    current = countBackwards(input.minutesByDay, yesterday, minMinutes);
  }

  const studiedKeys = Object.keys(input.minutesByDay)
    .filter((key) => studied(input.minutesByDay[key] ?? 0, minMinutes))
    .sort();
  const lastStudyDate = studiedKeys.at(-1) ?? null;
  const longest = longestStreak(input.minutesByDay, minMinutes);
  const risk = streakAtRisk(now, studiedToday, current > 0);

  return {
    current,
    longest,
    lastStudyDate,
    studiedToday,
    todayMinutes,
    atRisk: risk.atRisk,
    hoursUntilLose: risk.hoursUntilLose,
    freezeAvailable: Math.max(0, input.freezeAvailable ?? 0),
    weekMap: currentWeekMap(input.minutesByDay, now, minMinutes),
  };
}

/** Bản đồ 7 ngày của tuần hiện tại (thứ 2 → chủ nhật) */
export function currentWeekMap(
  minutesByDay: Record<DateString, number>,
  now: Date = new Date(),
  minMinutes = STREAK_MIN_MINUTES,
): StreakDay[] {
  const today = vnDateKey(now);
  /* Thứ 2 = 1 … Chủ nhật = 0 theo `getUTCDay` của đồng hồ Việt Nam */
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const weekDay = vn.getUTCDay();
  const mondayOffset = weekDay === 0 ? -6 : 1 - weekDay;
  const monday = addVnDays(today, mondayOffset);

  return Array.from({ length: 7 }, (_, index) => {
    const date = addVnDays(monday, index);
    const minutes = minutesByDay[date] ?? 0;
    return { date, studied: studied(minutes, minMinutes), minutes };
  });
}

/**
 * **Đóng băng streak**: cứu một ngày bị bỏ lỡ bằng cách coi ngày đó đã học.
 * Trả về bản sao dữ liệu mới (hàm thuần) — mock sẽ ghi lại và trừ lượt đóng băng.
 */
export function freezeDay(
  minutesByDay: Record<DateString, number>,
  dateKey: DateString,
  minMinutes = STREAK_MIN_MINUTES,
): Record<DateString, number> {
  if (studied(minutesByDay[dateKey] ?? 0, minMinutes)) return { ...minutesByDay };
  return { ...minutesByDay, [dateKey]: minMinutes };
}

/** Còn đủ điều kiện để đóng băng không (chỉ khi thực sự có ngày bị bỏ lỡ) */
export function canFreeze(
  minutesByDay: Record<DateString, number>,
  now: Date = new Date(),
  freezeAvailable = 0,
  minMinutes = STREAK_MIN_MINUTES,
): { allowed: boolean; reason: 'no-gap' | 'no-freeze' | 'ok'; gapDate: DateString | null } {
  if (freezeAvailable <= 0) return { allowed: false, reason: 'no-freeze', gapDate: null };
  const today = vnDateKey(now);
  const yesterday = addVnDays(today, -1);
  const dayBefore = addVnDays(today, -2);

  /* Hôm qua đã học thì không có lỗ hổng nào để cứu (hôm nay vẫn đang diễn ra) */
  if (studied(minutesByDay[yesterday] ?? 0, minMinutes)) {
    return { allowed: false, reason: 'no-gap', gapDate: null };
  }
  /* Bỏ lỡ từ hôm kia trở đi thì streak đã đứt — không cứu được nữa */
  if (!studied(minutesByDay[dayBefore] ?? 0, minMinutes)) {
    return { allowed: false, reason: 'no-gap', gapDate: null };
  }
  return { allowed: true, reason: 'ok', gapDate: yesterday };
}
