'use client';

import { ArrowRight, Flame, Play, Route, Sparkles, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RouteLink } from '@/components/common/route-link';
import { buttonVariants } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { DashboardGreeting, StreakInfo, UserProgress } from '@/types';

/**
 * Khối chào mừng đầu trang tổng quan: lời chào theo thời điểm, tiến độ mục tiêu
 * hôm nay, chuỗi ngày học, cấp độ và các hành động nhanh.
 */
export function DashboardHero({
  greeting,
  progress,
  streak,
}: {
  greeting: DashboardGreeting;
  progress: UserProgress;
  streak: StreakInfo;
}) {
  const t = useTranslations('dashboard');

  const targetPercent =
    greeting.targetMinutesToday > 0
      ? Math.min(100, Math.round((greeting.studyMinutesToday / greeting.targetMinutesToday) * 100))
      : 0;

  const displayName = greeting?.fullName ? greeting.fullName.trim().split(/\s+/).slice(-1)[0] : '';
  const streakCompat = streak as StreakInfo & { currentStreak?: number; longestStreak?: number };
  const currentStreak = streak?.current ?? streakCompat?.currentStreak ?? 0;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-background to-violet/10 p-5 shadow-soft sm:p-7">
      <div className="surface-grid pointer-events-none absolute inset-0 opacity-[0.35]" aria-hidden="true" />

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-primary">
              {t(`greeting.${greeting.greetingKey}`)}{displayName ? `, ${displayName}` : ''} 👋
            </p>
            <p className="max-w-xl text-sm text-muted-foreground">{greeting.subtext}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Chip
              icon={<Star className="size-3.5 fill-current" aria-hidden="true" />}
              className="border-violet/30 bg-violet/10 text-violet"
            >
              {t('stats.level', { level: progress.level })} · {formatNumber(progress.xp)} XP
            </Chip>
            <Chip
              icon={<Flame className="size-3.5" aria-hidden="true" />}
              className={cn(
                'border-warning/40 bg-warning/15 text-warning-foreground',
                streak.atRisk && 'animate-pulse',
              )}
            >
              {t('stats.streak', { days: currentStreak })}
            </Chip>
            <Chip icon={<Sparkles className="size-3.5" aria-hidden="true" />} className="border-primary/30 bg-primary/10 text-primary">
              {progress.levelName}
            </Chip>
          </div>

          <div className="max-w-md space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t('todayGoals.progress', { done: greeting.studyMinutesToday, total: greeting.targetMinutesToday })}</span>
              <span className="font-medium text-foreground">{targetPercent}%</span>
            </div>
            <Progress value={targetPercent} className="h-2" aria-label={t('todayGoals.title')} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <RouteLink href="/library" className={buttonVariants()}>
            <Play className="size-4" aria-hidden="true" />
            {t('hero.continueStudy')}
          </RouteLink>
          <RouteLink href="/roadmap" className={buttonVariants({ variant: 'outline' })}>
            <Route className="size-4" aria-hidden="true" />
            {t('hero.viewRoadmap')}
          </RouteLink>
          <RouteLink href="/advisor" className={buttonVariants({ variant: 'ghost' })}>
            <Sparkles className="size-4" aria-hidden="true" />
            {t('hero.openAi')}
            <ArrowRight className="size-4" aria-hidden="true" />
          </RouteLink>
        </div>
      </div>
    </section>
  );
}

function Chip({ icon, children, className }: { icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', className)}>
      {icon}
      {children}
    </span>
  );
}
