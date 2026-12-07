'use client';

import { CalendarClock, CheckCircle2, Flag, Route, TriangleAlert } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { SupportedLocale } from '@/lib/constants';
import { formatDateLong } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/common/empty-state';
import { RouteLink } from '@/components/common/route-link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { RoadmapProgressSummary } from '@/types';

/** Tóm tắt lộ trình học tập đang hoạt động: tiến độ, giai đoạn, việc tiếp theo. */
export function RoadmapProgressCard({ roadmap }: { roadmap?: RoadmapProgressSummary }) {
  const t = useTranslations('dashboard.roadmap');
  const locale = useLocale() as SupportedLocale;

  if (!roadmap) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="text-base">{t('title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState title={t('empty')} icon={<Route className="size-5" />} className="border-0 bg-transparent py-6" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">{t('title')}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {roadmap.title} · {roadmap.goalLabel}
          </p>
        </div>
        <Badge
          variant="outline"
          className={cn(
            'shrink-0 rounded-md',
            roadmap.onTrack ? 'border-success/30 bg-success/10 text-success' : 'border-warning/40 bg-warning/15 text-warning-foreground',
          )}
        >
          {roadmap.onTrack ? (
            <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
          ) : (
            <TriangleAlert className="mr-1 size-3" aria-hidden="true" />
          )}
          {roadmap.onTrack ? t('onTrack') : t('behind', { count: roadmap.behindByItems })}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{t('progress', { percent: roadmap.progressPercent })}</span>
            <span className="tabular-nums text-muted-foreground">
              {roadmap.completedItems}/{roadmap.totalItems}
            </span>
          </div>
          <Progress value={roadmap.progressPercent} className="h-2" />
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/30 p-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
            <Flag className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t('currentMilestone')}</p>
            <p className="truncate text-sm font-medium">{roadmap.currentMilestoneTitle}</p>
            <p className="text-xs text-muted-foreground">
              {roadmap.currentMilestoneIndex}/{roadmap.totalMilestones}
            </p>
          </div>
        </div>

        {roadmap.nextItem ? (
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t('nextItem')}</p>
            <RouteLink
              href="/roadmap"
              className="block rounded-xl border border-transparent p-2 transition-colors hover:border-border hover:bg-accent/50"
            >
              <p className="truncate text-sm font-medium">{roadmap.nextItem.title}</p>
              <p className="truncate text-xs text-muted-foreground">{roadmap.nextItem.reason}</p>
            </RouteLink>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="text-muted-foreground">{t('weeklyGoal', { minutes: roadmap.weeklyMinutes })}</p>
            <p className="font-medium">{t('studyThisWeek', { minutes: roadmap.studyMinutesThisWeek })}</p>
          </div>
          <div className="space-y-0.5">
            <p className="flex items-center gap-1 text-muted-foreground">
              <CalendarClock className="size-3.5" aria-hidden="true" />
              {t('estimatedFinishLabel')}
            </p>
            <p className="font-medium">{formatDateLong(roadmap.estimatedFinishDate, locale)}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
