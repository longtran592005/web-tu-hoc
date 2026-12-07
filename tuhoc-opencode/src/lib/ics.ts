import type { CalendarEvent, ID, ISODateString } from '@/types';

/**
 * **Xuất lịch ra tệp `.ics` (RFC 5545)** (mốc 6, mục 5).
 *
 * - Múi giờ **Asia/Ho_Chi_Minh** khai báo đúng chuẩn (kèm `VTIMEZONE`), nên tệp mở được
 *   trong Google Calendar/Apple Calendar mà không lệch giờ.
 * - Ký tự đặc biệt được thoát theo RFC; dòng dài hơn 75 octet được **gập** (`CRLF` + khoảng trắng).
 * - Sự kiện lặp theo tuần sinh `RRULE:FREQ=WEEKLY`.
 * - `UID` **ổn định** theo id sự kiện ⇒ xuất lại nhiều lần không tạo trùng trong lịch.
 */

export interface IcsEvent {
  id: ID;
  title: string;
  description?: string;
  location?: string;
  startAt: ISODateString;
  endAt: ISODateString;
  allDay?: boolean;
  /** Lặp hàng tuần */
  weekly?: boolean;
}

export interface IcsOptions {
  /** Tên lịch hiển thị trong ứng dụng lịch */
  calendarName?: string;
  /** Nhà phát hành (prodid) */
  prodId?: string;
  /** Mốc DTSTAMP mặc định (dùng cho test) */
  now?: ISODateString;
}

export const ICS_TIMEZONE = 'Asia/Ho_Chi_Minh';

/** Thoát ký tự theo RFC 5545 §3.3.11 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Chuỗi ngày dạng `YYYYMMDD` (all-day) */
export function formatIcsDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
}

/** Ngày giờ **theo đồng hồ Việt Nam** dạng `YYYYMMDDTHHMMSS` (dùng kèm `TZID`) */
export function formatIcsDateTime(date: Date): string {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${formatIcsDate(vn)}T${pad(vn.getUTCHours())}${pad(vn.getUTCMinutes())}${pad(vn.getUTCSeconds())}`
  );
}

/** Mốc DTSTAMP (luôn theo UTC) */
export function formatIcsStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${formatIcsDate(date)}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/**
 * Gập dòng theo RFC 5545: mỗi dòng tối đa **75 octet**, phần thừa xuống dòng kèm
 * một khoảng trắng (không phải tab).
 */
export function foldIcsLine(line: string): string {
  const octets = new TextEncoder().encode(line);
  if (octets.length <= 75) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (currentBytes + size > 75) {
      parts.push(current);
      current = ` ${char}`;
      currentBytes = 1 + size;
    } else {
      current += char;
      currentBytes += size;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n');
}

/** Khối VTIMEZONE cho Asia/Ho_Chi_Minh (UTC+07:00, không có giờ mùa hè) */
export function buildVTimeZone(): string[] {
  return [
    'BEGIN:VTIMEZONE',
    `TZID:${ICS_TIMEZONE}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:ICT',
    'END:STANDARD',
    'END:VTIMEZONE',
  ].map(foldIcsLine);
}

/** UID ổn định theo id sự kiện */
export function icsUid(eventId: ID, domain = 'alh.edu.vn'): string {
  return `${eventId}@${domain}`;
}

/** Đổi một sự kiện lịch của ứng dụng sang dạng `.ics` */
export function toIcsEvent(event: CalendarEvent, options: { weekly?: boolean } = {}): IcsEvent {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    location: event.location,
    startAt: event.startAt,
    endAt: event.endAt,
    allDay: event.allDay,
    weekly: options.weekly ?? false,
  };
}

/** Dựng một tệp `.ics` hợp lệ từ danh sách sự kiện */
export function buildIcs(events: IcsEvent[], options: IcsOptions = {}): string {
  const calendarName = options.calendarName ?? 'AI Learning Hub';
  const prodId = options.prodId ?? '-//AI Learning Hub//VN';
  const stamp = options.now ?? new Date().toISOString();

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${prodId}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    `X-WR-TIMEZONE:${ICS_TIMEZONE}`,
    ...buildVTimeZone(),
  ];

  events.forEach((event) => {
    const start = new Date(event.startAt);
    const end = new Date(event.endAt);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${icsUid(event.id)}`);
    lines.push(`DTSTAMP:${formatIcsStamp(new Date(stamp))}`);
    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(start)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDate(end)}`);
    } else {
      lines.push(`DTSTART;TZID=${ICS_TIMEZONE}:${formatIcsDateTime(start)}`);
      lines.push(`DTEND;TZID=${ICS_TIMEZONE}:${formatIcsDateTime(end)}`);
    }
    if (event.weekly) lines.push('RRULE:FREQ=WEEKLY');
    lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
