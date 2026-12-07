import { describe, expect, it } from 'vitest';
import { BADGE_CATALOG } from '@/lib/constants';
import { badgePercent, badgeProgress, emptyBadgeStats, evaluateBadges, isBadgeEarned, newlyEarnedBadges, type BadgeStats } from '@/lib/badges';

describe('badges · danh mục và tiêu chí', () => {
  it('có ít nhất 20 huy hiệu', () => {
    expect(BADGE_CATALOG.length).toBeGreaterThanOrEqual(20);
  });

  it('mỗi huy hiệu có mã duy nhất và tiêu chí đo được', () => {
    const codes = BADGE_CATALOG.map((badge) => badge.code);
    expect(new Set(codes).size).toBe(codes.length);
    BADGE_CATALOG.forEach((badge) => {
      expect(badge.target).toBeGreaterThan(0);
      expect(badge.category).toBeTruthy();
      expect(badge.rarity).toBeTruthy();
    });
  });

  it('huy hiệu "top bảng xếp hạng" đo bằng rank (nhỏ hơn = tốt hơn)', () => {
    const rankBadge = BADGE_CATALOG.find((badge) => badge.metric === 'leaderboardRank')!;
    const stats: BadgeStats = { ...emptyBadgeStats(), leaderboardRank: 2 };
    expect(isBadgeEarned(rankBadge, stats)).toBe(true);
    expect(badgePercent(rankBadge, { ...emptyBadgeStats(), leaderboardRank: 1 })).toBe(100);
    expect(badgePercent(rankBadge, emptyBadgeStats())).toBe(0);
  });

  it('huy hiệu thông thường đo bằng ngưỡng tích luỹ', () => {
    const streakBadge = BADGE_CATALOG.find((badge) => badge.metric === 'streak')!;
    expect(isBadgeEarned(streakBadge, { ...emptyBadgeStats(), streak: 7 })).toBe(true);
    expect(isBadgeEarned(streakBadge, { ...emptyBadgeStats(), streak: 2 })).toBe(false);
    expect(badgePercent(streakBadge, { ...emptyBadgeStats(), streak: 7 })).toBe(100);
  });
});

describe('badges · bộ sưu tập', () => {
  it('chia đúng đã đạt / đang tiến triển / chưa mở', () => {
    const collection = evaluateBadges({ ...emptyBadgeStats(), streak: 5, codeSolved: 1 });
    expect(collection.totalBadges).toBe(BADGE_CATALOG.length);
    expect(collection.totalEarned).toBe(collection.earned.length);
    /* streak 5 ⇒ huy hiệu 3 ngày đạt, 7 ngày đang tiến triển */
    expect(collection.earned.length).toBeGreaterThan(0);
    expect(collection.inProgress.length).toBeGreaterThan(0);
    expect(collection.locked.length).toBeGreaterThan(0);
    expect(collection.earned.length + collection.inProgress.length + collection.locked.length).toBe(
      BADGE_CATALOG.length,
    );
  });

  it('tiến độ ở mức 0 thì không có mốc đạt', () => {
    const collection = evaluateBadges(emptyBadgeStats());
    expect(collection.totalEarned).toBe(0);
    expect(collection.recentEarned).toBeUndefined();
  });

  it('chỉ trả về các huy hiệu MỚI đạt so với danh sách đã biết', () => {
    const stats = { ...emptyBadgeStats(), streak: 10, codeSolved: 5 };
    const fresh = newlyEarnedBadges(stats, []);
    expect(fresh.length).toBeGreaterThan(0);
    const knownCodes = fresh.map((item) => item.badge.code);
    expect(newlyEarnedBadges(stats, knownCodes)).toHaveLength(0);
  });

  it('tiến độ tính tới 100% và không vượt', () => {
    const badge = BADGE_CATALOG.find((item) => item.metric === 'cardsReviewed')!;
    const progress = badgeProgress(badge, { ...emptyBadgeStats(), cardsReviewed: 9999 });
    expect(progress.progressPercent).toBe(100);
    expect(progress.isEarned).toBe(true);
  });
});
