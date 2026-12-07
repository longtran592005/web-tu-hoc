'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { ClipboardCheck, Compass, Info, Play, RotateCcw, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { placementService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { PlacementResultPanel } from './placement-result-panel';
import type { PlacementResult } from '@/types';

/**
 * Trang **kiểm tra đầu vào** (mốc 4, mục 3).
 *
 * Mỗi môn có một bài kiểm tra thích ứng: làm được **làm tiếp** nếu bỏ dở, và mỗi
 * kết quả cho ra mức năng lực, điểm yếu kèm tài liệu gợi ý, cùng nút sinh lộ trình.
 */
export function PlacementView() {
  const t = useTranslations('placement');
  const router = useRouter();
  const [openedResult, setOpenedResult] = useState<PlacementResult | null>(null);

  const testsQuery = useQuery({
    queryKey: ['placement', 'tests'],
    queryFn: () => placementService.listTests(),
    staleTime: QUERY_STALE_TIME.short,
  });
  const resultsQuery = useQuery({
    queryKey: ['placement', 'results'],
    queryFn: () => placementService.listResults(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const results = resultsQuery.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title={t('title')} description={t('subtitle')} />

      <div className="flex items-start gap-2 rounded-xl border border-info/40 bg-info/10 p-3 text-xs text-info">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>{t('rulesHint')}</p>
      </div>

      {testsQuery.isPending ? (
        <ListSkeleton rows={4} />
      ) : (testsQuery.data ?? []).length === 0 ? (
        <EmptyState icon={<ClipboardCheck className="size-6" />} title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(testsQuery.data ?? []).map((test) => (
            <Card key={test.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3 p-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{test.title}</p>
                  <p className="text-xs text-muted-foreground">{test.courseName}</p>
                </div>
                <p className="line-clamp-3 text-xs text-muted-foreground">{test.description}</p>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <Badge variant="outline" className="font-normal">
                    {t('questionCount', { count: test.questionCount })}
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {t('duration', { minutes: test.durationMinutes })}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      test.status === 'completed'
                        ? 'border-success/50 font-normal text-success'
                        : test.status === 'in-progress'
                          ? 'border-warning/50 font-normal text-warning-foreground'
                          : 'font-normal'
                    }
                  >
                    {t(`status.${test.status}`)}
                  </Badge>
                  {test.lastScore !== undefined ? (
                    <Badge variant="secondary" className="font-normal">
                      {t('lastScore', { score: Math.round(test.lastScore) })}
                    </Badge>
                  ) : null}
                </div>

                <div className="mt-auto flex flex-wrap gap-2">
                  <Button
                    className="flex-1 gap-1.5"
                    onClick={() => router.push(`/placement/${test.id}`)}
                  >
                    {test.status === 'in-progress' ? (
                      <>
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        {t('resume')}
                      </>
                    ) : (
                      <>
                        <Play className="size-3.5" aria-hidden="true" />
                        {test.status === 'completed' ? t('retake') : t('start')}
                      </>
                    )}
                  </Button>
                  {test.status === 'completed' ? (
                    <Button
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => {
                        const found = results.find((result) => result.testId === test.id) ?? null;
                        setOpenedResult(found);
                      }}
                    >
                      <Compass className="size-3.5" aria-hidden="true" />
                      {t('viewResult')}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <Sparkles className="size-4 text-violet-500" aria-hidden="true" />
            {t('resultsTitle')}
          </h2>
          <Badge variant="secondary" className="font-normal">
            {t('resultsCount', { count: results.length })}
          </Badge>
        </div>

        {results.length === 0 ? (
          <EmptyState icon={<Compass className="size-6" />} title={t('noResultsTitle')} description={t('noResultsDescription')} />
        ) : (
          <div className="space-y-3">
            {results.map((result) => (
              <button
                key={result.testId}
                type="button"
                onClick={() => setOpenedResult(result)}
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent/40"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{result.courseName}</span>
                  <span className="block text-xs text-muted-foreground">{formatDateTime(result.completedAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant="outline" className="font-normal">
                    {t('levelBadge', { level: t(`result.level.${result.level}`) })}
                  </Badge>
                  <Badge variant="secondary" className="font-normal tabular-nums">
                    {Math.round(result.percentage)}%
                  </Badge>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <Dialog open={Boolean(openedResult)} onOpenChange={(open) => { if (!open) setOpenedResult(null); }}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{openedResult ? t('dialogTitle', { course: openedResult.courseName }) : ''}</DialogTitle>
          </DialogHeader>
          {openedResult ? <PlacementResultPanel result={openedResult} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
