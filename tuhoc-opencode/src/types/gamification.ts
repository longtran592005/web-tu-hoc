import type { DateString, ID, ISODateString } from './common';

export type XpSource =
  | 'study-video'
  | 'study-document'
  | 'flashcard-review'
  | 'quiz-pass'
  | 'quiz-perfect'
  | 'code-solved'
  | 'essay-submitted'
  | 'roadmap-item'
  | 'daily-quest'
  | 'weekly-quest'
  | 'streak-bonus'
  | 'community-answer-accepted'
  | 'document-contribution'
  | 'placement-test';

export interface XpEvent {
  id: ID;
  userId: ID;
  source: XpSource;
  label: string;
  amount: number;
  /** Chỉ tính XP khi đủ thời gian học hiệu quả (chống lạm dụng) */
  validatedByStudyTime: boolean;
  metadata?: Record<string, string | number | boolean>;
  /** Đã được Móc 6 tiêu thụ để cộng XP chưa (chống cộng lặp) */
  processed?: boolean;
  createdAt: ISODateString;
}

export interface LevelDefinition {
  level: number;
  name: string;
  minXp: number;
  maxXp: number;
  icon: string;
  colorHex: string;
  perks: string[];
}

export interface UserProgress {
  userId: ID;
  xp: number;
  level: number;
  levelName: string;
  xpInLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  totalStudyMinutes: number;
  todayXp: number;
  weekXp: number;
  xpHistory: Array<{ date: DateString; xp: number }>;
}

export type BadgeRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type BadgeCategory = 'study' | 'streak' | 'social' | 'mastery' | 'challenge' | 'contribution';

export interface Badge {
  id: ID;
  code: string;
  name: string;
  description: string;
  icon: string;
  rarity: BadgeRarity;
  category: BadgeCategory;
  /** Điều kiện để đạt (mô tả bằng lời) */
  requirement: string;
  xpReward: number;
  /** Phần thưởng thêm lượt AI */
  quotaReward: number;
  totalEarnedBy: number;
}

export interface UserBadge {
  badge: Badge;
  earnedAt: ISODateString;
  progressPercent: number;
  isEarned: boolean;
  /** Tiến độ hiện tại / mục tiêu */
  current: number;
  target: number;
}

/** Chỉ số dùng để đo tiến độ một huy hiệu */
export type BadgeMetric =
  | 'studyDays'
  | 'streak'
  | 'totalMinutes'
  | 'cardsReviewed'
  | 'codeSolved'
  | 'quizPassed'
  | 'perfectScores'
  | 'essaysGraded'
  | 'forumAccepted'
  | 'forumVerified'
  | 'contributionsApproved'
  | 'leaderboardRank'
  | 'level'
  | 'questsCompleted'
  | 'pomodoroSessions'
  | 'notesCreated';

/**
 * **Định nghĩa huy hiệu** (mốc 6, mục 1).
 *
 * `metric` + `target` cho phép `lib/badges.ts` tính tiến độ bằng hàm thuần
 * từ một "túi chỉ số" — không hard-code trong UI.
 */
export interface BadgeDefinition {
  code: string;
  nameKey: string;
  descriptionKey: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
  metric: BadgeMetric;
  target: number;
  icon: string;
  /** Phần thưởng thêm lượt AI khi đạt huy hiệu (không khai báo = 0) */
  quotaReward?: number;
}

export interface BadgeCollection {
  earned: UserBadge[];
  inProgress: UserBadge[];
  locked: UserBadge[];
  totalEarned: number;
  totalBadges: number;
  recentEarned?: UserBadge;
}

export type QuestPeriod = 'daily' | 'weekly';

export interface Quest {
  id: ID;
  period: QuestPeriod;
  title: string;
  description: string;
  icon: string;
  target: number;
  current: number;
  unit: string;
  xpReward: number;
  quotaReward: number;
  completed: boolean;
  claimed: boolean;
  expiresAt: ISODateString;
}

export interface QuestBoard {
  daily: Quest[];
  weekly: Quest[];
  dailyCompleted: number;
  dailyTotal: number;
  weeklyCompleted: number;
  weeklyTotal: number;
  streakDays: number;
}

export interface StreakInfo {
  current: number;
  longest: number;
  lastStudyDate: DateString | null;
  studiedToday: boolean;
  todayMinutes: number;
  todayTargetMinutes: number;
  /** Số giờ còn lại trước khi mất streak */
  hoursUntilLose: number;
  /** Ngày trong tuần đã học (7 phần tử, thứ 2 -> chủ nhật) */
  weekMap: Array<{ date: DateString; studied: boolean; minutes: number }>;
  atRisk: boolean;
  freezeAvailable: number;
}

export type LeaderboardScope = 'class' | 'cohort' | 'course' | 'weekly' | 'friends';

