'use client';

import { Clock, Flame, Star, Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatNumber } from '@/lib/format';
import { StatCard } from '@/components/common/stat-card';
import type { Leaderboard, StreakInfo, StudyTimeStats, UserProgress } from '@/types';

/** Bốn chỉ số nổi bật: thời gian học, XP/cấp độ, chuỗi ngày học, huy hiệu & thứ hạng. */
export function StatsOverview({
  studyStats,
  progress,
  streak,
  badges,
  leaderboard,
}: {
  studyStats: StudyTimeStats;
  progress: UserProgress;
  streak: StreakInfo;
  badges: { earned: number; total: number };
  leaderboard?: Leaderboard;
}) {
  const t = useTranslations('dashboard.stats');
  const minMinutes = Math.round(studyStats?.totalMinutes ?? 0);
  const change = studyStats?.vsPreviousPeriodPercent ?? 0;
  const targetPerDay = studyStats?.targetMinutesPerDay ?? 60;
  const streakCompat = streak as StreakInfo & { currentStreak?: number; longestStreak?: number };
  const currentStreak = streak?.current ?? streakCompat?.currentStreak ?? 0;
  const longestStreak = streak?.longest ?? streakCompat?.longestStreak ?? 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label={t('totalStudyTime')}
        value={t('minutesValue', { minutes: minMinutes })}
        icon={<Clock className="size-5" aria-hidden="true" />}
        accent="primary"
        trend={change !== 0 ? { value: `${change > 0 ? '+' : ''}${change}%`, positive: change > 0 } : undefined}
        hint={t('targetHint', { minutes: targetPerDay })}
      />
      <StatCard
        label={t('xp')}
        value={formatNumber(progress.xp)}
        icon={<Star className="size-5 fill-current" aria-hidden="true" />}
        accent="violet"
        trend={{ value: `+${formatNumber(progress.weekXp)}`, positive: true }}
        hint={t('level', { level: progress.level })}
        href="/achievements"
      />
      <StatCard
        label={t('streak', { days: currentStreak })}
        value={`${currentStreak} 🔥`}
        icon={<Flame className="size-5" aria-hidden="true" />}
        accent="warning"
        hint={t('longestStreak', { days: longestStreak })}
        href="/achievements"
      />
      <StatCard
        label={t('badges', { count: badges.earned })}
        value={`${badges.earned}/${badges.total}`}
        icon={<Trophy className="size-5" aria-hidden="true" />}
        accent="info"
        hint={leaderboard ? t('rank', { rank: leaderboard.currentUserEntry?.rank ?? 0 }) : undefined}
        href="/achievements"
      />
    </div>
  );
}
