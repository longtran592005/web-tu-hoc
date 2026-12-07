'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLocale, useTranslations } from 'next-intl';
import type { SupportedLocale } from '@/lib/constants';
import { formatDate, formatWeekdayShort } from '@/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { DailyStudyStat } from '@/types';

interface ChartDatum {
  date: string;
  minutes: number;
  label: string;
  target: number;
  met: boolean;
}

/**
 * Biểu đồ thời gian học 7 ngày gần nhất (dữ liệu thật từ module theo dõi).
 * Cột đạt mục tiêu được tô đậm để người học thấy ngay tiến độ tuần.
 */
export function StudyTimeChart({
  daily,
  targetMinutesPerDay,
}: {
  daily: DailyStudyStat[];
  targetMinutesPerDay: number;
}) {
  const t = useTranslations('dashboard.studyTime');
  const locale = useLocale() as SupportedLocale;

  const data: ChartDatum[] = daily.map((day) => ({
    date: day.date,
    minutes: day.minutes,
    label: formatWeekdayShort(day.date, locale),
    target: day.targetMinutes || targetMinutesPerDay,
    met: day.minutes >= (day.targetMinutes || targetMinutesPerDay),
  }));

  const total = data.reduce((sum, item) => sum + item.minutes, 0);
  const average = data.length > 0 ? Math.round(total / data.length) : 0;

  return (
    <Card className="h-full">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            {t('total')}: <span className="font-medium text-foreground">{total}</span> {t('minutes')}
          </span>
          <span>
            {t('average')}: <span className="font-medium text-foreground">{average}</span> {t('minutes')}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full" role="img" aria-label={t('title')}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={40}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
              />
              <ReferenceLine
                y={targetMinutesPerDay}
                stroke="hsl(var(--violet))"
                strokeDasharray="4 4"
                label={{
                  value: t('target', { minutes: targetMinutesPerDay }),
                  position: 'insideTopRight',
                  fontSize: 10,
                  fill: 'hsl(var(--muted-foreground))',
                }}
              />
              <Tooltip
                cursor={{ fill: 'hsl(var(--accent) / 0.5)' }}
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid hsl(var(--border))',
                  background: 'hsl(var(--popover))',
                  fontSize: 12,
                }}
                labelFormatter={(label, payload) => {
                  const item = payload?.[0]?.payload as ChartDatum | undefined;
                  return item ? formatDate(item.date, locale) : String(label);
                }}
                formatter={(value) => [`${Number(value)} ${t('minutes')}`, t('title')] as [string, string]}
              />
              <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={36}>
                {data.map((item) => (
                  <Cell
                    key={item.date}
                    fill={item.met ? 'hsl(var(--primary))' : 'hsl(var(--chart-2))'}
                    fillOpacity={item.met ? 1 : 0.65}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Bảng dữ liệu thay thế cho trình đọc màn hình và khi in. */}
        <table className="sr-only">
          <caption>{t('tableCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('date')}</th>
              <th scope="col">{t('minutes')}</th>
              <th scope="col">{t('targetColumn')}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr key={item.date}>
                <th scope="row">{formatDate(item.date, locale)}</th>
                <td>{item.minutes}</td>
                <td>{item.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
