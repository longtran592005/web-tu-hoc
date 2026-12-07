'use client';

import { useQuery } from '@tanstack/react-query';
import { Layers } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { flashcardsService } from '@/services';
import { useHeaderStats } from '@/hooks/use-header-stats';
import { RouteLink } from '@/components/common/route-link';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * Chip **số thẻ cần ôn hôm nay** trên Topbar: chỉ tính thẻ đã học tới hạn ôn (`dueFlashcardsToday`), không cộng 4750 thẻ mới chưa mở.
 */
export function DueCardsChip() {
  const t = useTranslations('topbar.dueCards');
  const headerStats = useHeaderStats();

  const { data, isLoading } = useQuery({
    queryKey: ['flashcards', 'due-summary'],
    queryFn: () => flashcardsService.getDueSummary(),
    staleTime: QUERY_STALE_TIME.short,
  });

  if (headerStats.isLoading && isLoading) return <Skeleton className="h-8 w-16 rounded-full" />;

  const hs = headerStats.data;
  if (hs && hs.showGamification === false) return null;

  const total = hs?.dueFlashcardsToday ?? data?.dueToday ?? 0;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <RouteLink
          href="/flashcards/review"
          aria-label={t('aria', {
            total,
            due: total,
            newCards: data?.newAvailable ?? 0,
          })}
          className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
        >
          <Layers className="size-3.5" aria-hidden="true" />
          <span className="tabular-nums">{total}</span>
        </RouteLink>
      </TooltipTrigger>
      <TooltipContent>
        <p className="text-xs">Số thẻ đã học đến hạn ôn tập hôm nay: {total}</p>
        <p className="text-xs text-muted-foreground">{t('newCards', { count: data?.newAvailable ?? 0 })}</p>
        {(data?.overdue ?? 0) > 0 ? (
          <p className="text-xs text-destructive">{t('overdue', { count: data?.overdue ?? 0 })}</p>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}
