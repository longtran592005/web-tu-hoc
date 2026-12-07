'use client';

import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, RotateCcw, SkipForward, Timer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { POMODORO, POMODORO_PRESETS, QUERY_STALE_TIME } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { pomodoroService } from '@/services';
import { formatPomodoroClock, usePomodoroStore, type PomodoroPhase } from '@/stores/pomodoro.store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import type { PomodoroSettings } from '@/types';

/**
 * **Trang công cụ Pomodoro** (mốc 6, mục 6) — đồng hồ dùng chung trạng thái với
 * widget Topbar (`stores/pomodoro.store`), cài đặt riêng theo tài khoản và danh
 * sách phiên đã chạy. Quy tắc XP: Pomodoro KHÔNG cộng XP — thời gian học hiệu
 * quả vẫn theo phiên tài liệu/video.
 */

function phaseLabelKey(phase: PomodoroPhase): 'phase.idle' | 'phase.focus' | 'phase.break' | 'phase.longBreak' {
  return phase === 'idle' ? 'phase.idle' : phase === 'focus' ? 'phase.focus' : phase === 'break' ? 'phase.break' : 'phase.longBreak';
}

export function PomodoroView() {
  const t = useTranslations('pomodoro');
  const tPomo = useTranslations('pomodoro.settings');
  const queryClient = useQueryClient();

  const state = usePomodoroStore();
  const { initialize, start, pause, stopAndLog, skipPhase, setTaskLabel } = state;

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const sessionsQuery = useQuery({
    queryKey: ['pomodoro', 'sessions'],
    queryFn: () => pomodoroService.listSessions(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const settingsMutation = useMutation({
    mutationFn: (patch: Partial<PomodoroSettings>) => pomodoroService.updateSettings(patch),
    onSuccess: (saved) => {
      usePomodoroStore.setState({ settings: saved, hydrated: true });
      void queryClient.invalidateQueries({ queryKey: ['pomodoro'] });
      toast.success(t('settingsSaved'));
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('failed');
      toast.error(message);
    },
  });

  /* Mốc 6.1: khi pha focus kết thúc (hết giờ / "Dừng và ghi phiên" / bỏ qua),
     phiên vừa ghi phải xuất hiện ngay trong "Phiên hôm nay" — store không nắm
     queryClient nên view tự invalidated khi pha RỜI khỏi focus. */
  const phaseRef = useRef(state.phase);
  useEffect(() => {
    if (phaseRef.current === 'focus' && state.phase !== 'focus') {
      void queryClient.invalidateQueries({ queryKey: ['pomodoro'] });
    }
    phaseRef.current = state.phase;
  }, [state.phase, queryClient]);

  const idle = state.phase === 'idle';
  const settings = state.settings;
  const clockText = idle ? (settings ? `${settings.focusMinutes}:00` : '--:--') : formatPomodoroClock(state.remainingSec);
  const progress = idle || settings ? 0 : 1 - state.remainingSec / Math.max(1, state.phaseTotalSec);

  const sessions = sessionsQuery.data ?? [];
  const completedToday = sessions.filter((session) => session.completed && session.mode === 'focus').length;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader title={t('title')} description={t('subtitle')} />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* -------- Đồng hồ chính -------- */}
        <Card>
          <CardContent className="flex flex-col items-center gap-5 py-8">
            <Badge variant={state.phase === 'focus' ? 'default' : 'outline'} className="uppercase tracking-wide">
              {t(phaseLabelKey(state.phase))}
            </Badge>
            <div className="relative grid place-items-center">
              {/* Vòng tiến trình: nền + con trỏ dạng chữ số */}
              <div
                className={cn(
                  'grid size-52 place-items-center rounded-full border-8',
                  state.phase === 'focus' ? 'border-primary/20' : 'border-warning/20',
                )}
                role="timer"
                aria-live="polite"
                aria-label={t('ariaTimer', { time: clockText })}
              >
                <p className={cn('font-mono text-5xl font-semibold tabular-nums', state.phase === 'focus' && 'text-primary')}>
                  {clockText}
                </p>
              </div>
              <span className="sr-only">{Math.round((1 - progress) * 100)}%</span>
            </div>

            <p className="text-sm text-muted-foreground">
              {state.taskLabel.trim() || t('defaultTask')}
            </p>

            <div className="flex items-center gap-2">
              {!state.running ? (
                <Button size="lg" onClick={() => start()} className="gap-2">
                  <Play className="size-4" aria-hidden="true" />
                  {idle ? t('start') : t('resume')}
                </Button>
              ) : (
                <Button size="lg" variant="outline" onClick={() => pause()} className="gap-2">
                  <Pause className="size-4" aria-hidden="true" />
                  {t('pause')}
                </Button>
              )}
              {!idle ? (
                <Button size="icon" variant="ghost" aria-label={t('stop')} onClick={() => void stopAndLog()}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
              {!idle ? (
                <Button size="icon" variant="ghost" aria-label={t('skip')} onClick={() => void skipPhase()}>
                  <SkipForward className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: settings?.sessionsBeforeLongBreak ?? 4 }).map((_, index) => (
                <span
                  key={index}
                  className={cn('size-2 rounded-full', index <= state.cycleCount ? 'bg-primary' : 'bg-muted-foreground/30')}
                />
              ))}
            </div>

            <Input
              value={state.taskLabel}
              onChange={(event) => setTaskLabel(event.target.value)}
              placeholder={t('taskPlaceholder')}
              className="max-w-sm"
              aria-label={t('taskPlaceholder')}
              maxLength={80}
            />
          </CardContent>
        </Card>

        {/* -------- Cài đặt + phiên hôm nay -------- */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('settings.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {POMODORO_PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    size="sm"
                    variant="outline"
                    disabled={settingsMutation.isPending || state.phase !== 'idle'}
                    onClick={() =>
                      settingsMutation.mutate({
                        focusMinutes: preset.focusMinutes,
                        breakMinutes: preset.breakMinutes,
                        longBreakMinutes: preset.longBreakMinutes,
                        sessionsBeforeLongBreak: preset.sessionsBeforeLongBreak,
                      })
                    }
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>

              {settings ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="pomodoro-focus" className="text-xs">{tPomo('focusMinutes')}</Label>
                      <Input
                        id="pomodoro-focus"
                        type="number"
                        min={POMODORO.minMinutes}
                        max={POMODORO.maxFocusMinutes}
                        defaultValue={settings.focusMinutes}
                        onBlur={(event) => {
                          const parsed = Number(event.target.value);
                          if (Number.isFinite(parsed) && parsed !== settings.focusMinutes) settingsMutation.mutate({ focusMinutes: Math.round(parsed) });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pomodoro-break" className="text-xs">{tPomo('breakMinutes')}</Label>
                      <Input
                        id="pomodoro-break"
                        type="number"
                        min={1}
                        max={POMODORO.maxBreakMinutes}
                        defaultValue={settings.breakMinutes}
                        onBlur={(event) => {
                          const parsed = Number(event.target.value);
                          if (Number.isFinite(parsed) && parsed !== settings.breakMinutes) settingsMutation.mutate({ breakMinutes: Math.round(parsed) });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pomodoro-long" className="text-xs">{tPomo('longBreakMinutes')}</Label>
                      <Input
                        id="pomodoro-long"
                        type="number"
                        min={1}
                        max={POMODORO.maxBreakMinutes}
                        defaultValue={settings.longBreakMinutes}
                        onBlur={(event) => {
                          const parsed = Number(event.target.value);
                          if (Number.isFinite(parsed) && parsed !== settings.longBreakMinutes) settingsMutation.mutate({ longBreakMinutes: Math.round(parsed) });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pomodoro-cycles" className="text-xs">{tPomo('sessionsBeforeLongBreak')}</Label>
                      <Input
                        id="pomodoro-cycles"
                        type="number"
                        min={1}
                        max={8}
                        defaultValue={settings.sessionsBeforeLongBreak}
                        onBlur={(event) => {
                          const parsed = Number(event.target.value);
                          if (Number.isFinite(parsed) && parsed !== settings.sessionsBeforeLongBreak) settingsMutation.mutate({ sessionsBeforeLongBreak: Math.round(parsed) });
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="pomodoro-auto-break" className="text-xs">{tPomo('autoStartBreak')}</Label>
                    <Switch
                      id="pomodoro-auto-break"
                      checked={settings.autoStartBreak}
                      onCheckedChange={(checked) => settingsMutation.mutate({ autoStartBreak: checked })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="pomodoro-auto-focus" className="text-xs">{tPomo('autoStartFocus')}</Label>
                    <Switch
                      id="pomodoro-auto-focus"
                      checked={settings.autoStartFocus}
                      onCheckedChange={(checked) => settingsMutation.mutate({ autoStartFocus: checked })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="pomodoro-sound" className="text-xs">{tPomo('soundEnabled')}</Label>
                    <Switch
                      id="pomodoro-sound"
                      checked={settings.soundEnabled}
                      onCheckedChange={(checked) => settingsMutation.mutate({ soundEnabled: checked })}
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-8" />
                  ))}
                </div>
              )}

              <p className="text-xs text-muted-foreground">{t('xpNote')}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Timer className="size-4 text-primary" aria-hidden="true" />
                {t('sessions.title')}
                <Badge variant="outline" className="ml-auto">
                  {t('sessions.completedToday', { count: completedToday })}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {sessionsQuery.isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-10" />
                  ))}
                </div>
              ) : sessions.length === 0 ? (
                <EmptyState title={t('sessions.empty')} icon={<Timer className="size-5" />} className="border-0 bg-transparent py-4" />
              ) : (
                <ul className="space-y-2">
                  {sessions.slice(0, 6).map((session) => (
                    <li key={session.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                      <Badge variant={session.completed ? 'default' : 'outline'} className="shrink-0">
                        {session.completed ? t('sessions.done') : t('sessions.earlyStop')}
                      </Badge>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{session.taskLabel}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(session.startedAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {session.actualMinutes}/{session.plannedMinutes}′
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
