import { env } from '@/lib/env';
import { http } from './http-client';
import { mockCalendarService } from './mock/calendar.mock';
import type { CalendarEvent, CreateEventPayload, DeadlineSummary } from '@/types';

export interface CalendarService {
  /** Sự kiện cá nhân người dùng tự tạo (+ sự kiện lịch học mẫu gắn cờ system) */
  listEvents(): Promise<CalendarEvent[]>;
  createEvent(payload: CreateEventPayload): Promise<CalendarEvent>;
  updateEvent(eventId: string, patch: Partial<CreateEventPayload> & { completed?: boolean }): Promise<CalendarEvent>;
  removeEvent(eventId: string): Promise<void>;
  /** Tóm tắt deadline: hôm nay / ngày mai / tuần này / quá hạn */
  getDeadlines(): Promise<DeadlineSummary>;
}

export const httpCalendarService: CalendarService = {
  listEvents: () => http.get<CalendarEvent[]>('/calendar/events'),
  createEvent: (payload) => http.post<CalendarEvent>('/calendar/events', payload),
  updateEvent: (eventId, patch) => http.patch<CalendarEvent>(`/calendar/events/${eventId}`, patch),
  removeEvent: (eventId) => http.delete<void>(`/calendar/events/${eventId}`),
  getDeadlines: () => http.get<DeadlineSummary>('/calendar/deadlines'),
};

export const calendarService: CalendarService = env.useMock ? mockCalendarService : httpCalendarService;

export { mockCalendarService };
