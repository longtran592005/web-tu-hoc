'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Code2, Columns2, GitCompare, History } from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import { CODE_LANGUAGE_LABEL } from '@/services/mock/data/code';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { JudgeKindBadge } from '@/components/common/judge-kind-badge';
import { TestResultTable } from './test-result-table';
import { cn } from '@/lib/utils';
import type { CodeSubmission } from '@/types';

/** So sánh hai phiên bản mã theo kiểu đơn giản: dòng chỉ có ở một bên được tô sáng. */
function diffLines(left: string, right: string): Array<{ text: string; changed: boolean }> {
  const leftLines = left.replace(/\r\n?/g, '\n').split('\n');
  const rightLines = new Set(
    right
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.trim()),
  );
  return leftLines.map((text) => ({ text, changed: !rightLines.has(text.trim()) }));
}

export interface SubmissionHistoryProps {
  submissions: CodeSubmission[];
  className?: string;
}

/**
 * Lịch sử nộp bài của một bài code (mốc 5, mục 3).
 *
 * Xem lại mã, kết quả từng test và **so sánh hai lần nộp** đều miễn phí (không gọi
 * AI). Test ẩn vẫn không lộ dữ liệu kiểm thử nhờ `TestResultTable`.
 */
export function SubmissionHistory({ submissions, className }: SubmissionHistoryProps) {
  const t = useTranslations('code.submissions');
  const [viewing, setViewing] = useState<CodeSubmission | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const comparePair = useMemo(
    () =>
      compareIds
        .map((id) => submissions.find((submission) => submission.id === id))
        .filter((submission): submission is CodeSubmission => Boolean(submission)),
    [compareIds, submissions],
  );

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

  const toggleCompare = (submissionId: string) => {
    setCompareIds((previous) => {
      if (previous.includes(submissionId)) return previous.filter((id) => id !== submissionId);
      return [...previous, submissionId].slice(-2);
    });
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{t('count', { count: submissions.length })}</p>
        <div className="flex items-center gap-2">
          {compareIds.length > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>
              {t('compare.clear')}
            </Button>
          ) : null}
          <Button size="sm" variant="outline" disabled={comparePair.length !== 2} onClick={() => setCompareOpen(true)}>
            <GitCompare className="size-4" aria-hidden="true" />
            {t('compare.open', { count: comparePair.length })}
          </Button>
        </div>
      </div>

      <ul className="space-y-2">
        {submissions.map((submission) => (
          <li key={submission.id}>
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-normal">
                    {t('attempt', { number: submission.attemptNumber })}
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {t(`status.${submission.status}`)}
                  </Badge>
                  <Badge variant="secondary" className="font-normal">
                    {CODE_LANGUAGE_LABEL[submission.language]}
                  </Badge>
                  <JudgeKindBadge kind={submission.judgeKind} iconOnly />
                  <span className="text-xs text-muted-foreground">
                    {t('meta', {
                      passed: submission.passedCount,
                      total: submission.totalCount,
                      ms: submission.executionMs,
                    })}
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(submission.submittedAt)}</span>
                  {submission.solutionViewed ? (
                    <Badge variant="outline" className="border-warning/50 bg-warning/15 font-normal text-warning-foreground">
                      {t('solutionViewed')}
                    </Badge>
                  ) : null}
                  {submission.hintsUsed.length > 0 ? (
                    <Badge variant="outline" className="font-normal">
                      {t('hintsUsed', { count: submission.hintsUsed.length })}
                    </Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setViewing(submission)}>
                    <Code2 className="size-4" aria-hidden="true" />
                    {t('viewCode')}
                  </Button>
                  <Button
                    size="sm"
                    variant={compareIds.includes(submission.id) ? 'default' : 'outline'}
                    aria-pressed={compareIds.includes(submission.id)}
                    onClick={() => toggleCompare(submission.id)}
                  >
                    <Columns2 className="size-4" aria-hidden="true" />
                    {t('compare.select')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => (!open ? setViewing(null) : undefined)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewing ? t('viewTitle', { number: viewing.attemptNumber }) : ''}</DialogTitle>
            <DialogDescription>
              {viewing
                ? t('viewMeta', {
                    language: CODE_LANGUAGE_LABEL[viewing.language],
                    time: formatDateTime(viewing.submittedAt),
                  })
                : ''}
            </DialogDescription>
          </DialogHeader>
          {viewing ? (
            <div className="space-y-3">
              <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
                {viewing.code}
              </pre>
              <TestResultTable results={viewing.results} simulated={viewing.simulated} />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={compareOpen && comparePair.length === 2} onOpenChange={(open) => (!open ? setCompareOpen(false) : undefined)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{t('compare.title')}</DialogTitle>
            <DialogDescription>{t('compare.description')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 md:grid-cols-2">
            {comparePair.map((submission, index) => (
              <div key={submission.id} className="space-y-1">
                <p className="text-xs font-medium">
                  {t('compare.side', {
                    number: submission.attemptNumber,
                    language: CODE_LANGUAGE_LABEL[submission.language],
                  })}
                </p>
                <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
                  {diffLines(submission.code, comparePair[index === 0 ? 1 : 0]?.code ?? '').map((line, lineIndex) => (
                    <span key={lineIndex} className={cn('block', line.changed && 'bg-warning/20')}>
                      {line.text || ' '}
                    </span>
                  ))}
                </pre>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
