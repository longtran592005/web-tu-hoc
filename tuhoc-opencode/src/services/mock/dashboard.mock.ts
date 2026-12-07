import { db } from './db';
import { MOCK_LATENCY, dayOffset, mockDelay, startOfDay, toDateKey } from './mock-utils';
import { ensureLearningHydrated, recomputeAllDeckStats } from './learning-store';
import { mockStudyService } from './study.mock';
import { mockGamificationService } from './gamification.mock';
import { mockCoursesService } from './courses.mock';
import { mockAiSavingTip, mockAiSuggestions } from './data/ai';
import type { DashboardService } from '../dashboard.service';
import type {
  CalendarEvent,
  DashboardGoalItem,
  DashboardGreeting,
  DashboardSummary,
  DeadlineSummary,
  DueFlashcardSummary,
  LearningPath,
  RoadmapItem,
  RoadmapProgressSummary,
  TodayGoals,
  WeeklyStudyComparison,
} from '@/types';

/* ============================ TIỆN ÍCH DỰNG DỮ LIỆU ============================ */

function greetingKeyFor(hour: number): DashboardGreeting['greetingKey'] {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

/** Thẻ đến hạn ôn dựa trên bộ thẻ và trạng thái SM-2 */
function buildDueFlashcards(): DueFlashcardSummary {
  // Bộ thẻ thuộc mốc 4 nên số thẻ tới hạn phải được tính lại từ lịch SM-2 thật.
  ensureLearningHydrated();
  recomputeAllDeckStats();
  const todayKey = toDateKey(new Date());
  const weekKey = toDateKey(dayOffset(7));
  const decks = db.decks;
  const cards = db.flashcards.filter((card) => !card.suspended);

  const dueToday = decks.reduce((total, deck) => total + deck.dueCount, 0);
  const newAvailable = decks.reduce((total, deck) => total + deck.newCount, 0);
  const overdue = cards.filter((card) => card.sm2.dueDate !== null && card.sm2.dueDate < todayKey).length;

  const deckBreakdown = decks
    .filter((deck) => deck.dueCount > 0)
    .sort((a, b) => b.dueCount - a.dueCount)
    .slice(0, 5)
    .map((deck) => ({
      deckId: deck.id,
      deckName: deck.name,
      courseName: deck.courseShortName,
      dueCount: deck.dueCount,
      colorHex: deck.colorHex,
    }));

  return {
    dueToday,
    dueThisWeek: dueToday + newAvailable,
    overdue,
    newAvailable,
    deckBreakdown,
  };
}

/** Tổng hợp deadline đang chờ xử lý */
function buildDeadlines(): DeadlineSummary {
  const now = new Date();
  const startToday = startOfDay(now);
  const endToday = new Date(startToday);
  endToday.setHours(23, 59, 59, 999);
  const startTomorrow = dayOffset(1);
  startTomorrow.setHours(0, 0, 0, 0);
  const endTomorrow = dayOffset(1);
  endTomorrow.setHours(23, 59, 59, 999);
  const endOfWeek = dayOffset(7);
  endOfWeek.setHours(23, 59, 59, 999);

  const within = (event: CalendarEvent, from: Date, to: Date) => {
    const time = new Date(event.startAt).getTime();
    return time >= from.getTime() && time <= to.getTime();
  };

  const pending = db.calendarEvents.filter((event) => !event.completed);
  const byStart = (a: CalendarEvent, b: CalendarEvent) => a.startAt.localeCompare(b.startAt);

  return {
    today: pending.filter((event) => within(event, startToday, endToday)).sort(byStart),
    tomorrow: pending.filter((event) => within(event, startTomorrow, endTomorrow)).sort(byStart),
    thisWeek: pending.filter((event) => within(event, startToday, endOfWeek)).sort(byStart),
    overdue: pending.filter((event) => new Date(event.startAt).getTime() < startToday.getTime()).sort(byStart),
    urgent: pending.filter((event) => event.priority === 'urgent').sort(byStart),
    totalUpcoming: pending.filter((event) => new Date(event.startAt).getTime() >= startToday.getTime()).length,
  };
}

/** Mục tiêu hôm nay dựng từ nhật ký học và thống kê ngày */
function buildTodayGoals(summary: {
  minutes: number;
  targetMinutes: number;
  flashcardsReviewed: number;
  videosWatched: number;
  documentsRead: number;
}): TodayGoals {
  const items: DashboardGoalItem[] = [
    {
      id: 'goal_minutes',
      label: 'Thời gian học hiệu quả',
      current: summary.minutes,
      target: summary.targetMinutes,
      unit: 'phút',
      icon: 'clock',
      href: '/library',
      completed: summary.minutes >= summary.targetMinutes,
      accent: 'primary',
    },
    {
      id: 'goal_flashcards',
      label: 'Ôn flashcard đến hạn',
      current: summary.flashcardsReviewed,
      target: 20,
      unit: 'thẻ',
      icon: 'layers',
      href: '/flashcards',
      completed: summary.flashcardsReviewed >= 20,
      accent: 'violet',
    },
    {
      id: 'goal_video',
      label: 'Hoàn thành một video',
      current: Math.min(summary.videosWatched, 1),
      target: 1,
      unit: 'video',
      icon: 'play-circle',
      href: '/library',
      completed: summary.videosWatched >= 1,
      accent: 'info',
    },
    {
      id: 'goal_document',
      label: 'Đọc một tài liệu',
      current: Math.min(summary.documentsRead, 1),
      target: 1,
      unit: 'tài liệu',
      icon: 'file-text',
      href: '/library',
      completed: summary.documentsRead >= 1,
      accent: 'success',
    },
  ];

  const completedCount = items.filter((item) => item.completed).length;
  return {
    items,
    completedCount,
    totalCount: items.length,
    percent: Math.round((completedCount / items.length) * 100),
  };
}

/** Tóm tắt lộ trình đang hoạt động */
function buildRoadmapSummary(path: LearningPath, studyMinutesThisWeek: number): RoadmapProgressSummary {
  const milestones = [...path.milestones].sort((a, b) => a.index - b.index);
  const currentMilestone =
    milestones.find((milestone) => milestone.status === 'in-progress') ??
    milestones.find((milestone) => milestone.items.some((item) => !item.completed)) ??
    milestones[milestones.length - 1]!;

  const allItems: RoadmapItem[] = milestones.flatMap((milestone) => milestone.items);
  const nextItem =
    currentMilestone.items.find((item) => !item.completed) ??
    allItems.find((item) => !item.completed) ??
    null;

  const remainingMinutes = allItems
    .filter((item) => !item.completed)
    .reduce((total, item) => total + item.estimatedMinutes, 0);
  const weeksRemaining = remainingMinutes / Math.max(1, path.weeklyMinutes);
  const estimatedFinish = dayOffset(Math.max(1, Math.ceil(weeksRemaining * 7)));

  const start = new Date(path.startDate).getTime();
  const end = new Date(path.targetEndDate).getTime();
  const total = Math.max(1, end - start);
  const elapsedRatio = Math.min(1, Math.max(0, (Date.now() - start) / total));
  const expectedPercent = Math.round(elapsedRatio * 100);
  const expectedItems = Math.round((path.totalItems * expectedPercent) / 100);

  return {
    pathId: path.id,
    title: path.title,
    goalLabel: path.goalLabel,
    progressPercent: path.progressPercent,
    completedItems: path.completedItems,
    totalItems: path.totalItems,
    currentMilestoneTitle: currentMilestone.title,
    currentMilestoneIndex: currentMilestone.index,
    totalMilestones: milestones.length,
    nextItem,
    estimatedFinishDate: estimatedFinish.toISOString(),
    onTrack: path.progressPercent >= expectedPercent - 5,
    behindByItems: Math.max(0, expectedItems - path.completedItems),
    studyMinutesThisWeek,
    weeklyMinutes: path.weeklyMinutes,
  };
}

/**
 * Thẻ "tiến độ lộ trình" trên trang chủ.
 *
 * Mốc 4 quản lý lộ trình trong `db.learningPaths` (khác `db.activePath` cũ của mốc 1),
 * nên phải ưu tiên lộ trình đang hoạt động thật để thẻ này khớp với trang `/roadmap`.
 */
function buildRoadmapCard(studyMinutesThisWeek: number): RoadmapProgressSummary | undefined {
  ensureLearningHydrated();
  const path =
    db.learningPaths.find((item) => item.status === 'active') ??
    db.activePath ??
    db.learningPaths[0];
  return path ? buildRoadmapSummary(path, studyMinutesThisWeek) : undefined;
}

/* ============================ SERVICE ============================ */

export const mockDashboardService: DashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    // Gọi song song các module con để trang chủ chỉ chờ một lần (khớp hành vi backend tổng hợp)
    const [rewards, studyStats, continueLearning, heatmap, courseProgress] = await Promise.all([
      mockGamificationService.getRewards(),
      mockStudyService.getStats('30d'),
      mockStudyService.getResumePoints(4),
      mockGamificationService.getHeatmap(),
      mockCoursesService.getProgressSummary(),
    ]);

    const user = db.users.find((item) => item.id === db.currentUserId) ?? db.users[0]!;
    const todayStat = studyStats.daily[studyStats.daily.length - 1];
    const weeklyStats = studyStats.daily.slice(-7);
    const studyMinutesThisWeek = weeklyStats.reduce((total, day) => total + day.minutes, 0);

    const targetMinutes = rewards.streak.todayTargetMinutes || user.studentProfile?.dailyStudyTargetMinutes || 90;
    const minutesToday = todayStat?.minutes ?? 0;
    const remaining = Math.max(0, targetMinutes - minutesToday);

    const greeting: DashboardGreeting = {
      userId: user.id,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      greetingKey: greetingKeyFor(new Date().getHours()),
      subtext:
        remaining > 0
          ? `Bạn đã học ${minutesToday}/${targetMinutes} phút hôm nay. Còn ${remaining} phút để chạm mục tiêu.`
          : 'Bạn đã đạt mục tiêu học tập hôm nay. Tuyệt vời!',
      studyMinutesToday: minutesToday,
      targetMinutesToday: targetMinutes,
      remainingMinutesToday: remaining,
    };

    const dueFlashcards = buildDueFlashcards();
    const todayGoals = buildTodayGoals({
      minutes: minutesToday,
      targetMinutes,
      flashcardsReviewed: todayStat?.flashcardsReviewed ?? 0,
      videosWatched: todayStat?.videosWatched ?? 0,
      documentsRead: todayStat?.documentsRead ?? 0,
    });

    const unreadNotifications = db.notifications.filter(
      (notification) => notification.userId === db.currentUserId && !notification.read,
    ).length;

    const recentEarned = rewards.badgeCollection.recentEarned;

    return {
      greeting,
      progress: rewards.progress,
      streak: rewards.streak,
      todayGoals,
      questBoard: rewards.questBoard,
      continueLearning,
      dueFlashcards,
      deadlines: buildDeadlines(),
      roadmap: buildRoadmapCard(studyMinutesThisWeek),
      courseProgress,
      studyStats,
      weeklyStats,
      heatmap,
      aiSuggestions: [...mockAiSuggestions].sort((a, b) => a.priority - b.priority),
      unreadNotifications,
      recentAchievement: recentEarned
        ? {
            badgeName: recentEarned.badge.name,
            badgeIcon: recentEarned.badge.icon,
            earnedAt: recentEarned.earnedAt,
          }
        : undefined,
      aiSavingTip: { ...mockAiSavingTip },
    };
  },

  async getWeeklyComparison(): Promise<WeeklyStudyComparison> {
    await mockDelay(MOCK_LATENCY.fast);
    const stats = await mockStudyService.getStats('30d');
    const thisWeek = stats.daily.slice(-7);
    const lastWeek = stats.daily.slice(-14, -7);
    const sum = (days: typeof thisWeek) => days.reduce((total, day) => total + day.minutes, 0);

    const thisWeekMinutes = sum(thisWeek);
    const lastWeekMinutes = sum(lastWeek);
    const sortedDesc = [...thisWeek].sort((a, b) => b.minutes - a.minutes);
    const sortedAsc = [...thisWeek].sort((a, b) => a.minutes - b.minutes);
    const best = sortedDesc[0];
    const worst = sortedAsc[0];

    return {
      thisWeekMinutes,
      lastWeekMinutes,
      changePercent: lastWeekMinutes > 0 ? Math.round(((thisWeekMinutes - lastWeekMinutes) / lastWeekMinutes) * 100) : 0,
      bestDay: { date: best?.date ?? '', minutes: best?.minutes ?? 0 },
      worstDay: { date: worst?.date ?? '', minutes: worst?.minutes ?? 0 },
      targetAchievementPercent: Math.min(200, Math.round((thisWeekMinutes / (stats.targetMinutesPerDay * 7)) * 100)),
      vsClassAveragePercent: 18,
    };
  },
};
