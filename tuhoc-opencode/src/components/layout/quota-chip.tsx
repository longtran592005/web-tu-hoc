'use client';

import { useQuery } from '@tanstack/react-query';
import { Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { aiService } from '@/services';
import { QuotaMeter } from '@/components/common/quota-meter';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Chip quota AI trên topbar - điểm nhấn cho chủ đề "tiết kiệm AI".
 * Bấm vào mở bảng chi tiết kèm nhắc nhở về các kênh miễn phí.
 */
export function QuotaChip() {
  const t = useTranslations('ai.quota');
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'quota'],
    queryFn: () => aiService.getQuota(),
    staleTime: QUERY_STALE_TIME.short,
  });

  if (isLoading || !data) {
    return <Skeleton className="h-8 w-20 rounded-full" />;
  }

  const low = data.remaining <= 3;
  const exhausted = data.remaining <= 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            exhausted
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : low
                ? 'border-warning/50 bg-warning/15 text-warning-foreground'
                : 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/15',
          )}
        >
          <Zap className={cn('size-3.5', !exhausted && 'fill-current')} aria-hidden="true" />
          <span className="tabular-nums">{t('remaining', { remaining: data.remaining, limit: data.dailyLimit })}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <QuotaMeter quota={data} />
      </PopoverContent>
    </Popover>
  );
}
