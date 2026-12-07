'use client';

import { useState } from 'react';
import { Compass, Sparkles, Wand2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { vnToday } from '@/lib/vn-date';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { RoadmapGoalDefinition } from '@/lib/roadmap';
import type { RoadmapGoal } from '@/types';

/** Lựa chọn số giờ rảnh mỗi tuần (quy ra phút) */
const WEEKLY_OPTIONS = [180, 240, 300, 420, 480, 600, 720] as const;

/**
 * Form **chọn mục tiêu để sinh lộ trình** (mốc 4, mục 4).
 *
 * Người học chọn hướng nghề, số phút rảnh mỗi tuần, ngày bắt đầu và có dùng kết quả
 * kiểm tra đầu vào hay không. Toàn bộ phần sinh lộ trình là **luật thuần, miễn phí**.
 */
export function RoadmapGoalForm({
  goals,
  isPending,
  onGenerate,
}: {
  goals: RoadmapGoalDefinition[];
  isPending: boolean;
  onGenerate: (input: {
    goal: RoadmapGoal;
    weeklyMinutes: number;
    startDate: string;
    usePlacementResult: boolean;
  }) => void;
}) {
  const t = useTranslations('roadmap.goalForm');

  const [goal, setGoal] = useState<RoadmapGoal>(goals[0]?.goal ?? 'pass-course');
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(goals[0]?.suggestedWeeklyMinutes ?? 420);
  const [startDate, setStartDate] = useState<string>(vnToday());
  const [usePlacementResult, setUsePlacementResult] = useState(true);

  const selected = goals.find((item) => item.goal === goal);

  const onChangeGoal = (value: RoadmapGoal) => {
    setGoal(value);
    const definition = goals.find((item) => item.goal === value);
    if (definition) setWeeklyMinutes(definition.suggestedWeeklyMinutes);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Compass className="size-4 text-primary" aria-hidden="true" />
          {t('title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-xs text-muted-foreground">{t('description')}</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="roadmap-goal">{t('goal')}</Label>
            <Select value={goal} onValueChange={(value) => onChangeGoal(value as RoadmapGoal)}>
              <SelectTrigger id="roadmap-goal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {goals.map((item) => (
                  <SelectItem key={item.goal} value={item.goal}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roadmap-weekly">{t('weeklyMinutes')}</Label>
            <Select value={String(weeklyMinutes)} onValueChange={(value) => setWeeklyMinutes(Number.parseInt(value, 10))}>
              <SelectTrigger id="roadmap-weekly">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEKLY_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {t('weeklyOption', { hours: Math.round(option / 60) })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roadmap-start">{t('startDate')}</Label>
            <Input
              id="roadmap-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">{t('startDateHint')}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roadmap-placement">{t('usePlacement')}</Label>
            <div className="flex items-center gap-2">
              <Switch
                id="roadmap-placement"
                checked={usePlacementResult}
                onCheckedChange={setUsePlacementResult}
              />
              <span className="text-xs text-muted-foreground">{t('usePlacementHint')}</span>
            </div>
          </div>
        </div>

        {selected ? (
          <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
            <p className="text-sm font-medium">{selected.label}</p>
            <p className="text-xs text-muted-foreground">{selected.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {selected.skills.map((skill) => (
                <Badge key={skill} variant="secondary" className="font-normal">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            className="gap-1.5"
            disabled={isPending}
            onClick={() => onGenerate({ goal, weeklyMinutes, startDate, usePlacementResult })}
          >
            <Wand2 className="size-4" aria-hidden="true" />
            {t('create')}
          </Button>
          <Badge variant="outline" className={cn('gap-1 font-normal text-success')}>
            <Sparkles className="size-3" aria-hidden="true" />
            {t('freeBadge')}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
