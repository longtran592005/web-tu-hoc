'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, CalendarClock, FileCheck2, Info, Sparkles, Target } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { essaysService } from '@/services';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AiActionButton } from '@/components/common/ai-action-button';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState } from '@/components/common/error-state';
import { MarkdownContent } from '@/components/common/markdown-content';
import { PageHeader } from '@/components/common/page-header';
import { CardSkeleton } from '@/components/common/skeletons';
import { StudyStatusBadge } from '@/components/common/study-status-badge';
import { EssayAiFeedbackPanel } from './essay-ai-feedback-panel';
import { EssayComposer } from './essay-composer';
import { EssaySubmissionHistory } from './essay-submission-history';
import { RubricTable } from './essay-rubric-table';
import type { EssaySubmission } from '@/types';

const STATUS_CLASS: Record<EssaySubmission['status'], string> = {
  draft: 'border-border bg-muted text-muted-foreground',
  submitted: 'border-info/40 bg-info/10 text-info',
  'ai-graded': 'border-violet/40 bg-violet/10 text-violet',
  graded: 'border-success/40 bg-success/10 text-success',
  reopened: 'border-warning/50 bg-warning/15 text-warning-foreground',
};

export interface EssayDetailViewProps {
  assignmentId: string;
}

/**
 * Trang **một đề tự luận** `/essays/[assignmentId]` (mốc 5, mục 5): đề bài + rubric,
 * trình soạn Markdown, tự kiểm tra miễn phí, phản hồi AI theo rubric (tốn 1 lượt),
 * điểm chính thức của giảng viên và lịch sử phiên bản.
 */
