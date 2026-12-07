'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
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
import type { CourseStudyStat, DailyStudyStat, HourlyStudyStat, ResourceTypeStudyStat, WeekdayStudyStat } from '@/types';

const CHART_COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#0ea5e9', '#ec4899', '#8b5cf6', '#14b8a6'];

/** Các loại tài liệu có khoá dịch riêng trong namespace `stats.resourceTypes`. */
const RESOURCE_TYPE_KEYS = ['document', 'video', 'quiz', 'flashcard', 'code', 'essay', 'mixed'];

/**
 * Ngày mốc để suy ra nhãn thứ từ chỉ số 0..6 (0 = Chủ nhật).
 * 01/01/2024 là Thứ Hai, nên Thứ Hai ứng với mốc +0 … Chủ nhật ứng với mốc +6.
 */
function weekdayReferenceDate(weekday: number): Date {
  const offset = weekday === 0 ? 6 : weekday - 1;
  return new Date(2024, 0, 1 + offset);
}

/** Biểu đồ vùng: thời gian học hiệu quả theo ngày, có đường mục tiêu. */
export function DailyStudyArea({
  daily,
  targetMinutesPerDay,
}: {
  daily: DailyStudyStat[];
  targetMinutesPerDay: number;
}) {
  const t = useTranslations('stats.charts');
  const locale = useLocale() as SupportedLocale;
  const data = daily.map((item) => ({
    ...item,
    label: formatDate(item.date, locale).split(' ').slice(0, 2).join(' '),
  }));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{t('dailyTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="h-64 pt-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="stats-daily-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tick={{ fontSize: 11 }} width={44} unit={t('minutesUnit')} />
            <Tooltip
              formatter={(value: number) => [`${value} ${t('minutesUnit')}`, t('effectiveTime')]}
              labelFormatter={(label: string) => label}
            />
            <ReferenceLine y={targetMinutesPerDay} stroke="#f59e0b" strokeDasharray="4 4" />
            <Area type="monotone" dataKey="minutes" stroke="#6366f1" fill="url(#stats-daily-fill)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

/** Biểu đồ cột ngang: thời gian theo môn học. */
export function ByCourseChart({ byCourse }: { byCourse: CourseStudyStat[] }) {
  const t = useTranslations('stats.charts');
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{t('byCourseTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="h-64 pt-0">
        {byCourse.length === 0 ? (
          <p className="grid h-full place-items-center text-xs text-muted-foreground">{t('noData')}</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byCourse} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
              <XAxis type="number" tick={{ fontSize: 11 }} unit={t('minutesUnit')} />
              <YAxis type="category" dataKey="shortName" tick={{ fontSize: 11 }} width={72} />
              <Tooltip formatter={(value: number) => [`${value} ${t('minutesUnit')}`, t('effectiveTime')]} />
              <Bar dataKey="minutes" radius={[0, 6, 6, 0]}>
                {byCourse.map((item, index) => (
                  <Cell key={item.courseId} fill={item.colorHex || CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

/** Biểu đồ tròn: phân bố theo loại tài liệu. */
export function ByResourceTypeChart({ byResourceType }: { byResourceType: ResourceTypeStudyStat[] }) {
  const t = useTranslations('stats.charts');
  const tRoot = useTranslations('stats');
  const data = byResourceType.filter((item) => item.minutes > 0);
  const labelFor = (resourceType: string) =>
    RESOURCE_TYPE_KEYS.includes(resourceType)
      ? tRoot(`resourceTypes.${resourceType}`)
      : tRoot('resourceTypes.other');

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{t('byTypeTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="h-64 pt-0">
        {data.length === 0 ? (
          <p className="grid h-full place-items-center text-xs text-muted-foreground">{t('noData')}</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="minutes"
                nameKey="resourceType"
                innerRadius="55%"
                outerRadius="80%"
                paddingAngle={2}
                label={(entry: { payload?: ResourceTypeStudyStat }) => labelFor(entry.payload?.resourceType ?? '')}
                labelLine={false}
              >
                {data.map((item, index) => (
                  <Cell key={item.resourceType} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number, _name: string, payload: { payload?: ResourceTypeStudyStat }) => [
                  `${value} ${t('minutesUnit')}`,
                  labelFor(payload.payload?.resourceType ?? ''),
                ]}
              />
              <Legend formatter={(value: string) => labelFor(value)} wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

/** Biểu đồ cột: khung giờ học tập trung nhất. */
export function ByHourChart({ byHour }: { byHour: HourlyStudyStat[] }) {
  const t = useTranslations('stats.charts');
  const data = byHour.map((item) => ({ hour: `${String(item.hour).padStart(2, '0')}h`, minutes: item.minutes }));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{t('byHourTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="h-64 pt-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={2} />
            <YAxis tick={{ fontSize: 11 }} width={44} unit={t('minutesUnit')} />
            <Tooltip formatter={(value: number) => [`${value} ${t('minutesUnit')}`, t('effectiveTime')]} />
            <Bar dataKey="minutes" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

/** Biểu đồ cột: thời gian theo thứ trong tuần. */
export function ByWeekdayChart({ byWeekday }: { byWeekday: WeekdayStudyStat[] }) {
  const t = useTranslations('stats.charts');
  const locale = useLocale() as SupportedLocale;
  const data = byWeekday.map((item) => ({
    ...item,
    // Nhãn thứ được suy ra từ chỉ số thứ (0 = Chủ nhật) và ngôn ngữ đang dùng,
    // không phụ thuộc nhãn do mock trả về.
    label: formatWeekdayShort(weekdayReferenceDate(item.weekday), locale),
  }));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{t('byWeekdayTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="h-64 pt-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} width={44} unit={t('minutesUnit')} />
            <Tooltip formatter={(value: number) => [`${value} ${t('minutesUnit')}`, t('effectiveTime')]} />
            <Bar dataKey="minutes" fill="#22c55e" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
