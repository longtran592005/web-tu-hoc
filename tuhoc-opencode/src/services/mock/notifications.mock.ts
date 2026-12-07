import { db } from './db';
import { MOCK_LATENCY, mockDelay, paginate } from './mock-utils';
import { AppError } from '@/lib/errors';
import { diffVnDays, vnDateKey } from '@/lib/vn-date';
import type { NotificationFilters, NotificationsService } from '../notifications.service';
import type {
  AppNotification,
  NotificationPreferences,
  NotificationSummary,
  Paginated,
} from '@/types';

const PRIORITY_ORDER: Record<AppNotification['priority'], number> = { high: 0, normal: 1, low: 2 };

/**
 * Mốc 6, mục 8: **sinh thông báo từ dữ liệu thật** trước mỗi lần đọc.
 *
 * Hai nguồn trong mock:
 * - `deadline`: sự kiện lịch của trường trong 3 ngày tới (deadline / lịch thi).
 * - `streak`: cảnh báo "sắp mất streak" khi hôm nay chưa học đủ ngưỡng 10 phút.
 *
 * Mỗi thông báo có **id tất định** (`noti_dl_<eventId>`…) nên sinh nhiều lần
 * vẫn chỉ có một bản — không spam khi đọc lại liên tục.
 */
function minutesLearnedByDay(): Record<string, number> {
  const byDay: Record<string, number> = {};
  db.studySessions
    .filter((session) => session.userId === db.currentUserId)
    .forEach((session) => {
      const key = vnDateKey(new Date(session.startedAt));
      byDay[key] = (byDay[key] ?? 0) + Math.round(session.activeSeconds / 60);
    });
  return byDay;
}

function synthesizeNotifications(): void {
  const exists = new Set(
    db.notifications.filter((notification) => notification.userId === db.currentUserId).map((notification) => notification.id),
  );
  const add = (notification: AppNotification) => {
    if (!exists.has(notification.id)) db.notifications = [...db.notifications, notification];
  };
  const now = new Date();
  const today = vnDateKey(now);

  /* (a) Deadline trong 3 ngày tới */
  db.calendarEvents
    .filter((event) => {
      const day = vnDateKey(new Date(event.startAt));
      const daysLeft = diffVnDays(today, day);
      return !event.completed && daysLeft >= 0 && daysLeft <= 2 && (event.type === 'deadline' || event.type === 'exam');
    })
    .forEach((event) => {
      const inside = diffVnDays(today, vnDateKey(new Date(event.startAt)));
      add({
        id: `noti_dl_${event.id}`,
        userId: db.currentUserId,
        type: 'deadline',
        title: `${event.type === 'exam' ? 'Kỳ thi' : 'Hạn nộp'} sắp tới`,
        body: `${event.title} — ${inside === 0 ? 'hôm nay' : `sau ${inside} ngày`} (${new Date(event.startAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}).`,
        href: '/calendar',
        read: false,
        priority: inside === 0 ? 'high' : 'normal',
        deepLink: { courseId: event.courseId },
        createdAt: new Date(now.getTime() - 60_000).toISOString(),
      });
    });

  /* (b) Chưa học đủ 10 phút hôm nay nhưng streak còn sống → cảnh báo sau 20:00 */
  const minutesByDay = minutesLearnedByDay();
  const minutesToday = minutesByDay[today] ?? 0;
  const actives = Object.entries(minutesByDay)
    .filter(([key]) => key !== today)
    .sort((a, b) => b[0].localeCompare(a[0]));
  const hasStreak = actives.length > 0 && actives[0]![0] === vnDateKey(new Date(now.getTime() - 24 * 3600_000));
  if (hasStreak && minutesToday < 10 && now.getHours() >= 20) {
    add({
      id: `noti_streak_${today}`,
      userId: db.currentUserId,
      type: 'streak',
      title: 'Chuỗi ngày học đang chịu rủi ro',
      body: `Bạn chưa học đủ 10 phút hôm nay. Học thêm ${10 - minutesToday} phút nữa để giữ chuỗi ngày học.`,
      href: '/pomodoro',
      read: false,
      priority: 'high',
      createdAt: new Date(now).toISOString(),
    });
  }

  /* (c) Thông báo cho giảng viên / admin (Mốc 7c) */
  const currentUser = db.users.find((u) => u.id === db.currentUserId);
  if (currentUser?.role === 'teacher' || currentUser?.role === 'admin') {
    add({
      id: `noti_inbox_${today}`,
      userId: db.currentUserId,
      type: 'teacher-reply',
      title: 'Câu hỏi mới chuyển lên từ sinh viên',
      body: 'Có câu hỏi sinh viên chuyển lên cần phản hồi trong hộp thư giảng viên.',
      href: '/teacher/inbox',
      read: false,
      priority: 'high',
      createdAt: new Date(now.getTime() - 15 * 60_000).toISOString(),
    });
  }
  if (currentUser?.role === 'admin') {
    add({
      id: `noti_report_${today}`,
      userId: db.currentUserId,
      type: 'system',
      title: 'Báo cáo mới cần xử lý',
      body: 'Phát hiện phản hồi câu trả lời AI cần kiểm duyệt và xác minh.',
      href: '/admin/audit',
      read: false,
      priority: 'normal',
      createdAt: new Date(now.getTime() - 30 * 60_000).toISOString(),
    });
    add({
      id: `noti_budget_${today}`,
      userId: db.currentUserId,
      type: 'quota',
      title: 'Ngân sách AI chạm ngưỡng 70%',
      body: 'Chi phí AI tháng này đã vượt ngưỡng cảnh báo. Hệ thống đã kích hoạt cảnh báo; xem số liệu mới nhất tại trang chi phí AI.',
      href: '/admin/ai',
      read: false,
      priority: 'high',
      createdAt: new Date(now.getTime() - 5 * 60_000).toISOString(),
    });
  }
}

