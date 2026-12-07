'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Save, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { essaysService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { MarkdownContent } from '@/components/common/markdown-content';
import { RubricTable } from './essay-rubric-table';
import { EssayAiFeedbackPanel } from './essay-ai-feedback-panel';
import type { EssayReviewItem, RubricScore } from '@/types';

export interface EssayReviewDialogProps {
  item: EssayReviewItem | null;
  onClose: () => void;
  onGraded: () => void;
}

/**
 * Khung **chấm bài tự luận** của giảng viên (mốc 5, mục 5).
 *
 * Giảng viên thấy bài làm và điểm AI **cạnh nhau**, sửa từng tiêu chí, ghi nhận xét rồi
 * **chốt điểm**. Điểm chốt là điểm chính thức; điểm AI luôn được dán nhãn tham khảo và
 * được lưu lại trong lịch sử chấm để đối chiếu sau này.
 */
export function EssayReviewDialog({ item, onClose, onGraded }: EssayReviewDialogProps) {
  const t = useTranslations('essays.review');
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<RubricScore[]>([]);
  const [comment, setComment] = useState('');

  const submissionQuery = useQuery({
    queryKey: ['essays', 'submission', item?.submissionId],
    queryFn: () => essaysService.getSubmission(item?.submissionId ?? ''),
    enabled: Boolean(item),
    staleTime: QUERY_STALE_TIME.short,
  });
  const assignmentQuery = useQuery({
    queryKey: ['essays', 'assignment', item?.assignmentId],
    queryFn: () => essaysService.getAssignment(item?.assignmentId ?? ''),
    enabled: Boolean(item),
    staleTime: QUERY_STALE_TIME.long,
  });

  const submission = submissionQuery.data ?? null;
  const assignment = assignmentQuery.data ?? null;

  /* Khởi tạo điểm theo gợi ý AI (hoặc điểm giảng viên đã lưu trước đó) */
  useEffect(() => {
    if (!submission || !assignment) return;
    const base = assignment.rubric.map<RubricScore>((criterion) => {
      const existing = submission.rubricScores.find((score) => score.criterionId === criterion.id);
      const suggested = submission.aiFeedback?.rubricScores.find((score) => score.criterionId === criterion.id);
      return (
        existing ?? {
          criterionId: criterion.id,
          points: suggested?.points ?? 0,
          comment: suggested?.comment ?? '',
          aiSuggestedPoints: suggested?.points,
        }
      );
    });
    setScores(base);
    setComment(submission.overallComment ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submission?.id, assignment?.id]);

  const total = useMemo(() => Math.round(scores.reduce((sum, score) => sum + (score.points || 0), 0) * 10) / 10, [scores]);

  const gradeMutation = useMutation({
    mutationFn: () =>
      essaysService.grade({
        submissionId: item?.submissionId ?? '',
        rubricScores: scores,
        overallComment: comment,
        finalScore: total,
      }),
    onSuccess: () => {
      toast.success(t('graded'));
      void queryClient.invalidateQueries({ queryKey: ['essays', 'review-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['essays', 'submission', item?.submissionId] });
      onGraded();
      onClose();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t('gradeFailed')),
  });

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-6xl">
        <DialogHeader>
          <DialogTitle>{item ? t('dialogTitle', { name: item.studentName, version: item.version }) : ''}</DialogTitle>
          <DialogDescription>
            {item
              ? t('dialogMeta', {
                  code: item.studentCode,
                  className: item.className,
                  assignment: item.assignmentTitle,
                  time: formatDateTime(item.submittedAt),
                })
              : ''}
          </DialogDescription>
        </DialogHeader>

        {submissionQuery.isPending || assignmentQuery.isPending ? (
          <p className="text-sm text-muted-foreground">{t('loading')}</p>
        ) : !submission || !assignment ? (
          <p className="text-sm text-muted-foreground">{t('notFound')}</p>
        ) : (
          <div className="grid max-h-[70vh] gap-4 overflow-y-auto md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="font-normal">
                  {t('words', { count: submission.wordCount })}
                </Badge>
                {submission.attachments.length > 0 ? (
                  <Badge variant="outline" className="font-normal">
                    {t('attachments', { count: submission.attachments.length })}
                  </Badge>
                ) : null}
              </div>
              <div className="rounded-xl border border-border p-3">
                <MarkdownContent content={submission.content} />
              </div>
              {submission.attachments.length > 0 ? (
                <ul className="space-y-1 text-xs">
                  {submission.attachments.map((attachment) => (
                    <li key={attachment.id}>
                      <a className="hover:underline" href={attachment.url} target="_blank" rel="noreferrer">
                        {attachment.name}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="space-y-4">
              {submission.aiFeedback ? (
                <EssayAiFeedbackPanel feedback={submission.aiFeedback} rubric={assignment.rubric} />
              ) : (
                <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs text-warning-foreground">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {t('noAiFeedback')}
                </p>
              )}

              <div className="space-y-2 rounded-xl border border-border p-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Sparkles className="size-4 text-violet" aria-hidden="true" />
                  {t('editScores')}
                </p>
                <RubricTable criteria={assignment.rubric} scores={scores} mode="edit" onChange={setScores} />
                <p className="text-sm font-medium tabular-nums">
                  {t('total', { total, max: assignment.maxScore })}
                </p>
                {submission.aiFeedback && Math.abs(submission.aiFeedback.overallScore - total) > 0.05 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('difference', { ai: submission.aiFeedback.overallScore, official: total })}
                  </p>
                ) : null}
                <div className="space-y-1">
                  <Label htmlFor="essay-review-comment">{t('comment')}</Label>
                  <Textarea
                    id="essay-review-comment"
                    value={comment}
                    rows={3}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder={t('commentPlaceholder')}
                  />
                </div>
                <Button onClick={() => gradeMutation.mutate()} disabled={gradeMutation.isPending}>
                  <Save className="size-4" aria-hidden="true" />
                  {gradeMutation.isPending ? t('saving') : t('finalize')}
                </Button>
                <p className="text-xs text-muted-foreground">{t('finalizeNote')}</p>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
