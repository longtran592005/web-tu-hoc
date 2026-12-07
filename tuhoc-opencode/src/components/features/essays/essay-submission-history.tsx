'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, GitCompare, History } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { MarkdownContent } from '@/components/common/markdown-content';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { EssaySubmission } from '@/types';

const STATUS_CLASS: Record<EssaySubmission['status'], string> = {
  draft: 'border-border bg-muted text-muted-foreground',
  submitted: 'border-info/40 bg-info/10 text-info',
  'ai-graded': 'border-violet/40 bg-violet/10 text-violet',
  graded: 'border-success/40 bg-success/10 text-success',
  reopened: 'border-warning/50 bg-warning/15 text-warning-foreground',
};

/** Diff đơn giản theo dòng: dòng chỉ có ở bản đang xem được tô sáng. */
function diffLines(left: string, right: string): Array<{ text: string; changed: boolean }> {
  const rightLines = new Set(
    right
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.trim()),
  );
  return left
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((text) => ({ text, changed: !rightLines.has(text.trim()) }));
}

export interface EssaySubmissionHistoryProps {
  submissions: EssaySubmission[];
  className?: string;
}

/**
 * **Lịch sử phiên bản bài tự luận** (mốc 5, mục 5).
 *
 * Nộp lại tạo phiên bản mới; sinh viên xem lại từng bản, đối chiếu với bản ngay trước
 * và thấy điểm chính thức (nếu giảng viên đã chốt) tách bạch với điểm AI tham khảo.
 */
export function EssaySubmissionHistory({ submissions, className }: EssaySubmissionHistoryProps) {
  const t = useTranslations('essays.history');
  const [viewing, setViewing] = useState<EssaySubmission | null>(null);
  const [compare, setCompare] = useState<{ current: EssaySubmission; previous: EssaySubmission } | null>(null);

  if (submissions.length === 0) {
    return (
      <EmptyState
        icon={<History className="size-6" />}
        title={t('empty.title')}
        description={t('empty.description')}
        className={className}
      />
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      <ul className="space-y-2">
        {submissions.map((submission, index) => {
          const previous = submissions[index + 1];
          return (
            <li key={submission.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="font-normal">
                      {t('version', { version: submission.version })}
                    </Badge>
                    <Badge variant="outline" className={cn('font-normal', STATUS_CLASS[submission.status])}>
                      {t(`status.${submission.status}`)}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{formatDateTime(submission.submittedAt)}</span>
                    <span className="text-xs text-muted-foreground">{t('words', { count: submission.wordCount })}</span>
                    {submission.score !== undefined ? (
                      <span className="text-xs font-medium text-success">
                        {t('officialScore', { score: submission.score, max: submission.maxScore })}
                      </span>
                    ) : submission.aiFeedback ? (
                      <span className="text-xs text-violet">
                        {t('aiScore', { score: submission.aiFeedback.overallScore })}
                      </span>
                    ) : null}
                    {submission.attachments.length > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        {t('attachments', { count: submission.attachments.length })}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setViewing(submission)}>
                      <Eye className="size-4" aria-hidden="true" />
                      {t('viewContent')}
                    </Button>
                    {previous ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCompare({ current: submission, previous })}
                        aria-label={t('compareWith', { version: previous.version })}
                      >
                        <GitCompare className="size-4" aria-hidden="true" />
                        {t('compare')}
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => (!open ? setViewing(null) : undefined)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewing ? t('viewTitle', { version: viewing.version }) : ''}</DialogTitle>
            <DialogDescription>
              {viewing ? formatDateTime(viewing.submittedAt) : ''}
            </DialogDescription>
          </DialogHeader>
          {viewing ? (
            <div className="max-h-[60vh] space-y-3 overflow-y-auto">
              <MarkdownContent content={viewing.content} />
              {viewing.attachments.length > 0 ? (
                <ul className="space-y-1 text-xs">
                  {viewing.attachments.map((attachment) => (
                    <li key={attachment.id}>
                      <a className="hover:underline" href={attachment.url} target="_blank" rel="noreferrer">
                        {attachment.name}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(compare)} onOpenChange={(open) => (!open ? setCompare(null) : undefined)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{t('compareTitle')}</DialogTitle>
            <DialogDescription>
              {compare ? t('compareMeta', { current: compare.current.version, previous: compare.previous.version }) : ''}
            </DialogDescription>
          </DialogHeader>
          {compare ? (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <p className="text-xs font-medium">{t('version', { version: compare.current.version })}</p>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
                  {diffLines(compare.current.content, compare.previous.content).map((line, index) => (
                    <span key={index} className={cn('block', line.changed && 'bg-warning/20')}>
                      {line.text || ' '}
                    </span>
                  ))}
                </pre>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium">{t('version', { version: compare.previous.version })}</p>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
                  {compare.previous.content}
                </pre>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
