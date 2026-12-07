'use client';

import { CheckCircle2, Circle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/common/icon';
import { RouteLink } from '@/components/common/route-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { DashboardGoalItem, TodayGoals } from '@/types';

const ACCENT: Record<DashboardGoalItem['accent'], string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-warning-foreground',
  info: 'bg-info/10 text-info',
  violet: 'bg-violet/10 text-violet',
};

/** Danh sách mục tiêu học tập trong ngày kèm tiến độ từng mục. */
export function TodayGoalsCard({ goals }: { goals: TodayGoals }) {
  const t = useTranslations('dashboard.todayGoals');

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <span className="text-xs text-muted-foreground">
          {t('progress', { done: goals.completedCount, total: goals.totalCount })}
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={goals.percent} className="h-1.5" aria-label={t('title')} />

        <ul className="space-y-3">
          {goals.items.map((item) => {
            const percent = item.target > 0 ? Math.min(100, Math.round((item.current / item.target) * 100)) : 0;
            const content = (
              <div className="flex items-center gap-3">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', ACCENT[item.accent])}>
                  <Icon name={item.icon} className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn('truncate text-sm font-medium', item.completed && 'text-muted-foreground line-through')}>
                      {item.label}
                    </p>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {item.current}/{item.target} {item.unit}
                    </span>
                  </div>
                  <Progress value={percent} className="mt-1.5 h-1.5" />
                </div>
                {item.completed ? (
                  <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
              </div>
            );

            return (
              <li key={item.id}>
                {item.href ? (
                  <RouteLink href={item.href} className="group block rounded-xl p-2 transition-colors hover:bg-accent/60">
                    {content}
                  </RouteLink>
                ) : (
                  <div className="group block rounded-xl p-2 transition-colors hover:bg-accent/60">
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