export const mockNotificationsService: NotificationsService = {
  async getSummary(): Promise<NotificationSummary> {
    await mockDelay(MOCK_LATENCY.fast);
    synthesizeNotifications();
    const items = db.notifications.filter((notification) => notification.userId === db.currentUserId);
    const counts = new Map<AppNotification['type'], number>();
    items
      .filter((item) => !item.read)
      .forEach((item) => counts.set(item.type, (counts.get(item.type) ?? 0) + 1));

    return {
      unread: items.filter((item) => !item.read).length,
      byType: Array.from(counts.entries()).map(([type, count]) => ({ type, count })),
      latest: [...items]
        .sort((a, b) => {
          const priorityDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          if (priorityDiff !== 0) return priorityDiff;
          return b.createdAt.localeCompare(a.createdAt);
        })
        .slice(0, 6),
    };
  },

  async list(filters: NotificationFilters): Promise<Paginated<AppNotification>> {
    await mockDelay(MOCK_LATENCY.fast);
    synthesizeNotifications();
    let items = db.notifications.filter((notification) => notification.userId === db.currentUserId);
    if (filters.unreadOnly) items = items.filter((notification) => !notification.read);
    if (filters.types?.length) items = items.filter((notification) => filters.types!.includes(notification.type));
    items = items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items, filters.page ?? 1, filters.pageSize ?? 20);
  },

  async markRead(notificationId: string): Promise<AppNotification> {
    await mockDelay(MOCK_LATENCY.instant);
    const notification = db.notifications.find((item) => item.id === notificationId);
    if (!notification) throw AppError.notFound('Không tìm thấy thông báo.');
    notification.read = true;
    notification.readAt = new Date().toISOString();
    return notification;
  },

  async markAllRead(): Promise<{ updated: number }> {
    await mockDelay(MOCK_LATENCY.fast);
    let updated = 0;
    db.notifications.forEach((notification) => {
      if (notification.userId === db.currentUserId && !notification.read) {
        notification.read = true;
        notification.readAt = new Date().toISOString();
        updated += 1;
      }
    });
    return { updated };
  },

  async remove(notificationId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    const index = db.notifications.findIndex((item) => item.id === notificationId);
    if (index < 0) throw AppError.notFound('Không tìm thấy thông báo.');
    db.notifications.splice(index, 1);
  },

  async getPreferences(): Promise<NotificationPreferences> {
    await mockDelay(MOCK_LATENCY.fast);
    return db.notificationPreferences;
  },

  async updatePreferences(preferences: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
    await mockDelay(MOCK_LATENCY.fast);
    db.notificationPreferences = {
      ...db.notificationPreferences,
      ...preferences,
      channels: { ...db.notificationPreferences.channels, ...preferences.channels },
      quietHours: { ...db.notificationPreferences.quietHours, ...preferences.quietHours },
    };
    return db.notificationPreferences;
  },
};
