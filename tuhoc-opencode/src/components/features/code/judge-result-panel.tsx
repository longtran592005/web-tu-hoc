'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Cpu, Gauge, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { JudgeKindBadge } from '@/components/common/judge-kind-badge';
import { TestResultTable } from './test-result-table';
import { cn } from '@/lib/utils';
import type { JudgeResult, SubmissionStatus } from '@/types';

const STATUS_CLASS: Record<SubmissionStatus, string> = {
  pending: 'border-border bg-muted text-muted-foreground',
  accepted: 'border-success/40 bg-success/10 text-success',
  wrong_answer: 'border-destructive/40 bg-destructive/10 text-destructive',
  compile_error: 'border-destructive/40 bg-destructive/10 text-destructive',
  runtime_error: 'border-destructive/40 bg-destructive/10 text-destructive',
  time_limit: 'border-warning/50 bg-warning/15 text-warning-foreground',
  memory_limit: 'border-warning/50 bg-warning/15 text-warning-foreground',
};

export interface JudgeResultPanelProps {
  result: JudgeResult | null;
  running?: boolean;
  runningText?: string;
  /** Số ký tự vượt ngưỡng sẽ hiện nút "Xem thêm" */
  className?: string;
}

/**
 * Khung kết quả chấm bài (mốc 5, mục 3): trạng thái tổng hợp, thông số chạy, lỗi
 * biên dịch và bảng kết quả từng test.
 *
 * Với nhóm C/C++/Java/Python, badge **"Chấm mô phỏng (demo)"** luôn hiện để người
 * học biết đây không phải sandbox thật.
 */
export function JudgeResultPanel({ result, running = false, runningText, className }: JudgeResultPanelProps) {
  const t = useTranslations('code.result');
  const [showFullOutput, setShowFullOutput] = useState(false);

  if (running) {
    return (
      <div className={cn('flex items-center gap-2 rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground', className)}>
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        {runningText || t('running')}
      </div>
    );
  }

  if (!result) {
    return (
      <div className={cn('rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground', className)}>
        {t('empty')}
      </div>
    );
  }

  const truncated = /đã cắt bớt \d+ ký tự/.test(result.stdout ?? '') || /đã cắt bớt \d+ ký tự/.test(result.stderr ?? '');
  const longOutput =
    (result.stdout ?? '').split('\n').length > 12 || (result.stderr ?? '').split('\n').length > 12 || truncated;
  const outputClass = showFullOutput ? 'max-h-none' : 'max-h-56';
  const StatusIcon = result.status === 'accepted' ? CheckCircle2 : AlertTriangle;

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={cn('gap-1 rounded-md font-semibold', STATUS_CLASS[result.status])}>
          <StatusIcon className="size-3.5" aria-hidden="true" />
          {t(`status.${result.status}`)}
        </Badge>
        <JudgeKindBadge kind={result.judgeKind} />
        {result.mode === 'submit' ? (
          <Badge variant="secondary" className="gap-1 font-normal">
            <Gauge className="size-3" aria-hidden="true" />
            {t('score', { score: result.score, max: result.maxScore })}
          </Badge>
        ) : null}
        <Badge variant="secondary" className="gap-1 font-normal">
          {t('passed', { passed: result.passedCount, total: result.totalCount })}
        </Badge>
        <Badge variant="secondary" className="gap-1 font-normal">
          <Clock3 className="size-3" aria-hidden="true" />
          {t('totalTime', { ms: result.totalMs })}
        </Badge>
        <Badge variant="secondary" className="gap-1 font-normal">
          <Cpu className="size-3" aria-hidden="true" />
          {t('memory', { kb: result.maxMemoryKb })}
        </Badge>
      </div>

      {result.simulated ? (
        <p className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs text-warning-foreground">
          {t('simulatedNotice')}
        </p>
      ) : null}

      {result.compileError ? (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-destructive">
            {/language_not_supported|sandbox|ECONNREFUSED|Service Unavailable/i.test(result.compileError)
              ? 'Lỗi hệ thống'
              : t('compileError')}
          </p>
          <pre className={cn('overflow-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3 font-mono text-xs', outputClass)}>
            {result.compileError}
          </pre>
        </div>
      ) : null}

      {result.stdout ? (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('stdout')}</p>
          <pre className={cn('overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs', outputClass)}>
            {result.stdout}
          </pre>
        </div>
      ) : null}

      {result.stderr ? (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('stderr')}</p>
          <pre className={cn('overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs', outputClass)}>
            {result.stderr}
          </pre>
        </div>
      ) : null}

      {longOutput ? (
        <button
          type="button"
          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
          onClick={() => setShowFullOutput((value) => !value)}
        >
          {showFullOutput ? t('viewLess') : t('viewMore')}
        </button>
      ) : null}

      <TestResultTable results={result.results} simulated={result.simulated} />
    </div>
  );
}
