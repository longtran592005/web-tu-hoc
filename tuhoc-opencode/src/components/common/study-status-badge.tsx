'use client';

import { Eye, PauseCircle, Radio, TimerOff, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { useStudySessionStore } from '@/stores/study-session.store';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { StudyPauseReason } from '@/types';

const STATE_STYLE = {
  active: 'border-success/40 bg-success/10 text-success',
  paused: 'border-border bg-muted text-muted-foreground',
  'idle-warning': 'border-warning/50 bg-warning/15 text-warning-foreground',
  blocked: 'border-destructive/40 bg-destructive/10 text-destructive',
} as const;

/** Khoá i18n cho từng lý do tạm dừng (Bổ sung cho huy hiệu trạng thái) */
const REASON_KEY: Record<StudyPauseReason, string> = {
  user: 'user',
  idle: 'idle',
  'hidden-tab': 'hiddenTab',
  'window-blur': 'windowBlur',
  'video-paused': 'videoPaused',
  'no-interaction': 'noInteraction',
  'other-tab-active': 'otherTabActive',
  offline: 'offline',
  'session-ended': 'sessionEnded',
};

const REASON_ICON: Partial<Record<StudyPauseReason, typeof Eye>> = {
  'hidden-tab': Eye,
  'window-blur': Eye,
  'video-paused': PauseCircle,
  'other-tab-active': Radio,
  idle: TimerOff,
  'no-interaction': TimerOff,
  user: PauseCircle,
  offline: Radio,
  'session-ended': TimerOff,
};

export interface StudyStatusBadgeProps {
  /** Lý do tạm dừng do hook theo dõi trả về (chính xác hơn suy đoán từ trạng thái) */
  reason?: StudyPauseReason | null;
  className?: string;
}

/**
 * Huy hiệu trạng thái ghi nhận thời gian học: "Đang ghi nhận" / "Tạm dừng (lý do)".
 * Giúp người học luôn biết hệ thống có đang tính giờ thật hay không (mục 7).
 */
export function StudyStatusBadge({ reason, className }: StudyStatusBadgeProps) {
  const t = useTranslations('study.session');
  const tReason = useTranslations('study.reason');
  const state = useStudySessionStore((store) => store.state);
  const idleCountdown = useStudySessionStore((store) => store.idleCountdown);

  if (state === 'idle') return null;

  const effectiveReason: StudyPauseReason | null =
    reason ?? (state === 'paused' ? 'user' : state === 'blocked' ? 'other-tab-active' : null);
  const isActive = state === 'active' && !effectiveReason;
  const Icon = (effectiveReason && REASON_ICON[effectiveReason]) || (isActive ? Radio : TriangleAlert);
  const label = isActive ? t('active') : effectiveReason ? `${t('paused')} (${tReason(REASON_KEY[effectiveReason])})` : t('paused');

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
            STATE_STYLE[state as keyof typeof STATE_STYLE] ?? STATE_STYLE.paused,
            className,
          )}
          aria-live="polite"
        >
          <Icon className={cn('size-3.5', isActive && 'animate-pulse')} aria-hidden="true" />
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {state === 'idle-warning' && idleCountdown !== null
          ? t('idleWarning', { seconds: idleCountdown })
          : isActive
            ? t('recordingHint')
            : label}
      </TooltipContent>
    </Tooltip>
  );
}
