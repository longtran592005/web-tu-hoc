'use client';

import { useEffect } from 'react';
import { Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { formatPomodoroClock, usePomodoroStore, type PomodoroPhase } from '@/stores/pomodoro.store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * **Widget Pomodoro trên Topbar** (mốc 6, mục 6).
 *
 * Đặt trong Topbar nên đồng hồ **chạy tiếp khi người dùng chuyển trang** — trạng
 * thái nằm ở zustand store dùng chung với trang /tools/pomodoro. Widget cho phép
 * bắt đầu/dừng nhanh; cấu hình chi tiết ở trang công cụ.
 */

const PHASE_ICON_KEY: Record<PomodoroPhase, string> = {
  idle: '⏱',
  focus: '🎯',
  break: '☕',
  'long-break': '🌴',
};

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const seconds = Math.max(0, totalSeconds) % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function PomodoroWidget() {
  const t = useTranslations('pomodoro');
  const state = usePomodoroStore();
  const { initialize, start, pause, stopAndLog, setTaskLabel } = state;

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const idle = state.phase === 'idle';
  const clockText = idle ? (state.settings ? `${state.settings.focusMinutes}:00` : '--:--') : formatClock(state.remainingSec);

  const phaseLabel = idle
    ? t('phase.idle')
    : state.phase === 'focus'
      ? t('phase.focus')
      : state.phase === 'break'
        ? t('phase.break')
        : t('phase.longBreak');

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="relative h-8 gap-1.5 px-2 font-mono"
              aria-label={t('ariaTimer', { time: clockText })}
            >
              {idle ? <Timer className="size-4" aria-hidden="true" /> : <span aria-hidden="true">{PHASE_ICON_KEY[state.phase]}</span>}
              <span className={cn('text-xs', !idle && state.running && 'tabular-nums text-primary')}>{clockText}</span>
              {!idle ? (
                <span className={cn('size-1.5 rounded-full', state.running ? 'animate-pulse bg-primary' : 'bg-muted-foreground')} aria-hidden="true" />
              ) : null}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{phaseLabel}</TooltipContent>
      </Tooltip>

      <PopoverContent align="end" className="w-72 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">{t('title')}</p>
          <Link href="/tools/pomodoro" prefetch={false} className="text-xs text-muted-foreground underline-offset-2 hover:underline">
            {t('openFull')}
          </Link>
        </div>

        <div className="text-center">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{phaseLabel}</p>
          <p className={cn('font-mono text-4xl font-semibold tabular-nums', state.phase === 'focus' && 'text-primary')}>
            {idle ? (state.settings ? `${state.settings.focusMinutes}:00` : '--:--') : formatClock(state.remainingSec)}
          </p>
          {!idle ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{state.taskLabel.trim() || t('defaultTask')}</p>
          ) : null}
        </div>

        <Input
          value={state.taskLabel}
          onChange={(event) => setTaskLabel(event.target.value)}
          placeholder={t('taskPlaceholder')}
          className="h-8 text-xs"
          aria-label={t('taskPlaceholder')}
          maxLength={80}
        />

        <div className="flex items-center justify-center gap-2">
          {!state.running ? (
            <Button size="sm" onClick={() => start()} aria-label={t('start')}>
              <Play className="size-3.5" aria-hidden="true" />
              {idle ? t('start') : t('resume')}
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => pause()} aria-label={t('pause')}>
              <Pause className="size-3.5" aria-hidden="true" />
              {t('pause')}
            </Button>
          )}
          {!idle ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant="ghost" className="size-8" aria-label={t('stop')} onClick={() => void stopAndLog()}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('stop')}</TooltipContent>
            </Tooltip>
          ) : null}
          {!idle ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant="ghost" className="size-8" aria-label={t('skip')} onClick={() => void state.skipPhase()}>
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('skip')}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        {!idle && state.phase === 'focus' ? (
          <div className="flex items-center justify-center gap-1">
            {Array.from({ length: state.settings?.sessionsBeforeLongBreak ?? 4 }).map((_, index) => (
              <span
                key={index}
                className={cn(
                  'size-1.5 rounded-full',
                  index <= state.cycleCount ? 'bg-primary' : 'bg-muted-foreground/30',
                )}
                aria-hidden="true"
              />
            ))}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