export interface LeaderboardEntry {
  userId: ID;
  rank: number;
  fullName: string;
  avatarUrl?: string;
  className: string;
  xp: number;
  studyMinutes: number;
  streakDays: number;
  badges: number;
  level: number;
  isCurrentUser: boolean;
  /** Backend thật trả `isMe` thay vì `isCurrentUser` (DATA-1: chuẩn hoá ở UI) */
  isMe?: boolean;
  anonymous: boolean;
}

export interface Leaderboard {
  scope: LeaderboardScope;
  period: 'week' | 'month' | 'semester' | 'all-time';
  entries: LeaderboardEntry[];
  currentUserEntry?: LeaderboardEntry;
  /** Lựa chọn ẩn danh HIỆN TẠI của người xem (UI đọc để hiển thị công tắc) */
  myAnonymous?: boolean;
  updatedAt: ISODateString;
}

export interface LevelUpEvent {
  previousLevel: number;
  newLevel: number;
  levelName: string;
  xpGained: number;
  badgesEarned: Badge[];
  quotaBonus: number;
}

export interface ActivityHeatmapCell {
  date: DateString;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
  xp: number;
}

export interface ActivityHeatmap {
  cells: ActivityHeatmapCell[];
  totalActiveDays: number;
  currentStreak: number;
  longestStreak: number;
  maxMinutes: number;
}

export interface XpAntiAbuseRule {
  id: ID;
  name: string;
  description: string;
  /** Ví dụ: chỉ cộng XP cho tối đa 240 phút/ngày */
  dailyCapMinutes: number;
  minimumEffectiveMinutes: number;
  enabled: boolean;
}

export interface RewardsSummary {
  progress: UserProgress;
  streak: StreakInfo;
  questBoard: QuestBoard;
  badgeCollection: BadgeCollection;
  leaderboard: Leaderboard;
  recentXpEvents: XpEvent[];
  antiAbuseRules: XpAntiAbuseRule[];
}

/* ============================ MỐC 6 — TRÒ CHƠI HOÁ (bổ sung) ============================ */

/**
 * **Quy tắc XP cho một nguồn hoạt động** (mốc 6, mục 1).
 *
 * Mọi nguồn XP phải khai báo đầy đủ các "van chống lạm dụng" ở đây để
 * `lib/xp.ts` tính thuần và có unit test — không hard-code trong UI.
 */
export interface XpRule {
  /** Khoá trùng với `XpSource` */
  id: XpSource;
  /** XP cho mỗi đơn vị */
  xpPerUnit: number;
  /** Đơn vị tính: phút học hiệu quả | một mục | một sự kiện | % điểm */
  unit: 'minute' | 'item' | 'event' | 'percentage';
  /** Trần XP trong **một ngày** (ranh giới giờ Việt Nam) */
  dailyCapXp: number;
  /** Trần số đơn vị trong một ngày */
  dailyCapUnits: number;
  /** Phải có ít nhất bao nhiêu phút học hiệu quả trong ngày mới bắt đầu cộng */
  minEffectiveMinutes: number;
  /** Cùng một đối tượng (cùng `metadata.itemId`) trong ngày chỉ được tính một lần */
  uniquePerItemPerDay: boolean;
  /** Cùng một đối tượng chỉ được tính **một lần tổng cộng** (ví dụ bài code đạt) */
  uniquePerItemTotal: boolean;
  /** Chỉ cộng khi ngày đó có thời gian học hiệu quả đủ ngưỡng */
  requireEffectiveStudyTime: boolean;
  /** Ưu tiên khi nhiều nguồn cùng lúc (cao hơn = thắng, tránh cộng đôi) */
  priority: number;
  enabled: boolean;
}

/** Kết quả tính XP cho một tập sự kiện (đã chống lạm dụng) */
export interface XpComputation {
  totalXp: number;
  bySource: Array<{ source: XpSource; xp: number; capped: boolean; skipped: number }>;
  /** Sự kiện bị bỏ qua vì trùng/lạm trần (để hiển thị cho người dùng) */
  skippedEventIds: ID[];
  /** Sự kiện đã chuyển sang `processed: true` */
  processedEventIds: ID[];
  /** Mốc lên cấp trong lần cộng này */
  levelUps: Array<{ fromLevel: number; toLevel: number; atXp: number }>;
}

/** Bí danh ngắn cho phần hiển thị */
export type Streak = StreakInfo;
export type LevelInfo = LevelDefinition;
/** Tiến độ một huy hiệu: `earnedAt` chỉ có khi đã đạt */
export type BadgeProgress = Omit<UserBadge, 'earnedAt'> & { earnedAt?: ISODateString };
export type QuestProgress = Quest & { claimedAt?: ISODateString };
