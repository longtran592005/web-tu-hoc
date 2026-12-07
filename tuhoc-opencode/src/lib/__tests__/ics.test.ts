import { describe, expect, it } from 'vitest';
import {
  buildIcs,
  escapeIcsText,
  foldIcsLine,
  formatIcsDateTime,
  icsUid,
  toIcsEvent,
  type IcsEvent,
} from '@/lib/ics';

describe('ics · thoát ký tự và định dạng', () => {
  it('thoát đúng theo RFC 5545', () => {
    expect(escapeIcsText('A;B,C\\D')).toBe('A\\;B\\,C\\\\D');
    expect(escapeIcsText('Dòng 1\nDòng 2')).toBe('Dòng 1\\nDòng 2');
  });

  it('định dạng ngày theo đồng hồ Việt Nam', () => {
    /* 02:00 UTC = 09:00 giờ Việt Nam */
    expect(formatIcsDateTime(new Date('2026-10-19T02:00:00.000Z'))).toBe('20261019T090000');
  });

  it('gập dòng tối đa 75 octet, phần thừa bắt đầu bằng khoảng trắng', () => {
    const line = `SUMMARY:${'Học kiến trúc máy tính và bộ nhớ đệm '.repeat(3)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    const octets = (value: string) => new TextEncoder().encode(value).length;
    parts.forEach((part, index) => {
      /* Dòng đầu tiên có thể dài 75 octet; các dòng sau có thêm 1 khoảng trắng */
      expect(octets(part)).toBeLessThanOrEqual(75 + (index === 0 ? 0 : 1));
      if (index > 0) expect(part.startsWith(' ')).toBe(true);
    });
  });

  it('dòng ngắn thì không bị gập', () => {
    expect(foldIcsLine('SUMMARY:Học')).toBe('SUMMARY:Học');
  });

  it('UID ổn định theo id sự kiện', () => {
    expect(icsUid('evt_1')).toBe(icsUid('evt_1'));
    expect(icsUid('evt_1')).not.toBe(icsUid('evt_2'));
  });
});

describe('ics · tệp lịch hợp lệ', () => {
  const events: IcsEvent[] = [
    {
      id: 'evt_1',
      title: 'Hạn nộp bài tự luận',
      description: 'Bài về mô hình OSI; có dấu ; và , cần thoát\\',
      startAt: '2026-10-19T02:00:00.000Z',
      endAt: '2026-10-19T03:00:00.000Z',
    },
    {
      id: 'evt_2',
      title: 'Học nhóm mỗi tuần',
      startAt: '2026-10-19T02:00:00.000Z',
      endAt: '2026-10-19T03:00:00.000Z',
      weekly: true,
    },
  ];

  it('có đủ khối bắt buộc của RFC 5545', () => {
    const ics = buildIcs(events, { calendarName: 'AI Learning Hub' });
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:');
    expect(ics).toContain('CALSCALE:GREGORIAN');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).toContain('BEGIN:VTIMEZONE');
    expect(ics).toContain('TZID:Asia/Ho_Chi_Minh');
  });

  it('mỗi sự kiện là một VEVENT có UID/DTSTAMP/DTSTART/DTEND', () => {
    const ics = buildIcs(events);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('UID:evt_1@alh.edu.vn');
    expect(ics).toContain('DTSTAMP:');
    expect(ics).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:');
    expect(ics).toContain('SUMMARY:Hạn nộp bài tự luận');
  });

  it('sự kiện lặp theo tuần có RRULE', () => {
    const ics = buildIcs(events);
    expect(ics).toContain('RRULE:FREQ=WEEKLY');
  });

  it('thoát ký tự trong tiêu đề và mô tả', () => {
    const ics = buildIcs(events);
    expect(ics).toContain('Bài về mô hình OSI\\; có dấu \\; và \\, cần thoát\\\\');
  });

  it('xuất hai lần cho nội dung giống nhau (id ổn định)', () => {
    const first = buildIcs(events);
    const second = buildIcs(events);
    expect(first).toBe(second);
  });

  it('sự kiện cả ngày dùng VALUE=DATE', () => {
    const ics = buildIcs([
      { id: 'evt_3', title: 'Thi cuối kỳ', startAt: '2026-12-01T17:00:00.000Z', endAt: '2026-12-02T17:00:00.000Z', allDay: true },
    ]);
    expect(ics).toContain('DTSTART;VALUE=DATE:');
    expect(ics).not.toContain('DTSTART;TZID=');
  });

  it('chuyển đổi từ CalendarEvent sang IcsEvent', () => {
    const icsEvent = toIcsEvent(
      {
        id: 'evt_1',
        title: 'Tự học',
        type: 'personal',
        startAt: '2026-10-19T02:00:00.000Z',
        endAt: '2026-10-19T03:00:00.000Z',
        allDay: false,
        colorHex: '#2563eb',
        reminderMinutes: [],
        completed: false,
        priority: 'normal',
        createdBy: 'user',
      },
      { weekly: true },
    );
    expect(icsEvent.weekly).toBe(true);
  });
});
