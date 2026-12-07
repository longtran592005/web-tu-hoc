'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Lightbulb, Route, Target } from 'lucide-react';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { knowledgeService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { RouteLink } from '@/components/common/route-link';
import { buttonVariants } from '@/components/ui/button';

/**
 * Thẻ **"Khái niệm nên vá trước"** trên trang chủ (mốc 4, mục 7).
 *
 * Lấy trực tiếp từ `knowledgeService.getGaps()` — thuật toán duyệt đồ thị tiên quyết
 * trong `lib/knowledge-gaps.ts`, hoàn toàn **thuần và miễn phí** (không gọi AI).
 */
export function KnowledgeGapCard() {
  const t = useTranslations('dashboard.knowledgeGap');

  const gapsQuery = useQuery({
    queryKey: ['knowledge', 'gaps', 'dashboard'],
    queryFn: () => knowledgeService.getGaps(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const gaps = gapsQuery.data?.gaps.slice(0, 3) ?? [];

  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Lightbulb className="size-4 text-primary" aria-hidden="true" />
          {t('title')}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{t('description')}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {gapsQuery.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : gaps.length === 0 ? (
          <p className="flex items-start gap-2 text-sm text-success">
            <Target className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('empty')}
          </p>
        ) : (
          <ul className="space-y-2">
            {gaps.map((gap) => (
              <li key={gap.nodeId} className="space-y-1 rounded-xl border p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 text-sm font-medium">{gap.label}</span>
                  <Badge variant="outline" className={cn('shrink-0 border-destructive/50 font-normal text-destructive')}>
                    {t('impact', { score: Math.round(gap.impactScore) })}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {t('meta', { course: gap.courseName, blocked: gap.blockedCount })}
                </p>
              </li>
            ))}
          </ul>
        )}

        <RouteLink
          href="/knowledge-graph?onlyGaps=1"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full gap-1.5')}
        >
          <Route className="size-3.5" aria-hidden="true" />
          {t('openGraph')}
        </RouteLink>
      </CardContent>
    </Card>
  );
}
