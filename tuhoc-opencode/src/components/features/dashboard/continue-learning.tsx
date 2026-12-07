'use client';

import { ArrowRight, Clock3 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/common/empty-state';
import { Icon } from '@/components/common/icon';
import { RouteLink } from '@/components/common/route-link';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import type { ResumePoint } from '@/types';

const TYPE_ICON: Record<ResumePoint['resourceType'], string> = {
  document: 'file-text',
  video: 'play-circle',
  quiz: 'list-checks',
  flashcard: 'layers',
  code: 'code-2',
  essay: 'file-pen',
  other: 'book-open',
};

/** Danh sách tài liệu đang học dở, cho phép quay lại đúng vị trí đã dừng. */
export function ContinueLearningCard({ items, loading }: { items: ResumePoint[]; loading?: boolean }) {
  const t = useTranslations();

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t('dashboard.continueLearning.title')}</CardTitle>
        <RouteLink href="/library" className="text-xs font-medium text-primary hover:underline">
          {t('common.viewAll')}
        </RouteLink>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="size-12 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title={t('dashboard.continueLearning.empty')}
            icon={<Clock3 className="size-5" />}
            className="border-0 bg-transparent py-6"
          />
        ) : (
          <ul className="space-y-2">
            {items.map((item) => {
              const resType = item.resourceType ?? (item as any).type ?? 'document';
              return (
                <li key={item.resourceId}>
                  <div className="flex items-center gap-3 rounded-xl border border-transparent p-2 transition-colors hover:border-border hover:bg-accent/50">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Icon name={TYPE_ICON[resType] ?? 'file-text'} className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="truncate text-sm font-medium">{item.title}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="truncate">{item.courseName || (item as any).courseShortName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{t(`study.resourceType.${resType}`)}</span>
                      </div>
                      <Progress value={item.progressPercent} className="h-1" />
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        {t('dashboard.continueLearning.remaining', { minutes: Math.round(item.remainingMinutes ?? 0) })}
                      </span>
                      <RouteLink
                        href="/library"
                        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-7 gap-1 px-2 text-xs')}
                      >
                        {t('dashboard.continueLearning.resume')}
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </RouteLink>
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