export function EssayDetailView({ assignmentId }: EssayDetailViewProps) {
  const t = useTranslations('essays.detail');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [aiConfirmOpen, setAiConfirmOpen] = useState(false);

  const assignmentQuery = useQuery({
    queryKey: ['essays', 'assignment', assignmentId],
    queryFn: () => essaysService.getAssignment(assignmentId),
    staleTime: QUERY_STALE_TIME.short,
  });
  const submissionsQuery = useQuery({
    queryKey: ['essays', 'my-submissions', assignmentId],
    queryFn: () => essaysService.listMySubmissions(assignmentId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const assignment = assignmentQuery.data ?? undefined;
  const submissions = submissionsQuery.data ?? [];
  const latest = submissions[0] ?? null;

  const tracker = useStudyTracker({
    resourceId: assignmentId,
    resourceTitle: assignment?.title ?? '',
    resourceType: 'essay',
    courseId: assignment?.courseId,
    enabled: Boolean(assignment),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['essays', 'my-submissions', assignmentId] });
    void queryClient.invalidateQueries({ queryKey: ['essays', 'list'] });
  };

  const aiFeedbackMutation = useMutation({
    mutationFn: (submissionId: string) =>
      essaysService.requestAiFeedback({ submissionId, confirmCost: true }),
    onSuccess: (feedback) => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] });
      if (feedback.outOfQuota) toast.warning(t('aiOutOfQuota'));
      else if (feedback.fromCache) toast.success(t('aiCache'));
      else toast.success(t('aiSuccess', { remaining: feedback.quotaRemaining }));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t('aiFailed')),
  });

  if (assignmentQuery.isPending) {
    return (
      <div className="space-y-4">
        <CardSkeleton lines={3} />
        <CardSkeleton lines={8} />
      </div>
    );
  }

  if (assignmentQuery.isError || !assignment) {
    return <ErrorState error={assignmentQuery.error} onRetry={() => void assignmentQuery.refetch()} />;
  }

  const aiFeedback = latest?.aiFeedback;
  const aiBilled = !aiFeedback;
  const overdue = new Date(assignment.dueDate).getTime() < Date.now();

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ms-2" onClick={() => router.push('/essays')}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('back')}
      </Button>

      <PageHeader
        title={assignment.title}
        eyebrow={`${assignment.courseShortName}${assignment.chapterTitle ? ` · ${assignment.chapterTitle}` : ''}`}
        description={t('description', {
          score: assignment.maxScore,
          min: assignment.wordLimitMin,
          max: assignment.wordLimitMax,
        })}
        actions={
          <>
            <StudyStatusBadge reason={tracker.pauseReason} />
            <Badge
              variant="outline"
              className={cn(
                'gap-1 font-normal',
                overdue || assignment.status === 'closed'
                  ? 'border-destructive/40 bg-destructive/10 text-destructive'
                  : 'border-warning/50 bg-warning/15 text-warning-foreground',
              )}
            >
              <CalendarClock className="size-3" aria-hidden="true" />
              {assignment.status === 'closed' ? t('closed') : t('due', { date: formatDateTime(assignment.dueDate) })}
            </Badge>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t('composerTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <EssayComposer
                assignment={assignment}
                submissionCount={submissions.length}
                latestSubmission={latest}
                onSubmitted={() => {
                  invalidate();
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Sparkles className="size-4 text-violet" aria-hidden="true" />
                {t('aiTitle')}
              </CardTitle>
              {latest ? (
                <AiActionButton
                  size="sm"
                  billed={aiBilled}
                  hint={aiFeedback ? t('aiHintCached') : t('aiHint')}
                  disabled={aiFeedbackMutation.isPending || !assignment.allowAiFeedback}
                  onClick={() => setAiConfirmOpen(true)}
                >
                  {aiFeedbackMutation.isPending ? t('aiSending') : aiFeedback ? t('aiRefetch') : t('aiAction')}
                </AiActionButton>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {!assignment.allowAiFeedback ? (
                <p className="text-xs text-muted-foreground">{t('aiDisabled')}</p>
              ) : !latest ? (
                <p className="text-xs text-muted-foreground">{t('aiBeforeSubmit')}</p>
              ) : aiFeedback ? (
                <EssayAiFeedbackPanel feedback={aiFeedback} rubric={assignment.rubric} />
              ) : (
                <p className="text-xs text-muted-foreground">{t('aiEmpty')}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t('historyTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <EssaySubmissionHistory submissions={submissions} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t('promptTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <MarkdownContent content={assignment.description} />
              {assignment.materials.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('materials')}</p>
                  <ul className="space-y-1 text-sm">
                    {assignment.materials.map((material) => (
                      <li key={material.title} className="flex flex-wrap items-center gap-2">
                        <span>{material.title}</span>
                        {material.documentId ? (
                          <Button
                            size="sm"
                            variant="link"
                            className="h-auto p-0 text-xs"
                            onClick={() => router.push(`/documents/${material.documentId}`)}
                          >
                            {t('openMaterial')}
                          </Button>
                        ) : material.url ? (
                          <a className="text-xs text-primary hover:underline" href={material.url} target="_blank" rel="noreferrer">
                            {t('openMaterial')}
                          </a>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Target className="size-4 text-primary" aria-hidden="true" />
                {t('rubricTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <RubricTable criteria={assignment.rubric} scores={latest?.rubricScores} />
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>{t('rubricRules', { min: assignment.wordLimitMin, max: assignment.wordLimitMax })}</p>
                {assignment.requiredKeywords.length > 0 ? (
                  <p>{t('keywords', { list: assignment.requiredKeywords.join(', ') })}</p>
                ) : null}
                {assignment.requiredSections.length > 0 ? (
                  <p>{t('sections', { list: assignment.requiredSections.join(', ') })}</p>
                ) : null}
                <p>{t('minReferences', { count: assignment.minReferences })}</p>
              </div>
            </CardContent>
          </Card>

          {latest && latest.status === 'graded' && latest.score !== undefined ? (
            <Card className="border-success/30">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <FileCheck2 className="size-4 text-success" aria-hidden="true" />
                  {t('officialTitle')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <p className="text-2xl font-semibold tabular-nums">
                  {latest.score}
                  <span className="text-sm font-normal text-muted-foreground">/{latest.maxScore}</span>
                </p>
                {latest.overallComment ? <p className="text-sm text-muted-foreground">{latest.overallComment}</p> : null}
                <p className="text-xs text-muted-foreground">
                  {t('gradedBy', { name: latest.gradedByName ?? '—', time: latest.gradedAt ? formatDateTime(latest.gradedAt) : '—' })}
                </p>
                {latest.aiFeedback && latest.aiFeedback.overallScore !== latest.score ? (
                  <p className="flex items-start gap-2 rounded-lg border border-info/30 bg-info/5 p-2 text-xs text-muted-foreground">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-info" aria-hidden="true" />
                    {t('scoreDifference', { ai: latest.aiFeedback.overallScore, official: latest.score })}
                  </p>
                ) : null}
                {latest.teacherAdjusted ? (
                  <Badge variant="outline" className="border-warning/50 bg-warning/15 font-normal text-warning-foreground">
                    {t('teacherAdjusted')}
                  </Badge>
                ) : null}

                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('gradeHistory')}</p>
                  <ul className="space-y-2">
                    {latest.gradeHistory.map((revision) => (
                      <li key={revision.id} className="space-y-0.5 text-xs">
                        <p className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-normal">
                            {t(`revisionKind.${revision.kind}`)}
                          </Badge>
                          <span className="font-medium tabular-nums">
                            {revision.totalScore}/{latest.maxScore}
                          </span>
                          <span className="text-muted-foreground">{revision.byName}</span>
                          <span className="text-muted-foreground">{formatDateTime(revision.at)}</span>
                        </p>
                        {revision.comment ? <p className="text-muted-foreground">{revision.comment}</p> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ) : latest ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">{t('statusTitle')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                <Badge variant="outline" className={cn('font-normal', STATUS_CLASS[latest.status])}>
                  {t(`submissionStatus.${latest.status}`)}
                </Badge>
                <p className="text-xs text-muted-foreground">{t('awaitingGrade')}</p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={aiConfirmOpen}
        onOpenChange={setAiConfirmOpen}
        title={t('aiConfirm.title')}
        description={
          <span className="block space-y-2 text-start">
            <span className="block">{t('aiConfirm.description')}</span>
            <span className="block text-xs text-muted-foreground">{t('aiConfirm.referenceNote')}</span>
          </span>
        }
        confirmLabel={t('aiConfirm.action')}
        loading={aiFeedbackMutation.isPending}
        onConfirm={() => {
          setAiConfirmOpen(false);
          if (latest) aiFeedbackMutation.mutate(latest.id);
        }}
      />
    </div>
  );
}
