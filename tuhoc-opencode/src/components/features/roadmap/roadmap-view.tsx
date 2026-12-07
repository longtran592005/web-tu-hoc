'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Compass,
  Flag,
  Gauge,
  History,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDate, formatDurationShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { roadmapService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { RoadmapGoalForm } from './roadmap-goal-form';
import { RoadmapTimeline, roadmapItemHref } from './roadmap-timeline';
import { RoadmapTuneDialog } from './roadmap-tune-dialog';
import type { GenerateRoadmapPayload, LearningPath, RoadmapItem } from '@/types';

/**
 * Trang **lộ trình học cá nhân hoá** (mốc 4, mục 4).
 *
 * Luồng chính:
 * 1. Chưa có lộ trình ⇒ chọn mục tiêu và sinh bằng **luật thuần (miễn phí)**.
 * 2. Đã có ⇒ dòng thời gian theo tuần, đánh dấu hoàn thành, kéo–thả sắp xếp lại
 *    (cảnh báo nếu vi phạm tiên quyết), **Tạo lại lộ trình** (miễn phí) và
 *    **Tinh chỉnh bằng AI** (tốn 1 lượt, có hộp thoại xác nhận).
 */
export function RoadmapView() {
  const t = useTranslations('roadmap');
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [violations, setViolations] = useState<
    Array<{ prerequisiteItemId: string; dependentItemId: string; message: string }>
  >([]);
  const [localPaths, setLocalPaths] = useState<LearningPath[] | null>(null);

  const goalsQuery = useQuery({
    queryKey: ['roadmap', 'goals'],
    queryFn: () => roadmapService.listGoals(),
    staleTime: QUERY_STALE_TIME.long,
  });
  const pathsQuery = useQuery({
    queryKey: ['roadmap', 'paths'],
    queryFn: () => roadmapService.listPaths(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const paths = useMemo(() => localPaths ?? pathsQuery.data ?? [], [localPaths, pathsQuery.data]);

  useEffect(() => {
    if (selectedPathId || paths.length === 0) return;
    const active = paths.find((path) => path.status === 'active') ?? paths[0];
    setSelectedPathId(active.id);
  }, [selectedPathId, paths]);

  const activePath = useMemo(
    () => paths.find((path) => path.id === selectedPathId) ?? null,
    [paths, selectedPathId],
  );

  const progressQuery = useQuery({
    queryKey: ['roadmap', 'progress', activePath?.id],
    queryFn: () => roadmapService.getProgress(activePath?.id),
    enabled: Boolean(activePath),
    staleTime: QUERY_STALE_TIME.short,
  });

  /** Đồng bộ danh sách lộ trình cục bộ sau mỗi thao tác ghi để UI phản hồi ngay */
  const commit = (updated: LearningPath) => {
    setLocalPaths((previous) => {
      const base = previous ?? pathsQuery.data ?? [];
      return base.map((path) => (path.id === updated.id ? updated : path));
    });
    void queryClient.invalidateQueries({ queryKey: ['roadmap'] });
  };

  const generateMutation = useMutation({
    mutationFn: (payload: GenerateRoadmapPayload) => roadmapService.generate(payload),
    onSuccess: (created) => {
      setLocalPaths((previous) => [...(previous ?? pathsQuery.data ?? []), created]);
      setSelectedPathId(created.id);
      toast.success(t('generated', { title: created.title }));
      void queryClient.invalidateQueries({ queryKey: ['roadmap'] });
    },
    onError: () => toast.error(t('generateFailed')),
  });

  const regenerateMutation = useMutation({
    mutationFn: (pathId: string) => roadmapService.regenerate(pathId),
    onSuccess: (updated) => {
      commit(updated);
      setViolations([]);
      toast.success(t('regenerated'));
      setRegenerateOpen(false);
    },
    onError: () => toast.error(t('regenerateFailed')),
  });

  const toggleMutation = useMutation({
    mutationFn: (payload: { pathId: string; itemId: string; completed: boolean }) =>
      roadmapService.toggleItem(payload),
    onSuccess: (updated, variables) => {
      commit(updated);
      setPendingItemId(null);
      const item = variables.completed ? t('itemCompleted') : t('itemReopened');
      toast.success(item);
    },
    onError: () => {
      setPendingItemId(null);
      toast.error(t('toggleFailed'));
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (payload: { milestoneId: string; orderedItemIds: string[] }) =>
      roadmapService.reorder({ pathId: activePath?.id ?? '', ...payload }),
    onSuccess: ({ path, violations: found }) => {
      commit(path);
      setViolations(found);
      if (found.length === 0) toast.success(t('reordered'));
    },
    onError: () => toast.error(t('reorderFailed')),
  });

  const statusMutation = useMutation({
    mutationFn: (status: LearningPath['status']) =>
      roadmapService.updateStatus({ pathId: activePath?.id ?? '', status }),
    onSuccess: (updated) => {
      commit(updated);
      toast.success(updated.status === 'paused' ? t('paused') : t('resumed'));
    },
    onError: () => toast.error(t('statusFailed')),
  });

  const deleteMutation = useMutation({
    mutationFn: (pathId: string) => roadmapService.deletePath(pathId),
    onSuccess: () => {
      const next = paths.filter((path) => path.id !== selectedPathId);
      setLocalPaths(next);
      setSelectedPathId(next[0]?.id ?? null);
      setDeleteOpen(false);
      toast.success(t('deleted'));
    },
    onError: () => toast.error(t('deleteFailed')),
  });

  const openItem = (item: RoadmapItem) => {
    const href = roadmapItemHref(item);
    if (href) router.push(href);
    else toast.info(t('openItemHint'));
  };

  if (pathsQuery.isPending || goalsQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('title')} description={t('subtitle')} />
        <ListSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          paths.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={selectedPathId ?? ''} onValueChange={(value) => { setSelectedPathId(value); setViolations([]); }}>
                <SelectTrigger className="w-64" aria-label={t('selectPathAria')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {paths.map((path) => (
                    <SelectItem key={path.id} value={path.id}>
                      {t('pathOption', { title: path.title, percent: path.progressPercent })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null
        }
      />

      {paths.length === 0 ? (
        <>
          <EmptyState
            icon={<Compass className="size-6" />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
          />
          <RoadmapGoalForm
            goals={goalsQuery.data ?? []}
            isPending={generateMutation.isPending}
            onGenerate={(input) =>
              generateMutation.mutate({
                goal: input.goal,
                courseIds: [],
                weeklyMinutes: input.weeklyMinutes,
                startDate: input.startDate,
                usePlacementResult: input.usePlacementResult,
              })
            }
          />
        </>
      ) : activePath ? (
        <>
          {paths.length > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs">
              <div className="flex items-center gap-2">
                <History className="size-4 text-primary shrink-0" aria-hidden="true" />
                <span>
                  Các lộ trình của bạn ({paths.length}):{' '}
                  <span className="font-semibold">{activePath.title}</span> ({activePath.progressPercent}%)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {paths
                  .filter((p) => p.id !== activePath.id)
                  .map((otherPath) => (
                    <Button
                      key={otherPath.id}
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1.5"
                      onClick={() => {
                        setSelectedPathId(otherPath.id);
                        setViolations([]);
                        toast.info(`Đã chuyển sang lộ trình: ${otherPath.title}`);
                      }}
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Lấy lại lộ trình: {otherPath.title}
                    </Button>
                  ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="sm:col-span-2">
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <Route className="size-4 text-primary" aria-hidden="true" />
                      {activePath.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('goalLine', { goal: activePath.goalLabel })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        'font-normal',
                        activePath.status === 'active' && 'border-success/50 text-success',
                        activePath.status === 'completed' && 'border-info/50 text-info',
                      )}
                    >
                      {t(`status.${activePath.status}`)}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        'font-normal',
                        activePath.generatedBy === 'ai-tuned' && 'border-violet-400/60 text-violet-600 dark:text-violet-300',
                      )}
                    >
                      {activePath.generatedBy === 'ai-tuned' ? t('generatedBy.ai') : t('generatedBy.rules')}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {t('progressLine', {
                        completed: activePath.completedItems,
                        total: activePath.totalItems,
                      })}
                    </span>
                    <span className="tabular-nums">{activePath.progressPercent}%</span>
                  </div>
                  <Progress value={activePath.progressPercent} aria-label={t('progressAria', { title: activePath.title })} />
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                  <Badge variant="outline" className="gap-1 font-normal">
                    <CalendarRange className="size-3" aria-hidden="true" />
                    {t('dateRange', {
                      from: formatDate(activePath.startDate.slice(0, 10)),
                      to: formatDate(activePath.targetEndDate.slice(0, 10)),
                    })}
                  </Badge>
                  <Badge variant="outline" className="gap-1 font-normal">
                    <Gauge className="size-3" aria-hidden="true" />
                    {t('weeklyLine', { hours: Math.round(activePath.weeklyMinutes / 60) })}
                  </Badge>
                  <Badge variant="outline" className="gap-1 font-normal">
                    <Flag className="size-3" aria-hidden="true" />
                    {t('milestoneLine', { count: activePath.milestones.length })}
                  </Badge>
                </div>

                {activePath.tuneNote ? (
                  <p className="flex items-start gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/5 p-2 text-[11px] text-violet-600 dark:text-violet-300">
                    <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {activePath.tuneNote}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-5">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Compass className="size-3.5" aria-hidden="true" />
                  {t('nextUpTitle')}
                </p>
                {progressQuery.data?.nextItem ? (
                  <>
                    <p className="text-sm font-medium">{progressQuery.data.nextItem.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDurationShort(progressQuery.data.nextItem.estimatedMinutes * 60)}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => openItem(progressQuery.data!.nextItem as RoadmapItem)}
                    >
                      {t('continueStudy')}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </>
                ) : (
                  <p className="flex items-center gap-1.5 text-sm text-success">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    {t('allDone')}
                  </p>
                )}
                {progressQuery.data ? (
                  <p
                    className={cn(
                      'text-[11px]',
                      progressQuery.data.onTrack ? 'text-success' : 'text-warning-foreground',
                    )}
                  >
                    {progressQuery.data.onTrack
                      ? t('onTrackYes')
                      : t('onTrackBehind', { count: progressQuery.data.behindByItems })}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('weekWorkTitle')}</p>
                {progressQuery.data ? (
                  <>
                    <div className="space-y-1.5">
                      <Progress
                        value={
                          progressQuery.data.weeklyMinutes > 0
                            ? (progressQuery.data.studyMinutesThisWeek / progressQuery.data.weeklyMinutes) * 100
                            : 0
                        }
                        aria-label={t('weekWorkAria')}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t('weekWorkLine', {
                          done: progressQuery.data.studyMinutesThisWeek,
                          target: progressQuery.data.weeklyMinutes,
                        })}
                      </p>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {t('estimateFinish', { date: formatDate(progressQuery.data.estimatedFinishDate.slice(0, 10)) })}
                    </p>
                  </>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('actionsTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className="gap-1.5" onClick={() => setRegenerateOpen(true)}>
                <RefreshCw className="size-4" aria-hidden="true" />
                {t('regenerate')}
              </Button>
              <Button
                variant="outline"
                className={cn('gap-1.5', activePath.generatedBy === 'ai-tuned' && 'border-violet-400/60')}
                onClick={() => setTuneOpen(true)}
              >
                <Sparkles className={cn('size-4', activePath.generatedBy === 'ai-tuned' ? 'text-violet-500' : 'text-muted-foreground')} aria-hidden="true" />
                {t('tune.run')}
              </Button>
              <Button
                variant="outline"
                className="gap-1.5"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate(activePath.status === 'paused' ? 'active' : 'paused')}
              >
                {activePath.status === 'paused' ? (
                  <>
                    <Play className="size-4" aria-hidden="true" />
                    {t('resume')}
                  </>
                ) : (
                  <>
                    <Pause className="size-4" aria-hidden="true" />
                    {t('pause')}
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                className="gap-1.5 text-destructive hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {t('delete')}
              </Button>
              <Badge variant="outline" className="gap-1 font-normal text-success">
                <CheckCircle2 className="size-3" aria-hidden="true" />
                {t('freeBadge')}
              </Badge>
            </CardContent>
          </Card>

          <RoadmapTimeline
            path={activePath}
            violations={violations}
            pendingItemId={pendingItemId}
            onToggleItem={(item) => {
              setPendingItemId(item.id);
              toggleMutation.mutate({
                pathId: activePath.id,
                itemId: item.id,
                completed: !item.completed,
              });
            }}
            onReorder={(milestoneId, orderedItemIds) => reorderMutation.mutate({ milestoneId, orderedItemIds })}
            onOpenItem={openItem}
          />

          <details className="rounded-xl border p-3">
            <summary className="cursor-pointer text-sm font-medium">{t('newPathTitle')}</summary>
            <div className="pt-3">
              <RoadmapGoalForm
                goals={goalsQuery.data ?? []}
                isPending={generateMutation.isPending}
                onGenerate={(input) =>
                  generateMutation.mutate({
                    goal: input.goal,
                    courseIds: [],
                    weeklyMinutes: input.weeklyMinutes,
                    startDate: input.startDate,
                    usePlacementResult: input.usePlacementResult,
                  })
                }
              />
            </div>
          </details>

          <RoadmapTuneDialog
            path={activePath}
            open={tuneOpen}
            onOpenChange={setTuneOpen}
            onApplied={(updated) => commit(updated)}
          />

          <ConfirmDialog
            open={regenerateOpen}
            onOpenChange={setRegenerateOpen}
            title={t('regenerateConfirmTitle')}
            description={t('regenerateConfirmDescription')}
            confirmLabel={t('regenerateConfirm')}
            cancelLabel={t('cancel')}
            loading={regenerateMutation.isPending}
            onConfirm={() => regenerateMutation.mutate(activePath.id)}
          />

          <ConfirmDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            title={t('deleteConfirmTitle')}
            description={t('deleteConfirmDescription', { title: activePath.title })}
            confirmLabel={t('deleteConfirm')}
            cancelLabel={t('cancel')}
            destructive
            loading={deleteMutation.isPending}
            onConfirm={() => deleteMutation.mutate(activePath.id)}
          />
        </>
      ) : null}
    </div>
  );
}
