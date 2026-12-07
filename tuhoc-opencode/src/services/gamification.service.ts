import { env } from '@/lib/env';
import { http } from './http-client';
import { mockGamificationService } from './mock/gamification.mock';
import type {
  ActivityHeatmap,
  BadgeCollection,
  Leaderboard,
  LeaderboardScope,
  LevelDefinition,
  QuestBoard,
  RewardsSummary,
  StreakInfo,
  UserProgress,
} from '@/types';

export interface ClaimQuestResult {
  questId: string;
  xpEarned: number;
  quotaEarned: number;
  newLevel?: number;
}

export interface XpLedgerEntryItem {
  id: string;
  eventType: string;
  eventKey: string;
  refId?: string | null;
  points: number;
  reason: string;
  createdAt: string;
}

export interface XpLedgerPage {
  items: XpLedgerEntryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface GamificationService {
  getRewards(): Promise<RewardsSummary>;
  getProgress(): Promise<UserProgress>;
  getStreak(): Promise<StreakInfo>;
  getBadges(): Promise<BadgeCollection>;
  getQuests(): Promise<QuestBoard>;
  claimQuest(questId: string): Promise<ClaimQuestResult>;
  getLeaderboard(scope: LeaderboardScope, period: Leaderboard['period']): Promise<Leaderboard>;
  /** Bật/tắt ẩn danh của CÙNG MỌI NGƯỜI trong bảng xếp hạng (mốc 6, quyền riêng tư) */
  setLeaderboardAnonymous(anonymous: boolean): Promise<void>;
  getHeatmap(): Promise<ActivityHeatmap>;
  getLevels(): Promise<LevelDefinition[]>;
  getLedger(params?: { eventType?: string; search?: string; page?: number; pageSize?: number }): Promise<XpLedgerPage>;
}

export const httpGamificationService: GamificationService = {
  getRewards: () => http.get<RewardsSummary>('/gamification/rewards/me'),
  getProgress: () => http.get<UserProgress>('/gamification/progress/me'),
  getStreak: () => http.get<StreakInfo>('/gamification/streak/me'),
  getBadges: () => http.get<BadgeCollection>('/gamification/badges/me'),
  getQuests: () => http.get<QuestBoard>('/gamification/quests/me'),
  claimQuest: (questId) => http.post<ClaimQuestResult>(`/gamification/quests/${questId}/claim`),
  getLeaderboard: (scope, period) => http.get<Leaderboard>('/gamification/leaderboard', { query: { scope, period } }),
  setLeaderboardAnonymous: (anonymous) => http.put<void>('/gamification/leaderboard/anonymous', { isAnonymous: anonymous }),
  getHeatmap: () => http.get<ActivityHeatmap>('/gamification/heatmap/me'),
  getLevels: () => http.get<LevelDefinition[]>('/gamification/levels'),
  getLedger: (params) => http.get<XpLedgerPage>('/gamification/ledger', { query: params }),
};

export const gamificationService: GamificationService = env.useMock
  ? mockGamificationService
  : httpGamificationService;

export { mockGamificationService };
