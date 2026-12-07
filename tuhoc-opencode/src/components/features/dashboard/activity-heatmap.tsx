'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { SupportedLocale } from '@/lib/constants';
import { formatDate, toDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ActivityHeatmap, ActivityHeatmapCell } from '@/types';

/** Màu nền theo mức độ học tập (dùng biến CSS để tự thích ứng sáng/tối) */
const LEVEL_BG: Record<ActivityHeatmapCell['level'], string> = {
  0: 'hsl(var(--heat-0))',
  1: 'hsl(var(--heat-1))',
  2: 'hsl(var(--heat-2))',
  3: 'hsl(var(--heat-3))',
  4: 'hsl(var(--heat-4))',
};

/** Thứ trong tuần theo chuẩn thứ 2 -> chủ nhật */
function mondayIndex(date: Date): number {
  const day = date.getDay();
  return (day + 6) % 7;
}

/**
 * Bản đồ nhiệt mức độ học tập theo ngày (kiểu GitHub). Mỗi cột là một tuần,
 * mỗi ô là một ngày; màu đậm dần theo số phút học hiệu quả.
 */
export function ActivityHeatmapCard({ heatmap }: { heatmap: ActivityHeatmap }) {
  const t = useTranslations('dashboard.heatmap');
  const locale = useLocale() as SupportedLocale;

  const rawCells = heatmap?.cells ?? (heatmap as any)?.points ?? [];
  const cells = Array.isArray(rawCells)
    ? [...rawCells].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    : [];
  const leading = cells.length > 0 && cells[0]?.date ? mondayIndex(toDate(cells[0].date)) : 0;

  const slots: Array<ActivityHeatmapCell | null> = [...Array.from({ length: leading }, () => null), ...cells];
  const weeks: Array<Array<ActivityHeatmapCell | null>> = [];
  for (let index = 0; index < slots.length; index += 7) {
    weeks.push(slots.slice(index, index + 7));
  }

  return (
    <Card className="h-full">
      <CardHeader className="space-y-1">
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{t('activeDays', { days: heatmap?.totalActiveDays ?? 0 })}</span>
          <span aria-hidden="true">·</span>
          <span>{t('currentStreak', { days: heatmap?.currentStreak ?? 0 })}</span>
          <span aria-hidden="true">·</span>
          <span>{t('longestStreak', { days: heatmap?.longestStreak ?? 0 })}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="no-scrollbar overflow-x-auto pb-1">
          <div className="flex gap-1">
            {weeks.map((week, weekIndex) => (
              <div key={weekIndex} className="flex flex-col gap-1">
                {week.map((cell, dayIndex) =>
                  cell ? (
                    <Tooltip key={cell.date}>
                      <TooltipTrigger asChild>
                        <span
                          className={cn(
                            'size-3.5 rounded-[4px] ring-offset-background transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            cell.level === 0 && 'border border-border/60',
                          )}
                          style={{ backgroundColor: LEVEL_BG[cell.level] }}
                          tabIndex={0}
                          role="img"
                          aria-label={t('cellTooltip', { date: formatDate(cell.date, locale), minutes: cell.minutes })}
                        />
                      </TooltipTrigger>
                      <TooltipContent>{t('cellTooltip', { date: formatDate(cell.date, locale), minutes: cell.minutes })}</TooltipContent>
                    </Tooltip>
                  ) : (
                    <span key={`empty-${weekIndex}-${dayIndex}`} className="size-3.5 rounded-[4px] bg-transparent" aria-hidden="true" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
          <span>{t('less')}</span>
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <span
              key={level}
              className={cn('size-3 rounded-[3px]', level === 0 && 'border border-border/60')}
              style={{ backgroundColor: LEVEL_BG[level] }}
              aria-hidden="true"
            />
          ))}
          <span>{t('more')}</span>
        </div>
      </CardContent>
    </Card>
  );
}
