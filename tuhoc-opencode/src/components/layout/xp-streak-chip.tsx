'use client';

import { useQuery } from '@tanstack/react-query';
import { Flame, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { gamificationService } from '@/services';
import { useHeaderStats } from '@/hooks/use-header-stats';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Nhãn XP + cấp độ + streak. Ưu tiên nguồn thật `/me/header-stats`, fallback `getRewards` (mock/test).
 */
export function XpStreakChip() {
  const t = useTranslations('dashboard.stats');
  const headerStats = useHeaderStats();
  const { data, isLoading } = useQuery({
    queryKey: ['gamification', 'rewards'],
    queryFn: () => gamificationService.getRewards(),
    staleTime: QUERY_STALE_TIME.medium,
  });

  if (headerStats.isLoading && isLoading) return <Skeleton className="h-8 w-28 rounded-full" />;

  const hs = headerStats.data;
  if (hs && hs.showGamification === false) return null;

  const progress = {
    level: hs?.level ?? data?.progress?.level ?? 1,
    levelName: hs?.levelName ?? data?.progress?.levelName ?? 'Khởi đầu',
    xp: hs?.xp ?? data?.progress?.xp ?? 0,
    nextLevelXp: hs?.nextLevelXp ?? (data?.progress as { nextLevelXp?: number } | undefined)?.nextLevelXp ?? 100,
    xpToNextLevel: hs?.xpToNextLevel ?? Math.max(0, ((data?.progress as { nextLevelXp?: number } | undefined)?.nextLevelXp ?? 100) - (data?.progress?.xp ?? 0)),
  };
  const streak = {
    current: hs?.streak ?? data?.streak?.current ?? 0,
    todayMinutes: hs?.todayStudyMinutes ?? data?.streak?.todayMinutes ?? 0,
  };

  return (
    <div className="flex items-center gap-1.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet/30 bg-violet/10 px-2.5 py-1 text-xs font-medium text-violet">
            <Star className="size-3.5 fill-current" aria-hidden="true" />
            <span className="tabular-nums">{t('level', { level: progress.level })}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p className="font-medium">{progress.levelName}</p>
          <p className="text-xs">{formatNumber(progress.xp)} XP (còn {formatNumber(progress.xpToNextLevel)} XP lên cấp)</p>
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-2.5 py-1 text-xs font-medium text-warning-foreground">
            <Flame className="size-3.5" aria-hidden="true" />
            <span className="tabular-nums">{streak.current}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">{t('streak', { days: streak.current })}</p>
          <p className="text-xs text-muted-foreground">{t('studyMinutes', { minutes: streak.todayMinutes })}</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
