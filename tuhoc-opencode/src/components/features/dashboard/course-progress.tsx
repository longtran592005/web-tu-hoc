'use client';

import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatScore } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/common/empty-state';
import { RouteLink } from '@/components/common/route-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { CourseProgressSummary } from '@/types';

const TREND_ICON = { up: TrendingUp, down: TrendingDown, stable: Minus } as const;
const TREND_CLASS = {
  up: 'text-success',
  down: 'text-destructive',
  stable: 'text-muted-foreground',
} as const;

/** Tiến độ từng môn học đang theo học. */
export function CourseProgressCard({ items }: { items: CourseProgressSummary[] }) {
  const t = useTranslations('dashboard.courseProgress');

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-base">{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState title={t('title')} className="border-0 bg-transparent py-6" />
        ) : (
          <ul className="space-y-3">
            {items.map((course) => {
              const trend = course.trend && course.trend in TREND_ICON ? course.trend : 'stable';
              const TrendIcon = TREND_ICON[trend] ?? Minus;
              const docsDone = course.documentsCompleted ?? (course as any).completedLessons ?? 0;
              const docsTotal = course.documentsTotal ?? (course as any).totalLessons ?? 0;
              return (
                <li key={course.courseId}>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: course.colorHex }} aria-hidden="true" />
                      <RouteLink href="/library" className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary">
                        {course.courseName}
                      </RouteLink>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {t('score', { score: formatScore(course.currentScore) })}
                      </span>
                      <TrendIcon className={cn('size-3.5 shrink-0', TREND_CLASS[trend] ?? TREND_CLASS.stable)} aria-hidden="true" />
                    </div>
                    <Progress value={course.progressPercent} className="h-1.5" />
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{t('documents', { done: docsDone, total: docsTotal })}</span>
                      <span className="tabular-nums">{Math.round(course.progressPercent)}%</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
