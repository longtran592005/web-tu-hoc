import { db } from './db';
import { MOCK_LATENCY, mockDelay, matchKeyword, paginate, sortItems, toDateKey, dayOffset } from './mock-utils';
import { AppError } from '@/lib/errors';
import { createId } from '@/lib/id';
import { formatTimecode } from '@/lib/format';
import { XP_PER_MINUTE_STUDY } from '@/lib/constants';
import { resourceTypeLabel } from './courses.mock';
import { mergeSegments, sumSegments } from '@/lib/study-time';
import type {
  CompleteResourceResult,
  HeartbeatResult,
  SaveReadingProgressInput,
  SaveVideoProgressInput,
  StudyService,
} from '../study.service';
import type {
  CourseStudyStat,
  DailyStudyStat,
  HourlyStudyStat,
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
  WatchSegment,
  WeekdayStudyStat,
  ResourceTypeStudyStat,
} from '@/types';

const RANGE_DAYS: Record<StudyTimeStats['range'], number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  semester: 120,
};

const WEEKDAY_LABELS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** Ngày hôm nay dạng yyyy-MM-dd */
function today(): string {
  return toDateKey(new Date());
}

/** Chuyển phiên học thành dòng danh sách có cờ nghi vấn */
function toSessionListItem(session: StudySession): StudySessionListItem {
  const minutes = session.activeSeconds / 60;
  const pausedRatio = session.pausedSeconds / Math.max(1, session.activeSeconds + session.pausedSeconds);
  const suspicious = minutes > 5 && (pausedRatio > 0.45 || session.pausedSeconds > 1_200);
  return { ...session, suspicious };
}

/** Gộp phiên học theo ngày */
function groupByDay(sessions: StudySession[], days: number): DailyStudyStat[] {
  const map = new Map<string, DailyStudyStat>();
  for (let index = days - 1; index >= 0; index -= 1) {
    const date = dayOffset(-index);
    const key = toDateKey(date);
    map.set(key, {
      date: key,
      minutes: 0,
      targetMinutes: 90,
      sessions: 0,
      xp: 0,
      documentsRead: 0,
      videosWatched: 0,
      flashcardsReviewed: 0,
    });
  }

  sessions.forEach((session) => {
    const key = session.startedAt.slice(0, 10);
    const entry = map.get(key);
    if (!entry) return;
    entry.minutes += Math.round(session.activeSeconds / 60);
    entry.sessions += 1;
    entry.xp += session.xpEarned;
    if (session.resourceType === 'video') entry.videosWatched += 1;
    else if (session.resourceType === 'document') entry.documentsRead += 1;
    else if (session.resourceType === 'flashcard') entry.flashcardsReviewed += 1;
  });

  return Array.from(map.values());
}

function aggregateByCourse(sessions: StudySession[], totalMinutes: number): CourseStudyStat[] {
  const map = new Map<string, number>();
  sessions.forEach((session) => {
    const key = session.courseId ?? 'unknown';
    map.set(key, (map.get(key) ?? 0) + Math.round(session.activeSeconds / 60));
  });

  return Array.from(map.entries())
    .map(([courseId, minutes]) => {
      const course = db.courses.find((item) => item.id === courseId);
      const enrolled = db.enrollments.find((item) => item.id === courseId);
      return {
        courseId,
        courseName: course?.name ?? 'Khác',
        shortName: course?.shortName ?? 'Khác',
        colorHex: course?.colorHex ?? '#64748b',
        minutes,
        percentage: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0,
        progressPercent: enrolled?.progressPercent ?? 0,
        lastStudiedAt: sessions
          .filter((session) => session.courseId === courseId)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]?.startedAt,
      };
    })
    .sort((a, b) => b.minutes - a.minutes);
}

