import { env } from '@/lib/env';
import { http } from './http-client';
import { mockStudyService } from './mock/study.mock';
import type {
  NewVideoBookmarkPayload,
  Paginated,
  PomodoroTodaySummary,
  ReadingProgressResult,
  ResourceProgress,
  ResumePoint,
  StudyHeartbeatPayload,
  StudySession,
  StudySessionFilters,
  StudySessionListItem,
  StudyTimeStats,
  UpdateVideoBookmarkPayload,
  VideoBookmark,
  VideoBookmarkFilters,
  VideoBookmarkListItem,
} from '@/types';
import type { WatchSegment } from '@/types';

export interface SaveVideoProgressInput {
  videoId: string;
  positionSeconds: number;
  watchedSeconds: number;
  segments: WatchSegment[];
  coveragePercent: number;
}

export interface SaveReadingProgressInput {
  documentId: string;
  page: number;
  pageCount: number;
  /**
   * Phần trăm bao phủ do trình đọc tính (số trang thực tế đã mở / tổng số trang).
   * Backend lấy giá trị lớn hơn giữa số này và ước lượng theo trang hiện tại.
   */
  coveragePercent?: number;
}

export interface HeartbeatResult {
  recorded: boolean;
  /** Tổng số phút học hiệu quả hôm nay sau khi ghi nhận */
  todayMinutes: number;
  xpEarned: number;
  /** Cảnh báo nếu dữ liệu có dấu hiệu bất thường */
  warning?: string;
}

export interface CompleteResourceResult {
  resourceId: string;
  completed: boolean;
  xpEarned: number;
  badgeUnlocked?: string;
}

/**
 * Module theo dõi thời gian học thực tế (mục 7 của đặc tả).
 * Logic đo đếm chạy ở client (`hooks/use-study-tracker.ts`), service chỉ nhận heartbeat.
 */
export interface StudyService {
  getStats(range: StudyTimeStats['range']): Promise<StudyTimeStats>;
  getSessions(filters: StudySessionFilters): Promise<Paginated<StudySessionListItem>>;
  getResumePoints(limit?: number): Promise<ResumePoint[]>;
  sendHeartbeat(payload: StudyHeartbeatPayload): Promise<HeartbeatResult>;
  sendHeartbeatBeacon(payload: StudyHeartbeatPayload): void;
  /** Beacon kết thúc phiên khi rời trang bằng full navigation / đóng tab
   * (React cleanup không chạy trên unload) — fire-and-forget, giải phóng khoá. */
  sendEndSessionBeacon(payload: { sessionId: string; activeSeconds: number; position: number }): void;
  startSession(payload: { resourceId: string; resourceType: StudyHeartbeatPayload['resourceType']; courseId?: string }): Promise<StudySession>;
  endSession(payload: { sessionId: string; activeSeconds: number; position: number; segments?: WatchSegment[] }): Promise<StudySession>;
  saveVideoProgress(input: SaveVideoProgressInput): Promise<ResourceProgress>;
  saveReadingProgress(input: SaveReadingProgressInput): Promise<ReadingProgressResult>;
  markCompleted(resourceId: string, resourceType: StudyHeartbeatPayload['resourceType']): Promise<CompleteResourceResult>;
  exportCsv(filters: StudySessionFilters): Promise<string>;
  getPomodoroSummary(): Promise<PomodoroTodaySummary>;
  syncOfflineHeartbeats(payloads: StudyHeartbeatPayload[]): Promise<{ synced: number }>;
  /* --- Bổ sung C: điểm ghi nhớ (mục 11.2) --- */
  listBookmarks(filters?: VideoBookmarkFilters): Promise<VideoBookmarkListItem[]>;
  createBookmark(payload: NewVideoBookmarkPayload): Promise<VideoBookmark>;
  updateBookmark(bookmarkId: string, payload: UpdateVideoBookmarkPayload): Promise<VideoBookmark>;
  removeBookmark(bookmarkId: string): Promise<void>;
}

