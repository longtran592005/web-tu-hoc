'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { AreaChart, Clock3, Download, Flame, Gauge, Target, Timer, TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME, STORAGE_KEYS } from '@/lib/constants';
import { formatMinutes, formatNumber } from '@/lib/format';
import { storage } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { coursesService, studyService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/common/page-header';
import { StudySessionTable } from './study-session-table';
import type { StudySessionFilters, StudyTimeStats } from '@/types';

const chartLoading = () => <div className="h-72 animate-pulse rounded-xl bg-muted" />;
const ByCourseChart = dynamic(() => import('./stats-charts').then((module) => module.ByCourseChart), {
  ssr: false,
  loading: chartLoading,
});
const ByHourChart = dynamic(() => import('./stats-charts').then((module) => module.ByHourChart), {
  ssr: false,
  loading: chartLoading,
});
const ByResourceTypeChart = dynamic(
  () => import('./stats-charts').then((module) => module.ByResourceTypeChart),
  { ssr: false, loading: chartLoading },
);
const ByWeekdayChart = dynamic(() => import('./stats-charts').then((module) => module.ByWeekdayChart), {
  ssr: false,
  loading: chartLoading,
});
const DailyStudyArea = dynamic(() => import('./stats-charts').then((module) => module.DailyStudyArea), {
  ssr: false,
  loading: chartLoading,
});

const RANGES: StudyTimeStats['range'][] = ['7d', '30d', '90d', 'semester'];
const RESOURCE_TYPES = ['all', 'document', 'video', 'quiz', 'flashcard', 'code'] as const;

interface StoredRange {
  range: StudyTimeStats['range'];
}

/**
 * Trang \"Thống kê học tập\" (mục 2.5).
 *
 * Số liệu lấy từ cùng module ghi nhận thời gian học với dashboard, nên tổng thời
 * gian/ngày ở đây luôn khớp với thẻ trên trang tổng quan. Có khoảng thời gian
 * (7/30/90 ngày, học kỳ), so sánh mục tiêu, biểu đồ theo môn/loại/khung giờ,
 * bảng phiên học và xuất CSV.
 */
export function StatsView() {
  const t = useTranslations('stats');

  const [range, setRange] = useState<StudyTimeStats['range']>(() => {
    if (typeof window === 'undefined') return '30d';
    try {
      const stored = storage.get<StoredRange>(STORAGE_KEYS.statsRange, { range: '30d' });
      if (RANGES.includes(stored.range)) return stored.range;
    } catch {
      // ignore
    }
    return '30d';
  });
  const [courseId, setCourseId] = useState<string>('all');
  const [resourceType, setResourceType] = useState<(typeof RESOURCE_TYPES)[number]>('all');
  const [minMinutes, setMinMinutes] = useState(0);
  const [page, setPage] = useState(1);

  useEffect(() => {
    try {
      storage.set(STORAGE_KEYS.statsRange, { range } satisfies StoredRange);
    } catch {
      // ignore
    }
  }, [range]);

  const statsQuery = useQuery({
    queryKey: ['study', 'stats', range],
    queryFn: () => studyService.getStats(range),
    staleTime: QUERY_STALE_TIME.medium,
  });

  const coursesQuery = useQuery({
    queryKey: ['courses', 'enrolled'],
    queryFn: () => coursesService.getEnrolled(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const sessionFilters = useMemo<StudySessionFilters>(
    () => ({
      courseId: courseId as StudySessionFilters['courseId'],
      resourceType: resourceType,
      minMinutes: minMinutes > 0 ? minMinutes : undefined,
    }),
    [courseId, resourceType, minMinutes],
  );

  const stats = statsQuery.data;

  const exportCsv = async () => {
    try {
      const csv = await studyService.exportCsv(sessionFilters);
      // Thêm BOM để Excel đọc đúng tiếng Việt
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `thoi-gian-hoc-${range}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('exportDone'));
    } catch {
      toast.error(t('exportFailed'));
    }
  };

  const trendPositive = (stats?.vsPreviousPeriodPercent ?? 0) >= 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button variant="outline" className="gap-1.5" onClick={exportCsv}>
            <Download className="size-4" aria-hidden="true" />
            {t('exportCsv')}
          </Button>
        }
      />

      <Tabs value={range} onValueChange={(value) => setRange(value as StudyTimeStats['range'])}>
        <TabsList>
          <TabsTrigger value="7d">{t('ranges.7d')}</TabsTrigger>
          <TabsTrigger value="30d">{t('ranges.30d')}</TabsTrigger>
          <TabsTrigger value="90d">{t('ranges.90d')}</TabsTrigger>
          <TabsTrigger value="semester">{t('ranges.semester')}</TabsTrigger>
        </TabsList>
      </Tabs>

      {statsQuery.isPending || !stats ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          {/* ------------------------------- Chỉ số ------------------------------- */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <MetricCard
              icon={<Clock3 className="size-4" aria-hidden="true" />}
              label={t('metrics.total')}
              value={formatMinutes(stats.totalMinutes)}
              hint={t('metrics.sessionsHint', { count: stats.totalSessions })}
            />
            <MetricCard
              icon={<Timer className="size-4" aria-hidden="true" />}
              label={t('metrics.average')}
              value={formatMinutes(stats.averageMinutesPerDay)}
              hint={t('metrics.targetHint', { target: stats.targetMinutesPerDay })}
            />
            <MetricCard
              icon={<Target className="size-4" aria-hidden="true" />}
              label={t('metrics.achievement')}
              value={`${stats.achievementPercent}%`}
              hint={
                <span className={cn('flex items-center gap-1', trendPositive ? 'text-success' : 'text-destructive')}>
                  {trendPositive ? <TrendingUp className="size-3" aria-hidden="true" /> : <TrendingDown className="size-3" aria-hidden="true" />}
                  {t('metrics.vsPrevious', { percent: Math.abs(stats.vsPreviousPeriodPercent) })}
                </span>
              }
            />
            <MetricCard
              icon={<Flame className="size-4" aria-hidden="true" />}
              label={t('metrics.longest')}
              value={formatMinutes(stats.longestSessionMinutes)}
              hint={t('metrics.longestHint')}
            />
            <MetricCard
              icon={<Gauge className="size-4" aria-hidden="true" />}
              label={t('metrics.focusScore')}
              value={`${stats.focusScore}`}
              hint={t('metrics.focusHint')}
            />
            <MetricCard
              icon={<AreaChart className="size-4" aria-hidden="true" />}
              label={t('metrics.activeDays')}
              value={String((stats.daily ?? []).filter((day) => day.minutes > 0).length)}
              hint={t('metrics.activeDaysHint', { total: (stats.daily ?? []).length })}
            />
          </div>

          {/* ------------------------------- Biểu đồ ------------------------------- */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <DailyStudyArea daily={stats.daily ?? []} targetMinutesPerDay={stats.targetMinutesPerDay ?? 90} />
            </div>
            <ByCourseChart byCourse={stats.byCourse ?? []} />
            <ByResourceTypeChart byResourceType={stats.byResourceType ?? []} />
            <ByHourChart byHour={stats.byHour ?? []} />
            <ByWeekdayChart byWeekday={stats.byWeekday ?? []} />
          </div>
        </>
      )}

      {/* ---------------------------- Danh sách phiên ---------------------------- */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
          <p className="text-sm font-medium">{t('sessions.filterTitle')}</p>

          <Select
            value={courseId}
            onValueChange={(value) => {
              setCourseId(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="sm:ml-auto sm:w-[220px]" aria-label={t('sessions.courseFilter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('sessions.allCourses')}</SelectItem>
              {(coursesQuery.data ?? []).map((course) => (
                <SelectItem key={course.id} value={course.id}>
                  {course.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={resourceType}
            onValueChange={(value) => {
              setResourceType(value as (typeof RESOURCE_TYPES)[number]);
              setPage(1);
            }}
          >
            <SelectTrigger className="sm:w-[180px]" aria-label={t('sessions.typeFilter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESOURCE_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type === 'all' ? t('sessions.allTypes') : t(`resourceTypes.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              value={minMinutes}
              onChange={(event) => {
                setMinMinutes(Math.max(0, Number(event.target.value) || 0));
                setPage(1);
              }}
              aria-label={t('sessions.minMinutes')}
              className="h-9 w-24"
            />
            <span className="whitespace-nowrap text-xs text-muted-foreground">{t('sessions.minutesLabel')}</span>
          </div>
        </div>

        {stats ? (
          <p className="text-xs text-muted-foreground">
            {t('sessions.summary', {
              count: formatNumber(stats.totalSessions),
              minutes: formatMinutes(stats.totalMinutes),
            })}
          </p>
        ) : null}

        <StudySessionTable filters={sessionFilters} page={page} onPageChange={setPage} />
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {icon}
          {label}
        </p>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        {typeof hint === 'string' ? (
          <Badge variant="secondary" className="font-normal">
            {hint}
          </Badge>
        ) : (
          <p className="text-xs text-muted-foreground">{hint}</p>
        )}
      </CardContent>
    </Card>
  );
}
