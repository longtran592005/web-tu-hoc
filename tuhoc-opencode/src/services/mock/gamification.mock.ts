import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { AppError } from '@/lib/errors';
import type { ActivityHeatmap, BadgeCollection, Leaderboard, LeaderboardScope, LevelDefinition, QuestBoard, RewardsSummary, StreakInfo, UserProgress, XpAntiAbuseRule } from '@/types';
import type { ClaimQuestResult, GamificationService, XpLedgerPage } from '../gamification.service';
import { XP_RULES } from '@/lib/constants';
import { XP_SOURCE_LABELS } from './gamification-store';
import {
  buildBadges,
  buildHeatmap,
  buildLeaderboard,
  buildLevels,
  buildProgress,
  buildQuests,
  buildStreak,
  claimableQuestRewards,
  claimQuest,
  gamificationStateOf,
  processPendingEvents,
  setLeaderboardAnonymous,
} from './gamification-store';

/**
 * Bản mock của **trò chơi hoá** (mốc 6, mục 1).
 *
 * Khác mốc 1 (dữ liệu tĩnh): mọi con số giờ đây **tính từ sự kiện học tập**.
 * Mỗi lần đọc `getRewards/getProgress/getStreak/getQuests/getBadges` đều:
 *   1. tiêu thụ các sự kiện `processed: false` (cộng XP một lần, idempotent),
 *   2. trả kết quả hợp nhất — nhờ vậy sau một hành động học bất kỳ, XP,
 *      streak, nhiệm vụ và huy hiệu đều cập nhật ngay khi mở lại trang.
 */

function consumeNow(): void {
  processPendingEvents(new Date());
}

export const mockGamificationService: GamificationService = {
  async getRewards(): Promise<RewardsSummary> {
    await mockDelay(MOCK_LATENCY.normal);
    consumeNow();
    const antiAbuseRules: XpAntiAbuseRule[] = Object.values(XP_RULES)
      .filter((rule) => rule.enabled)
      .map((rule) => ({
        id: rule.id,
        name: XP_SOURCE_LABELS[rule.id] ?? rule.id,
        description: rule.unit === 'minute' ? `Tối đa ${rule.dailyCapUnits} phút/ngày` : `Tối đa ${rule.dailyCapUnits} lần/ngày`,
        dailyCapMinutes: rule.unit === 'minute' ? rule.dailyCapUnits : 0,
        minimumEffectiveMinutes: rule.minEffectiveMinutes,
        enabled: rule.enabled,
      }));
    const now = new Date();
    return {
      progress: buildProgress(now),
      streak: buildStreak(now),
      questBoard: buildQuests(now),
      badgeCollection: buildBadges(now),
      leaderboard: buildLeaderboard('class', 'week', now),
      recentXpEvents: gamificationStateOf().recentXpEvents,
      antiAbuseRules,
    };
  },

  async getProgress(): Promise<UserProgress> {
    await mockDelay(MOCK_LATENCY.fast);
    consumeNow();
    return buildProgress(new Date());
  },

  async getStreak(): Promise<StreakInfo> {
    await mockDelay(MOCK_LATENCY.fast);
    consumeNow();
    return buildStreak(new Date());
  },

  async getBadges(): Promise<BadgeCollection> {
    await mockDelay(MOCK_LATENCY.normal);
    consumeNow();
    return buildBadges(new Date());
  },

  async getQuests(): Promise<QuestBoard> {
    await mockDelay(MOCK_LATENCY.fast);
    consumeNow();
    return buildQuests(new Date());
  },

  async claimQuest(questId: string): Promise<ClaimQuestResult> {
    await mockDelay(MOCK_LATENCY.fast);
    if (! questId?.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Thiếu id nhiệm vụ.', 422);
    }
    return claimQuest(questId, new Date());
  },

  async getLeaderboard(scope: LeaderboardScope, period: Leaderboard['period']): Promise<Leaderboard> {
    await mockDelay(MOCK_LATENCY.fast);
    consumeNow();
    return buildLeaderboard(scope, period, new Date());
  },

  async setLeaderboardAnonymous(anonymous: boolean): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    setLeaderboardAnonymous(anonymous);
  },

  async getHeatmap(): Promise<ActivityHeatmap> {
    await mockDelay(MOCK_LATENCY.fast);
    consumeNow();
    return buildHeatmap();
  },

  async getLevels(): Promise<LevelDefinition[]> {
    await mockDelay(MOCK_LATENCY.instant);
    return buildLevels();
  },

  async getLedger(params?: { eventType?: string; search?: string; page?: number; pageSize?: number }): Promise<XpLedgerPage> {
    await mockDelay(MOCK_LATENCY.instant);
    return {
      items: [],
      total: 0,
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
      totalPages: 1,
    };
  },
};

/** Phần thưởng nhiệm vụ còn nhận được (Dashboard "nhiệm vụ hôm nay") */
export function claimableRewardsNow() {
  return claimableQuestRewards(new Date());
}

