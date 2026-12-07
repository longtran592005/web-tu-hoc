import { BADGE_CATALOG } from './constants';
import type {
  Badge,
  BadgeCollection,
  BadgeDefinition,
  BadgeMetric,
  BadgeProgress,
  ISODateString,
  UserBadge,
} from '@/types';

/**
 * **Huy hiệu** (mốc 6, mục 1).
 *
 * Mỗi huy hiệu khai báo `metric` + `target` trong `BADGE_CATALOG`; hàm thuần ở đây
 * tính tiến độ từ một "túi chỉ số" (`BadgeStats`) — không hard-code trong UI.
 * Có 24 huy hiệu (≥ 20 theo yêu cầu) phủ streak, giờ học, bài code, ôn thẻ, đóng góp
 * diễn đàn, nhiệm vụ, Pomodoro và ghi chú.
 */

/** Túi chỉ số dùng để đo tiến độ huy hiệu */
export type BadgeStats = Record<BadgeMetric, number>;

/** Túi chỉ số rỗng (mọi chỉ số = 0) */
export function emptyBadgeStats(): BadgeStats {
  return {
    studyDays: 0,
    streak: 0,
    totalMinutes: 0,
    cardsReviewed: 0,
    codeSolved: 0,
    quizPassed: 0,
    perfectScores: 0,
    essaysGraded: 0,
    forumAccepted: 0,
    forumVerified: 0,
    contributionsApproved: 0,
    leaderboardRank: Number.POSITIVE_INFINITY,
    level: 1,
    questsCompleted: 0,
    pomodoroSessions: 0,
    notesCreated: 0,
  };
}

/** Giá trị thô của một chỉ số (rank càng nhỏ càng tốt) */
export function badgeMetricValue(stats: BadgeStats, metric: BadgeMetric): number {
  return stats[metric] ?? 0;
}

/** Một huy hiệu đạt khi `current >= target`; riêng `leaderboardRank` thì `current <= target` */
export function isBadgeEarned(definition: BadgeDefinition, stats: BadgeStats): boolean {
  const value = badgeMetricValue(stats, definition.metric);
  if (definition.metric === 'leaderboardRank') return value <= definition.target;
  return value >= definition.target;
}

/** Tiến độ 0-100 của một huy hiệu */
export function badgePercent(definition: BadgeDefinition, stats: BadgeStats): number {
  if (definition.target <= 0) return 100;
  const value = badgeMetricValue(stats, definition.metric);
  if (definition.metric === 'leaderboardRank') {
    if (value === Number.POSITIVE_INFINITY) return 0;
    if (isBadgeEarned(definition, stats)) return 100;
    /* rank càng nhỏ càng điểm cao: rank đủ nghĩa là 100% */
    return Math.max(0, Math.min(100, Math.round(((definition.target + 1 - value) / definition.target) * 100)));
  }
  return Math.max(0, Math.min(100, Math.round((value / definition.target) * 100)));
}

/** Đóng gói một huy hiệu thành `UserBadge` (kèm tiến độ và thời điểm đạt) */
export function badgeProgress(
  definition: BadgeDefinition,
  stats: BadgeStats,
  now: ISODateString = new Date().toISOString(),
  earnedAt?: ISODateString,
): BadgeProgress {
  const current = Math.round(badgeMetricValue(stats, definition.metric));
  return {
    badge: badgeOf(definition),
    earnedAt: earnedAt ?? (isBadgeEarned(definition, stats) ? now : undefined),
    progressPercent: badgePercent(definition, stats),
    isEarned: isBadgeEarned(definition, stats),
    current: definition.metric === 'leaderboardRank' && !Number.isFinite(current) ? 0 : current,
    target: definition.target,
  };
}

/** Bản đồ huy hiệu hiển thị (nạp tên/mô tả theo ngôn ngữ ở tầng UI) */
export function badgeOf(definition: BadgeDefinition): Badge {
  return {
    id: `badge_${definition.code}`,
    code: definition.code,
    name: definition.nameKey,
    description: definition.descriptionKey,
    icon: definition.icon,
    rarity: definition.rarity,
    category: definition.category,
    requirement: definition.descriptionKey,
    xpReward: 0,
    quotaReward: definition.quotaReward ?? 0,
    totalEarnedBy: 0,
  };
}

/**
 * Đánh giá toàn bộ huy hiệu: trả về bộ sưu tập gồm đã đạt / đang tiến triển / chưa mở.
 * `earnedCodes` cho phép giữ nguyên thời điểm đạt đã lưu trước đó.
 */
export function evaluateBadges(
  stats: BadgeStats,
  options: { now?: ISODateString; definitions?: BadgeDefinition[]; earnedCodes?: Iterable<string> } = {},
): BadgeCollection {
  const now = options.now ?? new Date().toISOString();
  const definitions = options.definitions ?? BADGE_CATALOG;
  const earnedCodes = new Set(options.earnedCodes ?? []);

  const earned: UserBadge[] = [];
  const inProgress: UserBadge[] = [];
  const locked: UserBadge[] = [];

  for (const definition of definitions) {
    const progress = badgeProgress(definition, stats, now, earnedCodes.has(definition.code) ? now : undefined);
    const entry: UserBadge = { ...progress, earnedAt: progress.earnedAt ?? now };
    if (progress.isEarned) earned.push(entry);
    else if (progress.progressPercent > 0) inProgress.push(entry);
    else locked.push(entry);
  }

  const sortByEarnedAt = (a: UserBadge, b: UserBadge) => b.earnedAt.localeCompare(a.earnedAt);
  earned.sort(sortByEarnedAt);

  return {
    earned,
    inProgress: inProgress.sort((a, b) => b.progressPercent - a.progressPercent),
    locked,
    totalEarned: earned.length,
    totalBadges: definitions.length,
    recentEarned: earned[0],
  };
}

/** Các huy hiệu **mới** đạt so với danh sách đã biết (dùng để bắn thông báo/chúc mừng) */
export function newlyEarnedBadges(
  stats: BadgeStats,
  alreadyEarned: Iterable<string>,
  options: { now?: ISODateString; definitions?: BadgeDefinition[] } = {},
): UserBadge[] {
  const known = new Set(alreadyEarned);
  return evaluateBadges(stats, options).earned.filter((item) => !known.has(item.badge.code));
}