export function adaptStudyStats(raw: any, range: StudyTimeStats['range']): StudyTimeStats {
  if (raw && Array.isArray(raw.daily) && Array.isArray(raw.byCourse)) {
    return raw as StudyTimeStats;
  }
  const days = range === '7d' ? 7 : range === '90d' ? 90 : range === 'semester' ? 120 : 30;
  const now = new Date();
  const daily: StudyTimeStats['daily'] = [];
  const byDayRaw: Record<string, number> = raw?.byDay ?? {};

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    const sec = Number(byDayRaw[dateStr] ?? 0);
    const minutes = Math.round(sec / 60);
    daily.push({
      date: dateStr,
      minutes,
      targetMinutes: 90,
      sessions: minutes > 0 ? 1 : 0,
      xp: minutes * 10,
      documentsRead: 0,
      videosWatched: 0,
      flashcardsReviewed: 0,
    });
  }

  const totalMinutes =
    typeof raw?.totalMinutes === 'number'
      ? raw.totalMinutes
      : Math.round(Number(raw?.totalSeconds ?? 0) / 60);

  const byCourse: StudyTimeStats['byCourse'] = [];
  if (raw?.byCourse && typeof raw.byCourse === 'object') {
    if (Array.isArray(raw.byCourse)) {
      byCourse.push(...raw.byCourse);
    } else {
      const entries = Object.entries(raw.byCourse as Record<string, number>);
      for (const [cId, sec] of entries) {
        const mins = Math.round(Number(sec) / 60);
        byCourse.push({
          courseId: cId,
          courseName: cId,
          shortName: cId.slice(0, 8),
          colorHex: '#2563eb',
          minutes: mins,
          percentage: totalMinutes > 0 ? Math.round((mins / totalMinutes) * 100) : 0,
          progressPercent: 0,
        });
      }
    }
  }

  const byResourceType: StudyTimeStats['byResourceType'] = [];
  if (raw?.byResourceType && typeof raw.byResourceType === 'object') {
    if (Array.isArray(raw.byResourceType)) {
      byResourceType.push(...raw.byResourceType);
    } else {
      const entries = Object.entries(raw.byResourceType as Record<string, number>);
      for (const [type, sec] of entries) {
        const mins = Math.round(Number(sec) / 60);
        byResourceType.push({
          resourceType: type as any,
          minutes: mins,
          percentage: totalMinutes > 0 ? Math.round((mins / totalMinutes) * 100) : 0,
        });
      }
    }
  }

  const byHour: StudyTimeStats['byHour'] = Array.from({ length: 24 }, (_, hour) => ({ hour, minutes: 0 }));
  const weekdayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const byWeekday: StudyTimeStats['byWeekday'] = weekdayLabels.map((label, weekday) => {
    const mins = daily
      .filter((d) => new Date(d.date).getDay() === weekday)
      .reduce((sum, d) => sum + d.minutes, 0);
    return { weekday, label, minutes: mins };
  });

  const activeDays = daily.filter((d) => d.minutes > 0).length;
  const longestSessionMinutes = daily.reduce((max, d) => Math.max(max, d.minutes), 0);

  return {
    range,
    totalMinutes,
    totalSessions: typeof raw?.totalSessions === 'number' ? raw.totalSessions : activeDays,
    averageMinutesPerDay: Math.round(totalMinutes / days),
    targetMinutesPerDay: 90,
    achievementPercent: Math.min(200, Math.round((totalMinutes / (90 * days)) * 100)),
    focusScore: typeof raw?.focusScore === 'number' ? raw.focusScore : 85,
    longestSessionMinutes:
      typeof raw?.longestSessionMinutes === 'number' ? raw.longestSessionMinutes : longestSessionMinutes,
    daily,
    byCourse,
    byResourceType,
    byHour: Array.isArray(raw?.byHour) ? raw.byHour : byHour,
    byWeekday: Array.isArray(raw?.byWeekday) ? raw.byWeekday : byWeekday,
    vsPreviousPeriodPercent:
      typeof raw?.vsPreviousPeriodPercent === 'number' ? raw.vsPreviousPeriodPercent : 0,
  };
}