function aggregateByResourceType(sessions: StudySession[], totalMinutes: number): ResourceTypeStudyStat[] {
  const map = new Map<StudyHeartbeatPayload['resourceType'], number>();
  sessions.forEach((session) => {
    map.set(session.resourceType, (map.get(session.resourceType) ?? 0) + Math.round(session.activeSeconds / 60));
  });
  return Array.from(map.entries())
    .map(([resourceType, minutes]) => ({
      resourceType,
      minutes,
      percentage: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);
}

function aggregateByHour(sessions: StudySession[]): HourlyStudyStat[] {
  const map = new Map<number, number>();
  for (let hour = 0; hour < 24; hour += 1) map.set(hour, 0);
  sessions.forEach((session) => {
    const hour = new Date(session.startedAt).getHours();
    map.set(hour, (map.get(hour) ?? 0) + Math.round(session.activeSeconds / 60));
  });
  return Array.from(map.entries()).map(([hour, minutes]) => ({ hour, minutes }));
}

function aggregateByWeekday(sessions: StudySession[]): WeekdayStudyStat[] {
  const totals = new Array(7).fill(0) as number[];
  sessions.forEach((session) => {
    const weekday = new Date(session.startedAt).getDay();
    totals[weekday] = (totals[weekday] ?? 0) + Math.round(session.activeSeconds / 60);
  });
  // Trả về theo thứ tự Thứ Hai -> Chủ nhật cho biểu đồ
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.map((weekday) => ({
    weekday,
    label: WEEKDAY_LABELS[weekday] ?? '',
    minutes: Math.round((totals[weekday] ?? 0) / 2),
  }));
}

export const mockStudyService: StudyService = {
  async getStats(range: StudyTimeStats['range']): Promise<StudyTimeStats> {
    await mockDelay(MOCK_LATENCY.normal);
    const days = RANGE_DAYS[range] ?? 30;
    const from = dayOffset(-(days - 1)).getTime();
    /* Cách ly dữ liệu (mốc 6.1): chỉ phiên của người dùng hiện tại được tính —
       `userId` của phiên là thuộc tính bắt buộc để không rò rỉ giữa các tài khoản. */
    const sessions = db.studySessions.filter(
      (session) => session.userId === db.currentUserId && new Date(session.startedAt).getTime() >= from,
    );
    const totalSeconds = sessions.reduce((total, session) => total + session.activeSeconds, 0);
    const totalMinutes = Math.round(totalSeconds / 60);
    const daily = groupByDay(sessions, days);
    const targetMinutesPerDay = 90;
    const activeDays = daily.filter((day) => day.minutes > 0).length || 1;
    const previousFrom = dayOffset(-(days * 2 - 1)).getTime();
    const previousSessions = db.studySessions.filter((session) => {
      const time = new Date(session.startedAt).getTime();
      return session.userId === db.currentUserId && time >= previousFrom && time < from;
    });
    const previousMinutes = Math.round(previousSessions.reduce((total, session) => total + session.activeSeconds, 0) / 60);
    const longestSession = sessions.reduce((max, session) => Math.max(max, session.activeSeconds), 0);
    const pausedRatio =
      sessions.reduce((total, session) => total + session.pausedSeconds, 0) / Math.max(1, totalSeconds);

    return {
      range,
      totalMinutes,
      totalSessions: sessions.length,
      averageMinutesPerDay: Math.round(totalMinutes / days),
      targetMinutesPerDay,
      achievementPercent: Math.min(200, Math.round((totalMinutes / (targetMinutesPerDay * days)) * 100)),
      focusScore: Math.max(40, Math.round(100 - pausedRatio * 100)),
      longestSessionMinutes: Math.round(longestSession / 60),
      daily,
      byCourse: aggregateByCourse(sessions, totalMinutes),
      byResourceType: aggregateByResourceType(sessions, totalMinutes),
      byHour: aggregateByHour(sessions),
      byWeekday: aggregateByWeekday(sessions),
      vsPreviousPeriodPercent:
        previousMinutes > 0 ? Math.round(((totalMinutes - previousMinutes) / previousMinutes) * 100) : 0,
      ...(activeDays ? {} : {}),
    };
  },

  async getSessions(filters: StudySessionFilters): Promise<Paginated<StudySessionListItem>> {
    await mockDelay(MOCK_LATENCY.fast);
    let sessions = db.studySessions.filter((session) => session.userId === db.currentUserId);

    if (filters.courseId && filters.courseId !== 'all') {
      sessions = sessions.filter((session) => session.courseId === filters.courseId);
    }
    if (filters.resourceType && filters.resourceType !== 'all') {
      sessions = sessions.filter((session) => session.resourceType === filters.resourceType);
    }
    if (filters.from && filters.from !== 'all') {
      sessions = sessions.filter((session) => session.startedAt.slice(0, 10) >= filters.from!);
    }
    if (filters.to && filters.to !== 'all') {
      sessions = sessions.filter((session) => session.startedAt.slice(0, 10) <= filters.to!);
    }
    if (filters.minMinutes) {
      sessions = sessions.filter((session) => session.activeSeconds / 60 >= filters.minMinutes!);
    }

    const sorted = sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return paginate(sorted.map(toSessionListItem), filters.page ?? 1, filters.pageSize ?? 15);
  },

  async getResumePoints(limit = 6): Promise<ResumePoint[]> {
    await mockDelay(MOCK_LATENCY.fast);
    const points = db.documents
      .filter((document) => (document.userProgressPercent ?? 0) > 0 && (document.userProgressPercent ?? 0) < 100)
      .sort((a, b) => (b.userLastStudiedAt ?? '').localeCompare(a.userLastStudiedAt ?? ''))
      .slice(0, limit)
      .map<ResumePoint>((document) => {
        const isVideo = document.resourceType === 'youtube' || document.resourceType === 'video';
        const totalUnits = isVideo ? (document.durationSeconds ?? 0) : (document.pageCount ?? 0);
        const position = document.userLastPosition ?? 0;
        const remainingUnits = Math.max(0, totalUnits - (isVideo ? position : position));
        return {
          resourceId: document.id,
          resourceType: isVideo ? 'video' : 'document',
          title: document.title,
          courseName: document.courseShortName,
          thumbnailUrl: document.thumbnailUrl,
          position,
          progressPercent: document.userProgressPercent ?? 0,
          lastStudiedAt: document.userLastStudiedAt ?? document.createdAt,
          remainingMinutes: isVideo
            ? Math.max(1, Math.round((remainingUnits / Math.max(1, totalUnits)) * document.estimatedMinutes))
            : Math.max(1, Math.round(((document.pageCount ?? 1) - position) * 3)),
        };
      });
    return points;
  },

  async sendHeartbeat(payload: StudyHeartbeatPayload): Promise<HeartbeatResult> {
    await mockDelay(MOCK_LATENCY.instant);
    const todayKey = today();
    const alreadyToday = db.studySessions.filter((session) => session.startedAt.slice(0, 10) === todayKey);
    const existing = alreadyToday.find((session) => session.id === payload.sessionId);

    const document = db.documents.find((item) => item.id === payload.resourceId);
    const warning =
      payload.segments && payload.segments.length > 0
        ? undefined
        : payload.activeSeconds > 0 && payload.position === 0
          ? 'Không nhận được vị trí xem, thời gian học có thể không được tính đầy đủ.'
          : undefined;

    if (existing) {
      existing.activeSeconds += payload.activeSeconds;
      existing.positionEnd = payload.position;
      existing.xpEarned = Math.round((existing.activeSeconds / 60) * XP_PER_MINUTE_STUDY);
    } else {
      const startedAt = new Date(Date.now() - payload.activeSeconds * 1000).toISOString();
      db.studySessions.push({
        id: payload.sessionId,
        userId: db.currentUserId,
        resourceId: payload.resourceId,
        resourceTitle: document?.title ?? 'Tài liệu',
        resourceType: payload.resourceType,
        courseId: payload.courseId ?? document?.courseId,
        courseName: document?.courseShortName,
        startedAt,
        activeSeconds: payload.activeSeconds,
        pausedSeconds: 0,
        positionStart: payload.position,
        positionEnd: payload.position,
        segments: payload.segments,
        xpEarned: Math.round((payload.activeSeconds / 60) * XP_PER_MINUTE_STUDY),
        device: payload.device,
        completionPercent: document?.userProgressPercent ?? 0,
      });
    }

    if (document) {
      document.userLastStudiedAt = new Date().toISOString();
      if (document.resourceType === 'youtube' || document.resourceType === 'video') {
        document.userLastPosition = payload.position;
      }
    }

    const todayMinutes = Math.round(
      db.studySessions
        .filter((session) => session.userId === db.currentUserId && session.startedAt.slice(0, 10) === todayKey)
        .reduce((total, session) => total + session.activeSeconds, 0) / 60,
    );

    return {
      recorded: true,
      todayMinutes,
      xpEarned: Math.round((payload.activeSeconds / 60) * XP_PER_MINUTE_STUDY),
      warning,
    };
  },

  sendHeartbeatBeacon(payload: StudyHeartbeatPayload): void {
    // Ở chế độ mock, ghi trực tiếp vào bộ nhớ để không mất dữ liệu khi rời trang.
    void mockStudyService.sendHeartbeat(payload);
  },

  sendEndSessionBeacon(payload: { sessionId: string; activeSeconds: number; position: number }): void {
    // Mock: chốt phiên trong bộ nhớ (fire-and-forget giống bản thật).
    void mockStudyService.endSession(payload).catch(() => {});
  },

  async startSession(payload): Promise<StudySession> {
    await mockDelay(MOCK_LATENCY.instant);
    const document = db.documents.find((item) => item.id === payload.resourceId);
    const session: StudySession = {
      id: createId('ses'),
      userId: db.currentUserId,
      resourceId: payload.resourceId,
      resourceTitle: document?.title ?? 'Tài liệu',
      resourceType: payload.resourceType,
      courseId: payload.courseId ?? document?.courseId,
      courseName: document?.courseShortName,
      startedAt: new Date().toISOString(),
      activeSeconds: 0,
      pausedSeconds: 0,
      positionStart: document?.userLastPosition ?? 0,
      positionEnd: document?.userLastPosition ?? 0,
      xpEarned: 0,
      device: 'desktop',
      completionPercent: document?.userProgressPercent ?? 0,
    };
    db.studySessions.push(session);
    return session;
  },

  async endSession(payload): Promise<StudySession> {
    await mockDelay(MOCK_LATENCY.instant);
    const session = db.studySessions.find((item) => item.id === payload.sessionId);
    if (!session) throw AppError.notFound('Không tìm thấy phiên học.');
    session.endedAt = new Date().toISOString();
    session.activeSeconds = Math.max(session.activeSeconds, payload.activeSeconds);
    session.positionEnd = payload.position;
    session.segments = payload.segments;
    session.xpEarned = Math.round((session.activeSeconds / 60) * XP_PER_MINUTE_STUDY);
    return session;
  },

  async saveVideoProgress(input: SaveVideoProgressInput): Promise<ResourceProgress> {
    await mockDelay(MOCK_LATENCY.instant);
    const merged = mergeSegments(input.segments);
    const watched = sumSegments(merged);
    const document = db.documents.find((item) => item.id === input.videoId);
    const duration = document?.durationSeconds ?? 1;
    const coverage = Math.min(100, Math.round((watched / duration) * 100));

    const progress = db.videoProgress.find((item) => item.videoId === input.videoId && item.userId === db.currentUserId);
    if (progress) {
      progress.positionSeconds = input.positionSeconds;
      progress.watchedSeconds = Math.round(watched);
      progress.segments = merged;
      progress.coveragePercent = Math.max(progress.coveragePercent, coverage);
      progress.lastWatchedAt = new Date().toISOString();
    } else {
      db.videoProgress.push({
        videoId: input.videoId,
        userId: db.currentUserId,
        positionSeconds: input.positionSeconds,
        watchedSeconds: Math.round(watched),
        segments: merged,
        coveragePercent: coverage,
        completed: false,
        lastWatchedAt: new Date().toISOString(),
        bookmarks: [],
        durationSeconds: duration,
      });
    }

    if (document) {
      document.userLastPosition = input.positionSeconds;
      document.userProgressPercent = Math.max(document.userProgressPercent ?? 0, coverage);
      document.userLastStudiedAt = new Date().toISOString();
    }

    return {
      resourceId: input.videoId,
      userId: db.currentUserId,
      coveragePercent: coverage,
      position: input.positionSeconds,
      completed: coverage >= 80,
      updatedAt: new Date().toISOString(),
    };
  },

  async saveReadingProgress(input: SaveReadingProgressInput): Promise<ReadingProgressResult> {
    await mockDelay(MOCK_LATENCY.instant);
    const document = db.documents.find((item) => item.id === input.documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');

    const pageCount = Math.max(1, input.pageCount || document.pageCount || 1);
    const page = Math.min(Math.max(1, Math.round(input.page)), pageCount);
    // Ưu tiên phần trăm bao phủ do client tính (số trang đã thực sự mở), không chỉ trang hiện tại.
    const coverage = Math.min(100, Math.max(Math.round((page / pageCount) * 100), Math.round(input.coveragePercent ?? 0)));
    const now = new Date().toISOString();

    const existing = db.readingProgress.find(
      (item) => item.resourceId === input.documentId && item.userId === db.currentUserId,
    );
    if (existing) {
      existing.position = page;
      existing.coveragePercent = Math.max(existing.coveragePercent, coverage);
      existing.updatedAt = now;
    } else {
      db.readingProgress.push({
        resourceId: input.documentId,
        userId: db.currentUserId,
        position: page,
        coveragePercent: coverage,
        completed: coverage >= 100,
        updatedAt: now,
      });
    }

    document.userLastPosition = page;
    document.userProgressPercent = Math.max(document.userProgressPercent ?? 0, coverage);
    document.userLastStudiedAt = now;

    return {
      resourceId: input.documentId,
      userId: db.currentUserId,
      page,
      pageCount,
      coveragePercent: Math.max(existing?.coveragePercent ?? 0, coverage),
      updatedAt: now,
    };
  },

  async markCompleted(resourceId, resourceType): Promise<CompleteResourceResult> {
    await mockDelay(MOCK_LATENCY.fast);
    const document = db.documents.find((item) => item.id === resourceId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');

    if (resourceType === 'video') {
      const progress = db.videoProgress.find((item) => item.videoId === resourceId && item.userId === db.currentUserId);
      if (!progress || progress.coveragePercent < 80) {
        throw new AppError(
          'VALIDATION_ERROR',
          `Bạn cần xem ít nhất 80% thời lượng video để đánh dấu hoàn thành (hiện tại ${progress?.coveragePercent ?? 0}%).`,
          422,
        );
      }
      progress.completed = true;
      progress.completedAt = new Date().toISOString();
    }

    document.userProgressPercent = 100;
    const xp = resourceType === 'video' ? 40 : 30;
    // Luật trao huy hiệu theo tài liệu hoàn thành thuộc mốc 6; mốc 1 chỉ trả XP.
    const badgeUnlocked: string | undefined = undefined;

    return { resourceId, completed: true, xpEarned: xp, badgeUnlocked };
  },

  async exportCsv(filters: StudySessionFilters): Promise<string> {
    const result = await mockStudyService.getSessions({ ...filters, page: 1, pageSize: 5_000 });
    const header = [
      'Ngày',
      'Giờ bắt đầu',
      'Giờ kết thúc',
      'Môn',
      'Tài liệu',
      'Loại',
      'Phút hiệu quả',
      'Hoàn thành (%)',
      'XP',
      'Nghi vấn',
    ];
    const rows = result.items.map((session) => [
      session.startedAt.slice(0, 10),
      session.startedAt.slice(11, 16),
      session.endedAt ? session.endedAt.slice(11, 16) : '',
      session.courseName ?? '',
      session.resourceTitle,
      resourceTypeLabel(session.resourceType),
      String(Math.round(session.activeSeconds / 60)),
      String(session.completionPercent),
      String(session.xpEarned),
      session.suspicious ? 'Có' : 'Không',
    ]);
    return [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
  },

  async getPomodoroSummary(): Promise<PomodoroTodaySummary> {
    await mockDelay(MOCK_LATENCY.fast);
    const todayKey = today();
    const todaySessions = db.studySessions.filter((session) => session.startedAt.slice(0, 10) === todayKey);
    const focusMinutes = Math.round(todaySessions.reduce((total, session) => total + session.activeSeconds, 0) / 60);
    return {
      completedFocusSessions: Math.max(1, Math.round(focusMinutes / 25)),
      focusMinutes,
      targetSessions: 6,
      currentStreakDays: 4,
    };
  },

  async syncOfflineHeartbeats(payloads: StudyHeartbeatPayload[]): Promise<{ synced: number }> {
    let synced = 0;
    for (const payload of payloads) {
      try {
        await mockStudyService.sendHeartbeat(payload);
        synced += 1;
      } catch {
        // dừng lại, giữ các bản ghi còn lại trong hàng đợi
        break;
      }
    }
    return { synced };
  },

  /* ------------------------- Bổ sung C: điểm ghi nhớ ------------------------- */

  async listBookmarks(filters: VideoBookmarkFilters = {}): Promise<VideoBookmarkListItem[]> {
    await mockDelay(MOCK_LATENCY.fast);
    const items = db.videoBookmarks
      .filter((bookmark) => bookmark.userId === db.currentUserId)
      .map<VideoBookmarkListItem>((bookmark) => {
        const document = db.documents.find((item) => item.id === bookmark.videoId);
        return {
          ...bookmark,
          documentTitle: document?.title ?? 'Video',
          courseId: document?.courseId ?? 'unknown',
          courseName: document?.courseName ?? 'Khác',
          courseShortName: document?.courseShortName ?? 'Khác',
          chapterTitle: document?.chapterTitle,
          thumbnailUrl: document?.thumbnailUrl,
          durationSeconds: document?.durationSeconds ?? 0,
          timecode: formatTimecode(bookmark.timeSeconds),
        };
      });

    let filtered = items;
    if (filters.courseId && filters.courseId !== 'all') {
      filtered = filtered.filter((item) => item.courseId === filters.courseId);
    }
    if (filters.videoId && filters.videoId !== 'all') {
      filtered = filtered.filter((item) => item.videoId === filters.videoId);
    }
    if (filters.search?.trim()) {
      const keyword = filters.search;
      filtered = filtered.filter((item) =>
        matchKeyword(`${item.label} ${item.note ?? ''} ${item.documentTitle} ${item.courseName}`, keyword),
      );
    }

    const sortBy = filters.sortBy ?? 'recent';
    return sortItems(
      filtered,
      sortBy === 'time'
        ? (a, b) => a.timeSeconds - b.timeSeconds
        : sortBy === 'title'
          ? (a, b) => a.label.localeCompare(b.label, 'vi')
          : (a, b) => a.createdAt.localeCompare(b.createdAt),
      sortBy === 'recent' ? 'desc' : 'asc',
    );
  },

  async createBookmark(payload: NewVideoBookmarkPayload): Promise<VideoBookmark> {
    await mockDelay(MOCK_LATENCY.instant);
    const document = db.documents.find((item) => item.id === payload.videoId);
    if (!document) throw AppError.notFound('Không tìm thấy video.');
    if (!payload.label.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Vui lòng nhập tiêu đề điểm ghi nhớ.', 422);
    }
    const duration = document.durationSeconds ?? 0;
    const timeSeconds = Math.max(0, Math.min(Math.round(payload.timeSeconds), duration || Math.round(payload.timeSeconds)));

    const bookmark: VideoBookmark = {
      id: createId('bm'),
      videoId: payload.videoId,
      userId: db.currentUserId,
      timeSeconds,
      label: payload.label.trim(),
      note: payload.note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    db.videoBookmarks.push(bookmark);
    const progress = db.videoProgress.find(
      (item) => item.videoId === payload.videoId && item.userId === db.currentUserId,
    );
    if (progress) {
      progress.bookmarks = [...progress.bookmarks.filter((item) => item.id !== bookmark.id), bookmark].sort(
        (a, b) => a.timeSeconds - b.timeSeconds,
      );
    } else {
      db.videoProgress.push({
        videoId: payload.videoId,
        userId: db.currentUserId,
        positionSeconds: timeSeconds,
        watchedSeconds: 0,
        coveragePercent: 0,
        segments: [],
        completed: false,
        lastWatchedAt: new Date().toISOString(),
        bookmarks: [bookmark],
        durationSeconds: duration,
      });
    }
    return bookmark;
  },

  async updateBookmark(bookmarkId: string, payload: UpdateVideoBookmarkPayload): Promise<VideoBookmark> {
    await mockDelay(MOCK_LATENCY.instant);
    const bookmark = db.videoBookmarks.find((item) => item.id === bookmarkId && item.userId === db.currentUserId);
    if (!bookmark) throw AppError.notFound('Không tìm thấy điểm ghi nhớ.');

    if (payload.label !== undefined) {
      if (!payload.label.trim()) {
        throw new AppError('VALIDATION_ERROR', 'Tiêu đề điểm ghi nhớ không được để trống.', 422);
      }
      bookmark.label = payload.label.trim();
    }
    if (payload.note !== undefined) bookmark.note = payload.note.trim() || undefined;
    if (payload.timeSeconds !== undefined) bookmark.timeSeconds = Math.max(0, Math.round(payload.timeSeconds));

    const progress = db.videoProgress.find((item) => item.videoId === bookmark.videoId && item.userId === db.currentUserId);
    if (progress) {
      progress.bookmarks = progress.bookmarks
        .map((item) => (item.id === bookmark.id ? bookmark : item))
        .sort((a, b) => a.timeSeconds - b.timeSeconds);
    }
    return bookmark;
  },

  async removeBookmark(bookmarkId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    const index = db.videoBookmarks.findIndex((item) => item.id === bookmarkId && item.userId === db.currentUserId);
    if (index === -1) throw AppError.notFound('Không tìm thấy điểm ghi nhớ.');
    const [removed] = db.videoBookmarks.splice(index, 1);
    if (!removed) return;
    const progress = db.videoProgress.find((item) => item.videoId === removed.videoId && item.userId === db.currentUserId);
    if (progress) progress.bookmarks = progress.bookmarks.filter((item) => item.id !== bookmarkId);
  },
};

/** Xuất các hàm thuần để viết unit test (mục 7 yêu cầu test logic gộp segments) */
export const studyInternals = { mergeSegments, sumSegments, groupByDay, aggregateByCourse, aggregateByResourceType };
