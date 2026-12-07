'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { CalendarClock, ClipboardCheck, FileText, Search, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { coursesService, essaysService } from '@/services';
import { useAuth } from '@/hooks/use-auth';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { ListSkeleton } from '@/components/common/skeletons';
import type { EssayFilters, EssayListItem } from '@/types';

const STATUS_CLASS: Record<EssayListItem['progressStatus'], string> = {
  'not-submitted': 'border-border bg-muted text-muted-foreground',
  submitted: 'border-info/40 bg-info/10 text-info',
  graded: 'border-success/40 bg-success/10 text-success',
};

/**
 * **Danh sách bài tự luận** `/essays` (mốc 5, mục 5).
 *
 * Sinh viên thấy đề bài theo môn, hạn nộp, trạng thái nộp và điểm chính thức; giảng
 * viên có lối vào nhanh **hàng đợi duyệt**.
 */
export function EssaysView() {
  const t = useTranslations('essays');
  const router = useRouter();
  const { hasPermission } = useAuth();
  const canGrade = hasPermission('practice:essay-grade');

  const [filters, setFilters] = useState<EssayFilters>({ sortBy: 'due' });
  const { query: search, setQuery: setSearch, debouncedQuery } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });

  const effectiveFilters = useMemo<EssayFilters>(
    () => ({ ...filters, search: debouncedQuery.trim() || undefined }),
    [filters, debouncedQuery],
  );

  const assignmentsQuery = useQuery({
    queryKey: ['essays', 'list', effectiveFilters],
    queryFn: () => essaysService.listAssignments(effectiveFilters),
    staleTime: QUERY_STALE_TIME.short,
  });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const items = useMemo(() => assignmentsQuery.data ?? [], [assignmentsQuery.data]);
  const counts = useMemo(
    () => ({
      notSubmitted: items.filter((item) => item.progressStatus === 'not-submitted').length,
      submitted: items.filter((item) => item.progressStatus === 'submitted').length,
      graded: items.filter((item) => item.progressStatus === 'graded').length,
    }),
    [items],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        eyebrow={t('eyebrow')}
        actions={
          canGrade ? (
            <Button variant="outline" onClick={() => router.push('/essays/review')}>
              <ClipboardCheck className="size-4" aria-hidden="true" />
              {t('reviewQueue')}
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('summary.notSubmitted')} value={counts.notSubmitted} accent="warning" />
        <StatCard label={t('summary.submitted')} value={counts.submitted} accent="info" />
        <StatCard label={t('summary.graded')} value={counts.graded} accent="success" />
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="essay-search">{t('filters.search')}</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="essay-search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                  }}
                  placeholder={t('filters.searchPlaceholder')}
                  aria-label={t('filters.search')}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="essay-course">{t('filters.course')}</Label>
              <Select
                value={filters.courseId ?? 'all'}
                onValueChange={(value) => setFilters((previous) => ({ ...previous, courseId: value as EssayFilters['courseId'] }))}
              >
                <SelectTrigger id="essay-course">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filters.allCourses')}</SelectItem>
                  {(coursesQuery.data ?? []).map((course) => (
                    <SelectItem key={course.id} value={course.id}>
                      {course.shortName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="essay-status">{t('filters.status')}</Label>
              <Select
                value={filters.status ?? 'all'}
                onValueChange={(value) => setFilters((previous) => ({ ...previous, status: value as EssayFilters['status'] }))}
              >
                <SelectTrigger id="essay-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filters.allStatuses')}</SelectItem>
                  <SelectItem value="not-submitted">{t('progress.not-submitted')}</SelectItem>
                  <SelectItem value="submitted">{t('progress.submitted')}</SelectItem>
                  <SelectItem value="graded">{t('progress.graded')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="essay-sort">{t('filters.sort')}</Label>
              <Select
                value={filters.sortBy ?? 'due'}
                onValueChange={(value) => setFilters((previous) => ({ ...previous, sortBy: value as EssayFilters['sortBy'] }))}
              >
                <SelectTrigger id="essay-sort">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="due">{t('sort.due')}</SelectItem>
                  <SelectItem value="recent">{t('sort.recent')}</SelectItem>
                  <SelectItem value="score">{t('sort.score')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {assignmentsQuery.isPending ? (
            <ListSkeleton rows={5} />
          ) : assignmentsQuery.isError ? (
            <ErrorState error={assignmentsQuery.error} onRetry={() => void assignmentsQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<FileText className="size-6" />}
              title={t('empty.title')}
              description={t('empty.description')}
            />
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id}>
                  <Card className="transition-shadow hover:shadow-soft">
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold">{item.title}</h3>
                          <Badge variant="outline" className={cn('font-normal', STATUS_CLASS[item.progressStatus])}>
                            {t(`progress.${item.progressStatus}`)}
                          </Badge>
                          {item.latestStatus === 'ai-graded' ? (
                            <Badge variant="outline" className="border-violet/40 bg-violet/10 font-normal text-violet">
                              <Sparkles className="size-3" aria-hidden="true" />
                              {t('aiGraded')}
                            </Badge>
                          ) : null}
                          {item.isOverdue && item.progressStatus === 'not-submitted' ? (
                            <Badge variant="outline" className="border-destructive/40 bg-destructive/10 font-normal text-destructive">
                              {t('overdue')}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.courseShortName}
                          {item.chapterTitle ? ` · ${item.chapterTitle}` : ''} · {t('wordRange', { min: item.wordLimitMin, max: item.wordLimitMax })}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3" aria-hidden="true" />
                            {t('due', { date: formatDate(item.dueDate) })}
                          </span>
                          <span>
                            {item.daysLeft >= 0 ? t('daysLeft', { count: item.daysLeft }) : t('daysOver', { count: Math.abs(item.daysLeft) })}
                          </span>
                          <span>{t('submissionCount', { count: item.submissionCount, max: item.maxSubmissions })}</span>
                          {item.score !== undefined ? (
                            <span className="font-medium text-success">{t('officialScore', { score: item.score, max: item.maxScore })}</span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          size="sm"
                          variant={item.progressStatus === 'not-submitted' ? 'default' : 'outline'}
                          onClick={() => router.push(`/essays/${item.id}`)}
                        >
                          {item.progressStatus === 'not-submitted' ? t('actions.start') : t('actions.open')}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
