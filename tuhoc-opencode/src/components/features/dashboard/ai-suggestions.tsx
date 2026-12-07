'use client';

import { ArrowRight, Leaf, Sparkles, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatCompactNumber, formatUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/common/icon';
import { RouteLink } from '@/components/common/route-link';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AiSuggestion, DashboardSummary } from '@/types';

const KIND_CLASS: Record<AiSuggestion['kind'], string> = {
  review: 'bg-violet/10 text-violet',
  practice: 'bg-primary/10 text-primary',
  document: 'bg-info/10 text-info',
  streak: 'bg-warning/15 text-warning-foreground',
  career: 'bg-success/10 text-success',
  weakness: 'bg-destructive/10 text-destructive',
};

/**
 * Khối "Tiết kiệm AI": các gợi ý được dựng bằng luật từ dữ liệu học tập nên
 * KHÔNG tốn lượt AI, kèm thống kê token/chi phí đã tiết kiệm trong tuần.
 */
export function AiSuggestionsCard({
  suggestions,
  savingTip,
}: {
  suggestions: AiSuggestion[];
  savingTip: DashboardSummary['aiSavingTip'];
}) {
  const t = useTranslations('dashboard.aiSuggestions');
  const tSaving = useTranslations('ai.savingTip');

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            {t('title')}
          </CardTitle>
          <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" className="shrink-0 rounded-md border-success/30 bg-success/10 text-success">
              <Leaf className="mr-1 size-3" aria-hidden="true" />
              {t('free')}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{t('subtitle')}</TooltipContent>
        </Tooltip>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-xl border border-success/25 bg-success/5 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-success">
            <Leaf className="size-3.5" aria-hidden="true" />
            {tSaving('title')}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-sm font-semibold tabular-nums">
                {formatCompactNumber(savingTip.savedTokensThisWeek)}
              </p>
              <p className="text-[10px] text-muted-foreground">{tSaving('tokensLabel')}</p>
            </div>
            <div>
              <p className="text-sm font-semibold tabular-nums">{formatUsd(savingTip.savedUsdThisWeek)}</p>
              <p className="text-[10px] text-muted-foreground">{tSaving('usdLabel')}</p>
            </div>
            <div>
              <p className="text-sm font-semibold tabular-nums">{savingTip.cacheHitRate}%</p>
              <p className="text-[10px] text-muted-foreground">{tSaving('cacheHitLabel')}</p>
            </div>
          </div>
        </div>

        <ul className="space-y-2">
          {suggestions.slice(0, 4).map((suggestion) => (
            <li key={suggestion.id} className="rounded-xl border border-border/70 p-3 transition-colors hover:border-primary/40">
              <div className="flex items-start gap-3">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', KIND_CLASS[suggestion.kind])}>
                  <Icon name={suggestion.icon} className="size-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium leading-snug">{suggestion.title}</p>
                  <p className="text-xs text-muted-foreground">{suggestion.description}</p>
                  <p className="text-[11px] italic text-muted-foreground">{t('reason', { reason: suggestion.reason })}</p>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-muted-foreground">{t('estimated', { minutes: suggestion.estimatedMinutes })}</span>
                    <RouteLink
                      href={suggestion.actionHref}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {suggestion.actionLabel}
                      <ArrowRight className="size-3" aria-hidden="true" />
                    </RouteLink>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <RouteLink
          href="/advisor"
          className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
        >
          <Zap className="size-4" aria-hidden="true" />
          {t('title')}
        </RouteLink>
      </CardContent>
    </Card>
  );
}
