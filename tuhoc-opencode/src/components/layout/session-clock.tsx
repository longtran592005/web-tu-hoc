'use client';

import { Clock3 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatDurationShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useStudySessionStore } from '@/stores/study-session.store';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const STATE_CLASS = {
  active: 'border-success/40 bg-success/10 text-success',
  'idle-warning': 'border-warning/50 bg-warning/15 text-warning-foreground',
  paused: 'border-border bg-muted text-muted-foreground',
  blocked: 'border-destructive/40 bg-destructive/10 text-destructive',
} as const;

/**
 * Đồng hồ phiên học trực tiếp trên topbar.
 * Chỉ xuất hiện khi có phiên đang chạy; màu sắc phản ánh trạng thái ghi nhận.
 */
export function SessionClock() {
  const t = useTranslations('study.session');
  const state = useStudySessionStore((store) => store.state);
  const activeSeconds = useStudySessionStore((store) => store.activeSeconds);
  const resourceTitle = useStudySessionStore((store) => store.resourceTitle);

  if (state === 'idle') return null;

  const label =
    state === 'active'
      ? t('active')
      : state === 'idle-warning'
        ? t('idleWarning')
        : state === 'blocked'
          ? t('blocked')
          : t('paused');

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
            STATE_CLASS[state],
          )}
          aria-live="polite"
        >
          <Clock3 className={cn('size-3.5', state === 'active' && 'animate-pulse')} aria-hidden="true" />
          <span className="tabular-nums">{formatDurationShort(activeSeconds)}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1">
        <p className="font-medium">{t('title')}</p>
        <p className="text-xs">
          {label}
          {resourceTitle ? ` · ${resourceTitle}` : ''}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
