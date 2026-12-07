import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { AppError } from '@/lib/errors';
import { db } from './db';
import { ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import { addVnDays, diffVnDays, vnDateKey } from '@/lib/vn-date';
import type { CalendarEvent, CreateEventPayload, DeadlineSummary } from '@/types';
import type { CalendarService } from '../calendar.service';

/**
 * Mock **lịch học & deadline** (mốc 6, mục 6).
 *
 * Dữ liệu gồm hai nguồn:
 * - `db.calendarEvents` — lịch mẫu của trường (deadline bài tập, lịch thi) từ mốc 1.
 * - `db.personalCalendarEvents` — sự kiện người dùng tự tạo (mốc 6).
 *
 * Cả hai đều chạy theo giờ Việt Nam (UTC+7), thống nhất với streak và Pomodoro.
 */

function allMerged(): CalendarEvent[] {
  ensureLearningHydrated();
  const today = vnDateKey();
  return [...db.calendarEvents, ...db.personalCalendarEvents].map((event) => ({
    ...event,
    daysLeft: diffVnDays(today, vnDateKey(new Date(event.startAt))),
  }));
}

function findPersonalOrThrow(eventId: string): CalendarEvent {
  ensureLearningHydrated();
  const event = [...db.personalCalendarEvents, ...db.calendarEvents].find(
    (item) => item.id === eventId && item.createdBy === 'user',
  );
  if (!event) {
    const anyPlacement = [...db.personalCalendarEvents, ...db.calendarEvents].some((item) => item.id === eventId);
    throw AppError[anyPlacement ? 'forbidden' : 'notFound'](
      anyPlacement ? 'Chỉ sửa được sự kiện do bạn tạo.' : 'Không tìm thấy sự kiện trên lịch.',
    );
  }
  return event;
}

export const mockCalendarService: CalendarService = {
  async listEvents(): Promise<CalendarEvent[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return allMerged().sort((a, b) => a.startAt.localeCompare(b.startAt));
  },

  async createEvent(payload: CreateEventPayload): Promise<CalendarEvent> {
    await mockDelay(MOCK_LATENCY.fast);
    const title = payload.title.trim();
    if (!title) throw AppError.validation('Sự kiện cần có tiêu đề.');
    const start = new Date(payload.startAt);
    const end = new Date(payload.endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw AppError.validation('Thời gian sự kiện không hợp lệ.');
    }
    if (end.getTime() < start.getTime()) throw AppError.validation('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
    const course = payload.courseId ? db.courses.find((item) => item.id === payload.courseId) : undefined;
    const event: CalendarEvent = {
      id: makeId('event'),
      title,
      description: payload.description,
      type: payload.type,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      allDay: payload.allDay,
      courseId: payload.courseId,
      courseName: course?.name,
      colorHex: payload.type === 'deadline' ? '#e11d48' : colorForPriority(payload.priority),
      resourceId: payload.resourceId,
      resourceType: payload.resourceType,
      location: payload.location,
      reminderMinutes: payload.reminderMinutes,
      completed: false,
      priority: payload.priority,
      daysLeft: diffVnDays(vnDateKey(), vnDateKey(start)),
      createdBy: 'user',
    };
    db.personalCalendarEvents = [...db.personalCalendarEvents, event];
    persistLearning();
    return event;
  },

  async updateEvent(eventId: string, patch: Partial<CreateEventPayload> & { completed?: boolean }): Promise<CalendarEvent> {
    await mockDelay(MOCK_LATENCY.fast);
    const event = findPersonalOrThrow(eventId);
    const apply = (source: CalendarEvent): CalendarEvent => ({
      ...source,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() : source.title,
      reminderMinutes: patch.reminderMinutes ?? source.reminderMinutes,
      priority: patch.priority ?? source.priority,
    });
    const applyPatch = (list: CalendarEvent[]): CalendarEvent[] =>
      list.map((item) => (item.id === eventId ? apply(item) : item));
    if (db.personalCalendarEvents.some((item) => item.id === eventId)) {
      db.personalCalendarEvents = applyPatch(db.personalCalendarEvents);
    } else {
      db.calendarEvents = applyPatch(db.calendarEvents);
    }
    const next = apply(event);
    persistLearning();
    return next;
  },

  async removeEvent(eventId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    findPersonalOrThrow(eventId);
    db.personalCalendarEvents = db.personalCalendarEvents.filter((item) => item.id !== eventId);
    db.calendarEvents = db.calendarEvents.filter((item) => item.id !== eventId);
    persistLearning();
  },

  async getDeadlines(): Promise<DeadlineSummary> {
    await mockDelay(MOCK_LATENCY.fast);
    const events = allMerged().filter((event) => !event.completed);
    const today = vnDateKey();
    const ofDay = (dateKey: string) => events.filter((event) => vnDateKey(new Date(event.startAt)) === dateKey);
    const overdue = events.filter((event) => event.daysLeft !== undefined && event.daysLeft < 0 && event.type !== 'class');
    const thisWeek = events.filter((event) => event.daysLeft !== undefined && event.daysLeft >= 0 && event.daysLeft <= 7);
    return {
      today: ofDay(today),
      tomorrow: ofDay(addVnDays(today, 1)),
      thisWeek,
      overdue,
      urgent: thisWeek.filter((event) => event.priority === 'high' || event.priority === 'urgent'),
      totalUpcoming: thisWeek.length,
    };
  },
};

/** Màu mặc định của sự kiện theo mức ưu tiên */
function colorForPriority(priority: CalendarEvent['priority']): string {
  switch (priority) {
    case 'urgent':
      return '#e11d48';
    case 'high':
      return '#f59e0b';
    case 'low':
      return '#10b981';
    default:
      return '#3b82f6';
  }
}