export const httpStudyService: StudyService = {
  getStats: async (range) =>
    adaptStudyStats(await http.get<StudyTimeStats>('/study/stats', { query: { range } }), range),
  getSessions: (filters) => http.get<Paginated<StudySessionListItem>>('/study/sessions', { query: { ...filters } }),
  getResumePoints: (limit) => http.get<ResumePoint[]>('/study/resume-points', { query: { limit: limit ?? 6 } }),
  sendHeartbeat: (payload) => http.post<HeartbeatResult>('/study/heartbeat', payload),
  sendHeartbeatBeacon: (payload) => {
    if (typeof window === 'undefined') return;
    // Beacon phải đi cùng origin (qua rewrite /api/v1 của Next) để cookie phiên
    // SameSite=Lax được gửi kèm — URL tuyệt đối :8080 bị trình duyệt bỏ cookie
    // khiến heartbeat khi rời trang luôn 403 (mất toàn bộ giờ học của phiên).
    // Dùng fetch keepalive thay sendBeacon vì sendBeacon không gửi được header
    // `X-Requested-With` mà CSRF guard của backend yêu cầu → luôn 403.
    const sameOrigin =
      env.apiUrl.startsWith('/') || env.apiUrl.includes('localhost') || env.apiUrl.includes('127.0.0.1');
    const url = sameOrigin ? '/api/v1/study/heartbeat' : `${env.apiUrl}/study/heartbeat`;
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  },
  sendEndSessionBeacon: (payload) => {
    if (typeof window === 'undefined') return;
    const sameOrigin =
      env.apiUrl.startsWith('/') || env.apiUrl.includes('localhost') || env.apiUrl.includes('127.0.0.1');
    const url = sameOrigin
      ? `/api/v1/study/sessions/${payload.sessionId}/end`
      : `${env.apiUrl}/study/sessions/${payload.sessionId}/end`;
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  },
  startSession: (payload) => http.post<StudySession>('/study/sessions', payload),
  endSession: (payload) => http.post<StudySession>(`/study/sessions/${payload.sessionId}/end`, payload),
  saveVideoProgress: (input) => http.post<ResourceProgress>(`/study/progress/${input.videoId}`, input),
  saveReadingProgress: (input) => http.post<ReadingProgressResult>(`/study/reading/${input.documentId}`, input),
  markCompleted: (resourceId, resourceType) =>
    http.post<CompleteResourceResult>(`/study/complete/${resourceId}`, { resourceType }),
  exportCsv: (filters) => http.get<string>('/study/sessions/export.csv', { query: { ...filters } }),
  getPomodoroSummary: () => http.get<PomodoroTodaySummary>('/study/pomodoro/summary'),
  syncOfflineHeartbeats: (payloads) => http.post<{ synced: number }>('/study/heartbeat/batch', { payloads }),
  listBookmarks: (filters) => http.get<VideoBookmarkListItem[]>('/study/bookmarks', { query: { ...filters } }),
  createBookmark: (payload) =>
    http.post<VideoBookmark>('/study/bookmarks', {
      ...payload,
      resourceId: payload.videoId,
      positionSeconds: payload.timeSeconds,
      note: payload.label || payload.note,
    }),
  updateBookmark: (bookmarkId, payload) =>
    http.patch<VideoBookmark>(`/study/bookmarks/${bookmarkId}`, {
      ...payload,
      positionSeconds: payload.timeSeconds,
      note: payload.label || payload.note,
    }),
  removeBookmark: (bookmarkId) => http.delete<void>(`/study/bookmarks/${bookmarkId}`),
};

export const studyService: StudyService = env.useMock ? mockStudyService : httpStudyService;

export { mockStudyService };
