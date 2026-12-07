import { QUEST_TEMPLATES } from './constants';
import { vnDateKey } from './vn-date';
import type { Quest, QuestBoard, QuestPeriod } from '@/types';

/**
 * **Nhiệm vụ ngày/tuần** (mốc 6, mục 1).
 *
 * Nhiệm vụ được **sinh theo luật** từ trạng thái học thật (thẻ đến hạn, bài code gợi ý,
 * phút học hôm nay, …) — không phải AI, không tốn lượt AI. Mỗi nhiệm vụ chỉ nhận thưởng
 * **một lần** (theo `claimedIds`), nên "claim" lặp lại sẽ bị từ chối.
 */

/** Các chỉ số đầu vào để sinh nhiệm vụ */
export interface QuestMetrics {
  dueCardsReviewed: number;
  codeAttemptsToday: number;
  studyMinutesToday: number;
  quizAnsweredToday: number;
  codeSolvedThisWeek: number;
  cardsReviewedThisWeek: number;
  forumAnswersThisWeek: number;
  studyMinutesThisWeek: number;
}

export interface QuestBuildOptions {
  now?: Date;
  /** Các id nhiệm vụ đã nhận thưởng (id = `${template.id}:${dayKey}`) */
  claimedIds?: Iterable<string>;
  /** Thêm các id đã hoàn thành nhưng chưa nhận (dùng cho dữ liệu mẫu) */
  completedIds?: Iterable<string>;
}

/** Khoá tuần theo ISO (ví dụ `2026-W43`) */
export function isoWeekKey(date: Date = new Date()): string {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  /* Chuyển tới thứ 5 (ISO: tuần bắt đầu thứ 2) */
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Hình dáo một mẫu nhiệm vụ (đọc từ `QUEST_TEMPLATES`) */
interface QuestTemplateEntry {
  id: string;
  metric: keyof QuestMetrics;
  target: number;
  unit: string;
  xpReward: number;
  quotaReward: number;
}

function toQuest(
  template: QuestTemplateEntry,
  period: QuestPeriod,
  key: string,
  metrics: QuestMetrics,
  claimed: Set<string>,
  completed: Set<string>,
  now: Date,
): Quest {
  const current = metrics[template.metric];
  const done = current >= template.target || completed.has(key);
  return {
    id: key,
    period,
    title: template.id,
    description: '',
    icon: '',
    target: template.target,
    current: Math.min(current, template.target),
    unit: template.unit,
    xpReward: template.xpReward,
    quotaReward: template.quotaReward,
    completed: done,
    claimed: claimed.has(key),
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  };
}

/** Sinh bảng nhiệm vụ ngày + tuần từ trạng thái học */
export function buildQuestBoard(metrics: QuestMetrics, options: QuestBuildOptions = {}): QuestBoard {
  const now = options.now ?? new Date();
  const dayKey = vnDateKey(now);
  const weekKey = isoWeekKey(now);
  const claimed = new Set(options.claimedIds ?? []);
  const completed = new Set(options.completedIds ?? []);

  const daily = QUEST_TEMPLATES.daily.map((template) =>
    toQuest(template, 'daily', `${template.id}:${dayKey}`, metrics, claimed, completed, now),
  );
  const weekly = QUEST_TEMPLATES.weekly.map((template) =>
    toQuest(template, 'weekly', `${template.id}:${weekKey}`, metrics, claimed, completed, now),
  );

  return {
    daily,
    weekly,
    dailyCompleted: daily.filter((quest) => quest.completed).length,
    dailyTotal: daily.length,
    weeklyCompleted: weekly.filter((quest) => quest.completed).length,
    weeklyTotal: weekly.length,
    streakDays: 0,
  };
}

/** Nhiệm vụ có thể nhận thưởng ngay không (hoàn thành và chưa nhận) */
export function claimableQuest(quest: Quest): boolean {
  return quest.completed && !quest.claimed;
}

/** Tổng XP/quota thưởng của một bảng nhiệm vụ (dùng cho thẻ Dashboard) */
export function questRewards(board: QuestBoard): { xp: number; quota: number; remaining: number } {
  const quests = [...board.daily, ...board.weekly];
  const earned = quests.filter((quest) => quest.claimed).reduce((sum, quest) => sum + quest.xpReward, 0);
  const quota = quests.filter((quest) => quest.claimed).reduce((sum, quest) => sum + quest.quotaReward, 0);
  const remaining = quests.filter((quest) => quest.completed && !quest.claimed).length;
  return { xp: earned, quota, remaining };
}
