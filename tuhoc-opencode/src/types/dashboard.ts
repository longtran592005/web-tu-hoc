import type { AiSuggestion } from './ai';
import type { ActivityHeatmap, QuestBoard, StreakInfo, UserProgress } from './gamification';
import type { DeadlineSummary, DashboardGoalItem } from './tools';
import type { DueFlashcardSummary } from './flashcard';
import type { CourseProgressSummary } from './course';
import type { DailyStudyStat, ResumePoint, StudyTimeStats } from './study';
import type { RoadmapProgressSummary } from './roadmap';
import type { ID, ISODateString } from './common';

export interface DashboardGreeting {
  userId: ID;
  fullName: string;
  avatarUrl?: string;
  /** Lời chào theo thời điểm trong ngày, ví dụ "Chào buổi sáng" */
  greetingKey: 'morning' | 'afternoon' | 'evening' | 'night';
  subtext: string;
  studyMinutesToday: number;
  targetMinutesToday: number;
  remainingMinutesToday: number;
}

export interface TodayGoals {
  items: DashboardGoalItem[];
  completedCount: number;
  totalCount: number;
  percent: number;
}

export interface DashboardSummary {
  greeting: DashboardGreeting;
  progress: UserProgress;
  streak: StreakInfo;
  todayGoals: TodayGoals;
  questBoard: QuestBoard;
  continueLearning: ResumePoint[];
  dueFlashcards: DueFlashcardSummary;
  deadlines: DeadlineSummary;
  roadmap?: RoadmapProgressSummary;
  courseProgress: CourseProgressSummary[];
  studyStats: StudyTimeStats;
  weeklyStats: DailyStudyStat[];
  heatmap: ActivityHeatmap;
  /** Gợi ý dựa trên dữ liệu có sẵn - KHÔNG gọi AI khi tải trang */
  aiSuggestions: AiSuggestion[];
  unreadNotifications: number;
  recentAchievement?: {
    badgeName: string;
    badgeIcon: string;
    earnedAt: ISODateString;
  };
  /** Nhắc nhở tiết kiệm AI: số lượt đã tiết kiệm tuần này */
  aiSavingTip: {
    savedTokensThisWeek: number;
    savedUsdThisWeek: number;
    cacheHitRate: number;
    message: string;
  };
}

export interface WeeklyStudyComparison {
  thisWeekMinutes: number;
  lastWeekMinutes: number;
  changePercent: number;
  bestDay: { date: string; minutes: number };
  worstDay: { date: string; minutes: number };
  targetAchievementPercent: number;
  vsClassAveragePercent: number;
}
