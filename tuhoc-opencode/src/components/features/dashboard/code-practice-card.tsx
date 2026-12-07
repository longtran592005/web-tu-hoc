'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Code2, PlayCircle, Trophy } from 'lucide-react';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { codeService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { RouteLink } from '@/components/common/route-link';
import { JudgeKindBadge } from '@/components/common/judge-kind-badge';
import { cn } from '@/lib/utils';

/**
 * Thẻ **"Bài code nên làm tiếp"** trên Dashboard (mốc 5, mục 6).
 *
 * Gợi ý lấy từ **mức thành thạo** của mốc 4 (`lib/mastery.ts`), hoàn toàn thuần nên
 * không tốn lượt AI. Bài đã đạt sẽ tự hoàn thành mục lộ trình tương ứng (mốc 6).
 */
export function CodePracticeCard({ className }: { className?: string }) {
  const t = useTranslations('code.dashboardCard');

  const summaryQuery = useQuery({
    queryKey: ['code', 'summary'],
    queryFn: () => codeService.summary(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const data = summaryQuery.data;
  const solvedPercent = data && data.totalProblems > 0 ? Math.round((data.solved / data.totalProblems) * 100) : 0;

  return (
    <Card className={cn('h-fit', className)}>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Code2 className="size-4 text-primary" aria-hidden="true" />
          {t('title')}
        </CardTitle>
        <RouteLink href="/code" className="text-xs font-medium text-primary hover:underline">
          {t('seeAll')}
        </RouteLink>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {summaryQuery.isPending ? (
          <p className="text-xs text-muted-foreground">{t('loading')}</p>
        ) : !data ? (
          <p className="text-xs text-muted-foreground">{t('unavailable')}</p>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Trophy className="size-3" aria-hidden="true" />
                  {t('solved', { solved: data.solved, total: data.totalProblems })}
                </span>
                <span className="font-medium tabular-nums">{solvedPercent}%</span>
              </div>
              <Progress value={solvedPercent} aria-label={t('solved', { solved: data.solved, total: data.totalProblems })} />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="font-normal">
                {t('attempted', { count: data.attempted })}
              </Badge>
              <Badge variant="outline" className="font-normal">
                {t('solvedToday', { count: data.solvedToday })}
              </Badge>
              <Badge variant="outline" className="font-normal">
                {t('submissions', { count: data.submissionCount })}
              </Badge>
            </div>

            {data.recommended ? (
              <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-primary">{t('next')}</p>
                <p className="text-sm font-semibold">{data.recommended.title}</p>
                <p className="text-xs text-muted-foreground">
                  {data.recommended.courseShortName} · {data.recommended.topic}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <JudgeKindBadge kind={data.recommended.judgeKind} />
                  <RouteLink
                    href={`/code/${data.recommended.id}`}
                    className={cn(buttonVariants({ size: 'sm' }), 'ms-auto inline-flex items-center gap-1')}
                  >
                    <PlayCircle className="size-4" aria-hidden="true" />
                    {t('start')}
                  </RouteLink>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t('allDone')}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
