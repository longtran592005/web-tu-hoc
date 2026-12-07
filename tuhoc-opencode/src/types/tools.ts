import type { DateString, ID, ISODateString } from './common';

/* ============================ GHI CHÚ ============================ */

export type NoteTargetType = 'document' | 'video' | 'quiz' | 'code' | 'flashcard' | 'general';

export interface Note {
  id: ID;
  userId: ID;
  title: string;
  /** Nội dung Markdown */
  content: string;
  targetType: NoteTargetType;
  targetId?: ID;
  targetTitle?: string;
  courseId?: ID;
  courseName?: string;
  /** Vị trí gắn ghi chú: số trang (PDF) hoặc giây (video) */
  position?: number;
  positionLabel?: string;
  highlightedText?: string;
  tags: string[];
  color: 'yellow' | 'green' | 'blue' | 'pink' | 'violet';
  pinned: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  wordCount: number;
}

export interface NoteFilters {
  targetType?: NoteTargetType | 'all';
  courseId?: ID | 'all';
  tag?: string | 'all';
  search?: string;
  sortBy?: 'recent' | 'title' | 'course';
}

export interface CreateNotePayload {
  title: string;
  content: string;
  targetType: NoteTargetType;
  targetId?: ID;
  courseId?: ID;
  position?: number;
  positionLabel?: string;
  highlightedText?: string;
  tags: string[];
  color: Note['color'];
}

export interface Highlight {
  id: ID;
  documentId: ID;
  userId: ID;
  pageNumber: number;
  text: string;
  color: Note['color'];
  noteId?: ID;
  createdAt: ISODateString;
}

/* ============================ LỊCH HỌC & DEADLINE ============================ */

export type CalendarEventType =
  | 'deadline'
  | 'exam'
  | 'class'
  | 'group-session'
  | 'study-plan'
  | 'personal'
  | 'reminder';

export interface CalendarEvent {
  id: ID;
  title: string;
  description?: string;
  type: CalendarEventType;
  startAt: ISODateString;
  endAt: ISODateString;
  allDay: boolean;
  courseId?: ID;
  courseName?: string;
  colorHex: string;
  location?: string;
  /** Gắn với tài liệu/bài tập cụ thể */
  resourceId?: ID;
  resourceType?: 'document' | 'quiz' | 'code' | 'essay' | 'flashcard';
  reminderMinutes: number[];
  completed: boolean;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  /** Số ngày còn lại tới hạn (âm nếu đã quá hạn) */
  daysLeft?: number;
  createdBy: 'user' | 'teacher' | 'system';
}

export interface CalendarFilters {
  view: 'month' | 'week' | 'list';
  from: DateString;
  to: DateString;
  types?: CalendarEventType[];
  courseId?: ID | 'all';
}

export interface CreateEventPayload {
  title: string;
  description?: string;
  type: CalendarEventType;
  startAt: ISODateString;
  endAt: ISODateString;
  allDay: boolean;
  courseId?: ID;
  resourceId?: ID;
  resourceType?: CalendarEvent['resourceType'];
  location?: string;
  reminderMinutes: number[];
  priority: CalendarEvent['priority'];
}

export interface DeadlineSummary {
  today: CalendarEvent[];
  tomorrow: CalendarEvent[];
  thisWeek: CalendarEvent[];
  overdue: CalendarEvent[];
  urgent: CalendarEvent[];
  totalUpcoming: number;
}

/* ============================ TÌM KIẾM TOÀN CỤC ============================ */

export type SearchEntityType =
  | 'document'
  | 'video'
  | 'flashcard'
  | 'code-problem'
  | 'forum'
  | 'note'
  | 'course'
  | 'quiz'
  | 'group';

export interface GlobalSearchResult {
  id: ID;
  entityType: SearchEntityType;
  title: string;
  subtitle: string;
  snippet: string;
  href: string;
  icon: string;
  score: number;
  matchType: 'keyword' | 'semantic' | 'title' | 'recent';
  meta?: Record<string, string | number>;
  /** Đánh dấu tài liệu chính thống */
  isOfficial?: boolean;
}

export interface GlobalSearchResponse {
  results: GlobalSearchResult[];
  grouped: Array<{ entityType: SearchEntityType; label: string; items: GlobalSearchResult[] }>;
  total: number;
  tookMs: number;
  mode: 'keyword' | 'semantic';
  /** Gợi ý tìm kiếm dựa trên lịch sử */
  suggestions: string[];
  /** Tài liệu gợi ý mở nhanh */
  quickLinks: Array<{ label: string; href: string }>;
}

export interface SearchHistoryItem {
  id: ID;
  query: string;
  mode: 'keyword' | 'semantic';
  searchedAt: ISODateString;
  resultCount: number;
}

/* ============================ THÔNG BÁO ============================ */

export type NotificationType =
  | 'deadline'
  | 'streak'
  | 'badge'
  | 'quest'
  | 'ai-answer'
  | 'teacher-reply'
  | 'forum-reply'
  | 'group-activity'
  | 'contribution-review'
  | 'document-update'
  | 'quota'
  | 'system'
  | 'achievement';

