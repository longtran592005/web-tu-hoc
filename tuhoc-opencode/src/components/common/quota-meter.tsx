'use client';

import { Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AiQuota } from '@/types';

export interface QuotaMeterProps {
  quota: AiQuota;
  className?: string;
  /** Ẩn phần chữ, chỉ hiển thị thanh tiến trình */
  compact?: boolean;
}

/**
 * Hiển thị mức sử dụng lượt AI. Vì đây là điểm cốt lõi của "tiết kiệm AI",
 * luôn kèm lời nhắc về các kênh miễn phí (FAQ, cache, diễn đàn).
 */
export function QuotaMeter({ quota, className, compact = false }: QuotaMeterProps) {
  const t = useTranslations('ai.quota');
  const limit = quota.dailyLimit;
  const usedPercent = limit > 0 ? Math.min(100, Math.round((quota.usedToday / limit) * 100)) : 0;
  const exhausted = quota.remaining <= 0;
  const freeChannels = quota.freeChannelsAvailable;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <Zap className={cn('size-4', exhausted ? 'text-destructive' : 'text-warning')} aria-hidden="true" />
          {compact ? t('of', { used: quota.usedToday, limit }) : t('remaining', { remaining: quota.remaining, limit })}
        </span>
        {quota.bonusFromBadges > 0 ? (
          <span className="text-xs text-success">{t('bonus', { count: quota.bonusFromBadges })}</span>
        ) : null}
      </div>

      <Progress
        value={usedPercent}
        className="h-2"
        aria-label={t('usedToday', { used: quota.usedToday })}
      />

      {!compact ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{t('usedToday', { used: quota.usedToday })}</span>
          {quota.savedToday > 0 ? <span className="text-success">{t('savedToday', { count: quota.savedToday })}</span> : null}
        </div>
      ) : null}

      {exhausted ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className="text-left text-xs text-destructive underline decoration-dotted">
              {t('exhausted')}
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            <p className="mb-1 font-medium">{t('exhausted')}</p>
            <p className="text-xs">{t('exhaustedHint')}</p>
            <p className="mt-2 text-xs">
              {t('freeChannels')}: {freeChannels.faq} FAQ · {freeChannels.cache} cache · {freeChannels.forum} diễn đàn
            </p>
          </TooltipContent>
        </Tooltip>
      ) : quota.savedToday > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('freeChannels')}: {freeChannels.faq} FAQ · {freeChannels.cache} cache · {freeChannels.forum} diễn đàn
        </p>
      ) : null}
    </div>
  );
}
