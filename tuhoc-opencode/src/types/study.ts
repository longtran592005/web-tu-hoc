import type { DateString, ID, ISODateString } from './common';

/** Nguồn phát video */
export type VideoSource = 'youtube' | 'file';

/** Chương của video (mốc thời gian) */
export interface VideoChapter {
  id: ID;
  videoId: ID;
  index: number;
  title: string;
  summary?: string;
  startSeconds: number;
  endSeconds: number;
  keyPoints: string[];
}

/** Một dòng transcript có mốc thời gian, bấm để tua */
export interface TranscriptSegment {
  id: ID;
  videoId: ID;
  startSeconds: number;
  endSeconds: number;
  text: string;
  /** Đã được dịch sang tiếng Việt (nếu có) */
  translatedText?: string;
  speaker?: string;
}

export interface VideoBookmark {
  id: ID;
  videoId: ID;
  userId: ID;
  timeSeconds: number;
  label: string;
  note?: string;
  createdAt: ISODateString;
}

/** Dữ liệu tạo một điểm ghi nhớ mới */
export interface NewVideoBookmarkPayload {
  videoId: ID;
  timeSeconds: number;
  label: string;
  note?: string;
}

/** Dữ liệu cập nhật điểm ghi nhớ (tiêu đề/ghi chú) */
export interface UpdateVideoBookmarkPayload {
  label?: string;
  note?: string;
  timeSeconds?: number;
}

/** Bộ lọc danh sách điểm ghi nhớ (trang /bookmarks) */
export interface VideoBookmarkFilters {
  courseId?: ID | 'all';
  videoId?: ID | 'all';
  search?: string;
  sortBy?: 'recent' | 'time' | 'title';
}

/**
 * Điểm ghi nhớ kèm ngữ cảnh hiển thị (tên video, môn, chương).
 * Backend tổng hợp sẵn để trang /bookmarks không phải gọi từng video một.
 */
export interface VideoBookmarkListItem extends VideoBookmark {
  documentTitle: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterTitle?: string;
  thumbnailUrl?: string;
  durationSeconds: number;
  /** Thời điểm ghi nhớ đã định dạng sẵn, ví dụ "10:40" */
  timecode: string;
}

/** Điểm ghi nhớ đã nhóm theo môn học (dùng cho trang /bookmarks) */
export interface VideoBookmarkGroup {
  courseId: ID;
  courseName: string;
  courseShortName: string;
  colorHex: string;
  items: VideoBookmarkListItem[];
}