export type NotificationPriority = 'low' | 'normal' | 'high';

export interface AppNotification {
  id: ID;
  userId: ID;
  type: NotificationType;
  title: string;
  body: string;
  href?: string;
  read: boolean;
  priority: NotificationPriority;
  /** Bấm vào sẽ mở đúng nội dung (tài liệu/trang/thời điểm video) */
  deepLink?: {
    documentId?: ID;
    pageNumber?: number;
    timeSeconds?: number;
    conversationId?: ID;
    courseId?: ID;
  };
  actor?: { id: ID; fullName: string; avatarUrl?: string };
  createdAt: ISODateString;
  readAt?: ISODateString;
  actions?: Array<{ label: string; href: string; variant: 'default' | 'outline' }>;
}

export interface NotificationSummary {
  unread: number;
  byType: Array<{ type: NotificationType; count: number }>;
  latest: AppNotification[];
}

export interface NotificationPreferences {
  userId: ID;
  channels: {
    inApp: boolean;
    email: boolean;
    browserPush: boolean;
  };
  rules: Array<{ type: NotificationType; enabled: boolean; quietHours: boolean }>;
  quietHours: { from: string; to: string; enabled: boolean };
  dailyDigest: boolean;
  reminderMinutesBefore: number;
}

/* ============================ CÔNG CỤ KHÁC ============================ */

export interface OfflineQueueItem {
  id: ID;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  payload: unknown;
  createdAt: ISODateString;
  attempts: number;
  lastError?: string;
}

export interface AppSettings {
  locale: 'vi' | 'en';
  theme: 'light' | 'dark' | 'system';
  reducedMotion: boolean;
  sidebarCollapsed: boolean;
  fontScale: 'sm' | 'md' | 'lg';
  emailNotifications: boolean;
  autoPlayNextVideo: boolean;
  transcriptLanguage: 'vi' | 'en' | 'original';
  videoDefaultQuality: 'auto' | '720p' | '1080p';
  playbackRate: number;
  pomodoro: {
    focusMinutes: number;
    breakMinutes: number;
    longBreakMinutes: number;
    sessionsBeforeLongBreak: number;
  };
  study: {
    dailyTargetMinutes: number;
    weeklyTargetMinutes: number;
    idleTimeoutMinutes: number;
    completionThreshold: number;
    trackOnlyWhenFocused: boolean;
  };
  ai: {
    defaultMode: 'rag' | 'socratic' | 'code-explain' | 'career-advice';
    defaultScope: 'all' | 'school-only' | 'personal-only';
    preferCached: boolean;
    showOriginBadges: boolean;
    /** Hiệu ứng gõ từng token khi AI trả lời (tắt theo cài đặt giảm chuyển động) */
    streamResponses: boolean;
    /** Giới hạn ký tự của ô hỏi AI */
    inputLimit: number;
    /** Gợi ý FAQ/cache/diễn đàn trong khi gõ (không tốn lượt) */
    suggestBeforeSend: boolean;
    /** Khi thiếu ngữ cảnh, gợi ý dùng kênh miễn phí trước khi gọi model */
    preferFreeChannels: boolean;
  };
}

export interface OnboardingStep {
  id: ID;
  title: string;
  description: string;
  completed: boolean;
  href: string;
  order: number;
}

export interface DashboardGoalItem {
  id: ID;
  label: string;
  current: number;
  target: number;
  unit: string;
  icon: string;
  href: string;
  completed: boolean;
  accent: 'primary' | 'success' | 'warning' | 'info' | 'violet';
}

/* ============================ MỐC 6 — BỔ SUNG ============================ */

/** Liên kết từ một ghi chú tới nguồn học (mở đúng vị trí khi bấm) */
export interface NoteLink {
  id: ID;
  noteId: ID;
  /** `document | video | quiz | code | flashcard` */
  targetType: NoteTargetType;
  targetId?: ID;
  targetTitle?: string;
  /** Trang (PDF) hoặc giây (video) */
  position?: number;
  /** Đường dẫn đầy đủ kèm tham số vị trí */
  href: string;
  createdAt: ISODateString;
}

/** Cài đặt Pomodoro của người dùng — xem `PomodoroSettings` trong `types/study.ts` (Mốc 1) */

/** Tổng kết Pomodoro trong một khoảng thời gian */
export interface PomodoroSummary {
  sessionsToday: number;
  focusMinutesToday: number;
  sessionsThisWeek: number;
  focusMinutesThisWeek: number;
  averageFocusMinutes: number;
  bestDay: DateString | null;
  byDay: Array<{ date: DateString; sessions: number; minutes: number }>;
}

/** Bí danh: kết quả tìm kiếm = một kết quả toàn cục */
export type SearchResult = GlobalSearchResult;

/** Hạng mục lệnh nhanh trong tìm kiếm toàn cục */
export interface SearchCommand {
  id: ID;
  label: string;
  description: string;
  href: string;
  keywords: string[];
  roles: Array<'student' | 'teacher' | 'admin'>;
}
