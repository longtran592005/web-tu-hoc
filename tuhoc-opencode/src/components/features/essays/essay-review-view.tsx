'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, ClipboardCheck, GraduationCap, Search, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { coursesService, essaysService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { ListSkeleton } from '@/components/common/skeletons';
import { useAuth } from '@/hooks/use-auth';
import { EssayReviewDialog } from './essay-review-dialog';
import type { EssayReviewItem } from '@/types';

const STATUS_CLASS: Record<EssayReviewItem['status'], string> = {
  draft: 'border-border bg-muted text-muted-foreground',
  submitted: 'border-info/40 bg-info/10 text-info',
  'ai-graded': 'border-violet/40 bg-violet/10 text-violet',
  graded: 'border-success/40 bg-success/10 text-success',
  reopened: 'border-warning/50 bg-warning/15 text-warning-foreground',
};

/**
 * **Hàng đợi duyệt bài tự luận** `/essays/review` (mốc 5, mục 5 — giảng viên).
 *
 * Giảng viên lọc theo môn/lớp/trạng thái, mở từng bài để xem bài làm và điểm AI song
 * song, sửa tiêu chí rồi chốt điểm chính thức.
 */
export function EssayReviewView() {
  const t = useTranslations('essays.review');
  const router = useRouter();
  const { hasPermission, initialized } = useAuth();
  const canGrade = hasPermission('practice:essay-grade');

  const [courseId, setCourseId] = useState<string>('all');
  const [status, setStatus] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<EssayReviewItem | null>(null);

  const queueQuery = useQuery({
    queryKey: ['essays', 'review-queue'],
    queryFn: () => essaysService.listReviewQueue(),
    staleTime: QUERY_STALE_TIME.short,
    enabled: canGrade,
    retry: false,
  });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const items = useMemo(() => {
    const all = queueQuery.data ?? [];
    const keyword = search.trim().toLowerCase();
    return all.filter((item) => {
      if (courseId !== 'all' && item.courseId !== courseId) return false;
      if (status !== 'all' && item.status !== status) return false;
      if (keyword) {
        const haystack = `${item.studentName} ${item.studentCode} ${item.className} ${item.assignmentTitle}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }, [queueQuery.data, courseId, status, search]);

  const counts = useMemo(() => {
    const all = queueQuery.data ?? [];
    return {
      pending: all.filter((item) => item.status !== 'graded').length,
      graded: all.filter((item) => item.status === 'graded').length,
      students: new Set(all.map((item) => item.studentId)).size,
    };
  }, [queueQuery.data]);

  if (initialized && !canGrade) {
    return <ForbiddenView />;
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="-ms-2" onClick={() => router.push('/essays')}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('back')}
      </Button>

      <PageHeader title={t('title')} description={t('subtitle')} eyebrow={t('eyebrow')} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('summary.pending')} value={counts.pending} accent="warning" icon={<ClipboardCheck className="size-4" />} />
        <StatCard label={t('summary.graded')} value={counts.graded} accent="success" icon={<GraduationCap className="size-4" />} />
        <StatCard label={t('summary.students')} value={counts.students} accent="info" icon={<Users className="size-4" />} />
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="review-search">{t('filters.search')}</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="review-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('filters.searchPlaceholder')}
                  aria-label={t('filters.search')}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="review-course">{t('filters.course')}</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger id="review-course">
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
              <Label htmlFor="review-status">{t('filters.status')}</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="review-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filters.allStatuses')}</SelectItem>
                  <SelectItem value="submitted">{t('status.submitted')}</SelectItem>
                  <SelectItem value="ai-graded">{t('status.ai-graded')}</SelectItem>
                  <SelectItem value="graded">{t('status.graded')}</SelectItem>
                  <SelectItem value="reopened">{t('status.reopened')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {queueQuery.isPending ? (
            <ListSkeleton rows={5} />
          ) : queueQuery.isError ? (
            <ErrorState error={queueQuery.error} onRetry={() => void queueQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="size-6" />}
              title={t('empty.title')}
              description={t('empty.description')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm" aria-label={t('tableCaption')}>
                <caption className="sr-only">{t('tableCaption')}</caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="px-2 py-2">
                      {t('columns.student')}
                    </th>
                    <th scope="col" className="px-2 py-2">
                      {t('columns.assignment')}
                    </th>
                    <th scope="col" className="px-2 py-2">
                      {t('columns.submittedAt')}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right">
                      {t('columns.aiScore')}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right">
                      {t('columns.finalScore')}
                    </th>
                    <th scope="col" className="px-2 py-2">
                      {t('columns.status')}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right">
                      <span className="sr-only">{t('columns.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.submissionId} className="border-b border-border/60">
                      <td className="px-2 py-2">
                        <p className="font-medium">{item.studentName}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.studentCode} · {item.className}
                        </p>
                      </td>
                      <td className="px-2 py-2">
                        <p className="truncate">{item.assignmentTitle}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.courseName} · {t('version', { version: item.version })} · {t('words', { count: item.wordCount })}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{formatDateTime(item.submittedAt)}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-violet">
                        {item.aiScore !== undefined ? item.aiScore : '—'}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums font-medium">
                        {item.finalScore !== undefined ? item.finalScore : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <Badge variant="outline" className={cn('font-normal', STATUS_CLASS[item.status])}>
                          {t(`status.${item.status}`)}
                        </Badge>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <Button size="sm" variant={item.status === 'graded' ? 'outline' : 'default'} onClick={() => setSelected(item)}>
                          {item.status === 'graded' ? t('view') : t('grade')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <EssayReviewDialog
        item={selected}
        onClose={() => setSelected(null)}
        onGraded={() => void queueQuery.refetch()}
      />
    </div>
  );
}