/** Ghi chú gắn với thời điểm trong video */
export interface VideoTimestampNote {
  id: ID;
  videoId: ID;
  userId: ID;
  timeSeconds: number;
  content: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/** Kết quả phát hiện ý chính ở mốc thời gian (sinh sẵn, không gọi AI) */
export interface VideoAiInsight {
  id: ID;
  videoId: ID;
  timeSeconds: number;
  timeLabel: string;
  title: string;
  content: string;
  kind: 'key-point' | 'question' | 'summary' | 'term';
}

export interface VideoFaq {
  id: ID;
  videoId: ID;
  question: string;
  answer: string;
  timeSeconds?: number;
  askCount: number;
}

export interface VideoPlayerSettings {
  playbackRate: number;
  volume: number;
  muted: boolean;
  quality?: string;
  subtitlesEnabled: boolean;
  translatedSubtitles: boolean;
  theaterMode: boolean;
}

/** Khoảng [start, end] đã xem thực tế (giây), dùng tính % phủ */
export interface WatchSegment {
  start: number;
  end: number;
}

/** Tiến độ xem video của một người dùng */
export interface VideoProgress {
  videoId: ID;
  userId: ID;
  positionSeconds: number;
  watchedSeconds: number;
  coveragePercent: number;
  segments: WatchSegment[];
  completed: boolean;
  completedAt?: ISODateString;
  lastWatchedAt: ISODateString;
  bookmarks: VideoBookmark[];
  durationSeconds: number;
}

export interface SaveProgressPayload {
  videoId: ID;
  positionSeconds: number;
  watchedSeconds: number;
  segments: WatchSegment[];
  coveragePercent: number;
}

/** Trạng thái phiên học đang chạy (nối với useStudyTracker) */
export type StudySessionState = 'idle' | 'active' | 'paused' | 'idle-warning' | 'blocked';

export type StudyPauseReason =
  | 'user'
  | 'idle'
  | 'hidden-tab'
  | 'window-blur'
  | 'video-paused'
  | 'no-interaction'
  | 'other-tab-active'
  | 'offline'
  | 'session-ended';

/** Nhịp tim gửi lên server mỗi 15 giây */
export interface StudyHeartbeatPayload {
  eventId?: ID;
  sessionId: ID;
  resourceId: ID;
  resourceType: 'document' | 'video' | 'quiz' | 'flashcard' | 'code' | 'essay' | 'other';
  activeSeconds: number;
  position: number;
  segments?: WatchSegment[];
  occurredAt: ISODateString;
  courseId?: ID;
  device: 'desktop' | 'tablet' | 'mobile';
}

export interface StudySession {
  id: ID;
  userId: ID;
  resourceId: ID;
  resourceTitle: string;
  resourceType: StudyHeartbeatPayload['resourceType'];
  courseId?: ID;
  courseName?: string;
  startedAt: ISODateString;
  endedAt?: ISODateString;
  /** Thời gian học hiệu quả (giây) - đã trừ khoảng nghỉ và khoảng không tương tác */
  activeSeconds: number;
  pausedSeconds: number;
  positionStart: number;
  positionEnd: number;
  segments?: WatchSegment[];
  xpEarned: number;
  device: StudyHeartbeatPayload['device'];
  completionPercent: number;
}

export interface DailyStudyStat {
  date: DateString;
  minutes: number;
  targetMinutes: number;
  sessions: number;
  xp: number;
  documentsRead: number;
  videosWatched: number;
  flashcardsReviewed: number;
}

export interface CourseStudyStat {
  courseId: ID;
  courseName: string;
  shortName: string;
  colorHex: string;
  minutes: number;
  percentage: number;
  progressPercent: number;
  lastStudiedAt?: ISODateString;
}

export interface ResourceTypeStudyStat {
  resourceType: StudyHeartbeatPayload['resourceType'];
  minutes: number;
  percentage: number;
}

export interface HourlyStudyStat {
  hour: number;
  minutes: number;
}

export interface WeekdayStudyStat {
  weekday: number;
  label: string;
  minutes: number;
}

export interface StudyTimeStats {
  range: '7d' | '30d' | '90d' | 'semester';
  totalMinutes: number;
  totalSessions: number;
  averageMinutesPerDay: number;
  targetMinutesPerDay: number;
  achievementPercent: number;
  focusScore: number;
  longestSessionMinutes: number;
  daily: DailyStudyStat[];
  byCourse: CourseStudyStat[];
  byResourceType: ResourceTypeStudyStat[];
  byHour: HourlyStudyStat[];
  byWeekday: WeekdayStudyStat[];
  vsPreviousPeriodPercent: number;
}

export interface StudySessionListItem extends StudySession {
  /** Có phải phiên học bị tạm dừng nhiều lần (nghi ngờ gian lận) */
  suspicious: boolean;
}

export interface StudySessionFilters {
  from?: DateString | 'all';
  to?: DateString | 'all';
  courseId?: ID | 'all';
  resourceType?: StudyHeartbeatPayload['resourceType'] | 'all';
  minMinutes?: number;
  page?: number;
  pageSize?: number;
}

export interface ResumePoint {
  resourceId: ID;
  resourceType: StudyHeartbeatPayload['resourceType'];
  title: string;
  courseName: string;
  thumbnailUrl?: string;
  position: number;
  progressPercent: number;
  lastStudiedAt: ISODateString;
  remainingMinutes: number;
}

export interface StudyReportCsvRow {
  date: string;
  course: string;
  resource: string;
  resourceType: string;
  startTime: string;
  endTime: string;
  effectiveMinutes: string;
  completionPercent: string;
  xp: string;
}

export interface AntiCheatFlags {
  tabSwitchCount: number;
  idleEvents: number;
  seekCount: number;
  playbackRateAbuse: number;
  multipleTabDetected: boolean;
  suspicious: boolean;
  reasons: string[];
}

export interface ResourceProgress {
  resourceId: ID;
  userId: ID;
  coveragePercent: number;
  position: number;
  completed: boolean;
  updatedAt: ISODateString;
}

export interface PomodoroSettings {
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
  soundEnabled: boolean;
}

export interface PomodoroSession {
  id: ID;
  userId: ID;
  courseId?: ID;
  taskLabel: string;
  mode: 'focus' | 'break' | 'long-break';
  startedAt: ISODateString;
  endedAt?: ISODateString;
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  countedStudySeconds: number;
  /** ————— Mốc 6 bổ sung ————— */
  /** Số lần tạm dừng trong phiên */
  pauseCount?: number;
  /** Mục tiêu gắn với phiên (tài liệu/bài code/khái niệm) */
  goalType?: 'document' | 'video' | 'code' | 'concept' | 'quiz';
  goalId?: ID;
  goalTitle?: string;
  /** Có bị trùng với hoạt động học khác đang ghi cùng lúc không (để loại trừ XP/thời gian) */
  excludedFromStudyTime?: boolean;
}

export interface PomodoroTodaySummary {
  completedFocusSessions: number;
  focusMinutes: number;
  targetSessions: number;
  currentStreakDays: number;
}
