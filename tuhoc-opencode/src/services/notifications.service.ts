import { env } from '@/lib/env';
import { http } from './http-client';
import { mockNotificationsService } from './mock/notifications.mock';
import type { AppNotification, NotificationPreferences, NotificationSummary, Paginated } from '@/types';

export interface NotificationFilters {
  unreadOnly?: boolean;
  types?: AppNotification['type'][];
  page?: number;
  pageSize?: number;
}

export interface NotificationsService {
  getSummary(): Promise<NotificationSummary>;
  list(filters: NotificationFilters): Promise<Paginated<AppNotification>>;
  markRead(notificationId: string): Promise<AppNotification>;
  markAllRead(): Promise<{ updated: number }>;
  remove(notificationId: string): Promise<void>;
  getPreferences(): Promise<NotificationPreferences>;
  updatePreferences(preferences: Partial<NotificationPreferences>): Promise<NotificationPreferences>;
}

export const httpNotificationsService: NotificationsService = {
  getSummary: () => http.get<NotificationSummary>('/notifications/summary'),
  list: (filters) => http.get<Paginated<AppNotification>>('/notifications', { query: { ...filters } }),
  markRead: (notificationId) => http.patch<AppNotification>(`/notifications/${notificationId}/read`),
  markAllRead: () => http.post<{ updated: number }>('/notifications/read-all'),
  remove: (notificationId) => http.delete<void>(`/notifications/${notificationId}`),
  getPreferences: () => http.get<NotificationPreferences>('/notifications/preferences'),
  updatePreferences: (preferences) => http.patch<NotificationPreferences>('/notifications/preferences', preferences),
};

export const notificationsService: NotificationsService = env.useMock
  ? mockNotificationsService
  : httpNotificationsService;

export { mockNotificationsService };
