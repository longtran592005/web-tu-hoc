'use client';

import { useEffect, useState } from 'react';
import { Clock, Sparkles, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { quotaLevel } from '@/lib/ai-quota';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { QuotaState } from '@/types';

export interface QuotaBannerProps {
  quota?: QuotaState;
  /** Số giây còn lại tới lần làm mới (giờ Việt Nam) */
  secondsToReset?: number;
  compact?: boolean;
  className?: string;
}

const LEVEL_CLASS: Record<ReturnType<typeof quotaLevel>, string> = {
  ok: 'border-success/30 bg-success/10 text-success',
  low: 'border-warning/40 bg-warning/10 text-warning-foreground',
  critical: 'border-destructive/40 bg-destructive/10 text-destructive',
  exhausted: 'border-destructive/50 bg-destructive/15 text-destructive',
};

function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;
  return [hours, minutes, secs].map((value) => String(value).padStart(2, '0')).join(':');
}

/**
 * Chip quota minh bạch (mốc 3, mục 7): luôn hiển thị "Còn x/y lượt hôm nay", thanh
 * tiến trình đổi màu khi còn ≤ 20% hoặc ≤ 5 lượt, kèm đồng hồ đếm tới lần làm mới
 * theo giờ Việt Nam (UTC+7).
 */
export function QuotaBanner({ quota, secondsToReset = 0, compact = false, className }: QuotaBannerProps) {
  const t = useTranslations('advisor.quota');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!quota) {
    return <div className={cn('h-8 w-48 animate-pulse rounded-full bg-muted', className)} aria-hidden="true" />;
  }

  const level = quotaLevel(quota);
  const percent = quota.dailyLimit > 0 ? Math.round((quota.usedToday / quota.dailyLimit) * 100) : 0;
  void now;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className={cn(
            'flex items-center gap-2 rounded-full border px-3 py-1',
            LEVEL_CLASS[level],
            className,
          )}
          data-quota-level={level}
          data-testid="advisor-quota-chip"
        >
          <Zap className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap text-xs font-medium tabular-nums">
            {t('remaining', { remaining: quota.remaining, limit: quota.dailyLimit })}
          </span>
          <Progress
            value={percent}
            className="h-1.5 w-16 bg-background/60"
            aria-label={t('progressLabel')}
          />
          {level !== 'ok' ? (
            <Badge variant="outline" className="rounded-full border-current text-[0.6rem] font-normal">
              {quota.remaining <= 0 ? t('level.exhausted') : level === 'critical' ? t('level.critical') : t('level.low')}
            </Badge>
          ) : null}
          {!compact ? (
            <span className="hidden items-center gap-1 text-[0.65rem] tabular-nums sm:flex">
              <Clock className="size-3" aria-hidden="true" />
              {formatCountdown(secondsToReset)}
            </span>
          ) : null}
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1">
        <p className="text-xs font-medium">{t('tooltipTitle')}</p>
        <p className="text-xs">{t('tooltipBody', { used: quota.usedToday, limit: quota.dailyLimit })}</p>
        <p className="text-xs">{t('tooltipReset', { time: formatCountdown(secondsToReset) })}</p>
        <p className="flex items-center gap-1 text-xs">
          <Sparkles className="size-3" aria-hidden="true" />
          {t('tooltipSaved', { count: quota.savedToday })}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
