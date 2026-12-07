'use client';

import { useTranslations } from 'next-intl';
import { useSettingsStore } from '@/stores/settings.store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

/**
 * Cài đặt học tập & theo dõi thời gian.
 * Các giá trị này được `useStudyTracker` đọc trực tiếp khi ghi nhận phiên học.
 */
export function StudySettings() {
  const t = useTranslations('settings.study');
  const settings = useSettingsStore((state) => state.settings);
  const updateStudy = useSettingsStore((state) => state.updateStudy);
  const updatePomodoro = useSettingsStore((state) => state.updatePomodoro);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <CardDescription>{t('trackOnlyFocusedHint')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="daily-target">{t('dailyTarget')}</Label>
            <Input
              id="daily-target"
              type="number"
              min={15}
              max={600}
              step={5}
              value={settings.study.dailyTargetMinutes}
              onChange={(event) => updateStudy({ dailyTargetMinutes: Number(event.target.value) || 0 })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="weekly-target">{t('weeklyTarget')}</Label>
            <Input
              id="weekly-target"
              type="number"
              min={60}
              max={4000}
              step={30}
              value={settings.study.weeklyTargetMinutes}
              onChange={(event) => updateStudy({ weeklyTargetMinutes: Number(event.target.value) || 0 })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="idle-timeout">{t('idleTimeout')}</Label>
            <Input
              id="idle-timeout"
              type="number"
              min={1}
              max={30}
              value={settings.study.idleTimeoutMinutes}
              onChange={(event) => updateStudy({ idleTimeoutMinutes: Number(event.target.value) || 1 })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="completion-threshold">{t('completionThreshold')}</Label>
            <Input
              id="completion-threshold"
              type="number"
              min={50}
              max={100}
              step={5}
              value={settings.study.completionThreshold}
              onChange={(event) => updateStudy({ completionThreshold: Number(event.target.value) || 80 })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
          <div className="space-y-0.5">
            <Label htmlFor="focused-only">{t('trackOnlyFocused')}</Label>
            <p className="text-xs text-muted-foreground">{t('trackOnlyFocusedHint')}</p>
          </div>
          <Switch
            id="focused-only"
            checked={settings.study.trackOnlyWhenFocused}
            onCheckedChange={(checked) => updateStudy({ trackOnlyWhenFocused: checked })}
          />
        </div>

        <div className="space-y-3">
          <Label>{t('pomodoroTitle')}</Label>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="focus-minutes" className="text-xs font-normal text-muted-foreground">
                {t('focusMinutes')}
              </Label>
              <Input
                id="focus-minutes"
                type="number"
                min={5}
                max={120}
                value={settings.pomodoro.focusMinutes}
                onChange={(event) => updatePomodoro({ focusMinutes: Number(event.target.value) || 25 })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="break-minutes" className="text-xs font-normal text-muted-foreground">
                {t('breakMinutes')}
              </Label>
              <Input
                id="break-minutes"
                type="number"
                min={1}
                max={30}
                value={settings.pomodoro.breakMinutes}
                onChange={(event) => updatePomodoro({ breakMinutes: Number(event.target.value) || 5 })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="long-break-minutes" className="text-xs font-normal text-muted-foreground">
                {t('longBreakMinutes')}
              </Label>
              <Input
                id="long-break-minutes"
                type="number"
                min={5}
                max={60}
                value={settings.pomodoro.longBreakMinutes}
                onChange={(event) => updatePomodoro({ longBreakMinutes: Number(event.target.value) || 15 })}
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
