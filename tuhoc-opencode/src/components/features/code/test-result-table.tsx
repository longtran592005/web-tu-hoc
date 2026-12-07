'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, MinusCircle, TimerOff, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { TestCaseResult, TestCaseStatus } from '@/types';

const STATUS_META: Record<string, { icon: typeof CheckCircle2; className: string }> = {
  passed: { icon: CheckCircle2, className: 'border-success/40 bg-success/10 text-success' },
  accepted: { icon: CheckCircle2, className: 'border-success/40 bg-success/10 text-success' },
  wrong_answer: { icon: XCircle, className: 'border-destructive/40 bg-destructive/10 text-destructive' },
  compile_error: { icon: AlertTriangle, className: 'border-destructive/40 bg-destructive/10 text-destructive' },
  runtime_error: { icon: AlertTriangle, className: 'border-destructive/40 bg-destructive/10 text-destructive' },
  time_limit: { icon: TimerOff, className: 'border-warning/50 bg-warning/15 text-warning-foreground' },
  memory_limit: { icon: TimerOff, className: 'border-warning/50 bg-warning/15 text-warning-foreground' },
  skipped: { icon: MinusCircle, className: 'border-border bg-muted text-muted-foreground' },
};

export interface TestCaseStatusBadgeProps {
  status: TestCaseStatus | string;
  className?: string;
}

/** Huy hiệu trạng thái một test (Đạt/Sai/Lỗi biên dịch/Lỗi chạy/Quá thời gian/Quá bộ nhớ) */
export function TestCaseStatusBadge({ status, className }: TestCaseStatusBadgeProps) {
  const t = useTranslations('code.testStatus');
  const meta = STATUS_META[status] || (status === 'accepted' ? STATUS_META.passed : STATUS_META.wrong_answer);
  const Icon = meta.icon;
  const labelKey = status === 'accepted' ? 'passed' : status;
  return (
    <Badge variant="outline" className={cn('gap-1 rounded-md font-medium', meta.className, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {t.has(labelKey as any) ? t(labelKey as any) : (status === 'accepted' ? 'Đạt' : status)}
    </Badge>
  );
}

/** Một dòng trong bảng so sánh mong đợi / thực tế */
function buildDiff(expected: string, actual: string): Array<{ expected: string; actual: string; mismatch: boolean }> {
  const expectedLines = expected.replace(/\r\n?/g, '\n').split('\n');
  const actualLines = actual.replace(/\r\n?/g, '\n').split('\n');
  const length = Math.max(expectedLines.length, actualLines.length);
  return Array.from({ length }, (_, index) => {
    const left = expectedLines[index] ?? '';
    const right = actualLines[index] ?? '';
    return { expected: left, actual: right, mismatch: left.trim() !== right.trim() };
  });
}

export interface TestResultTableProps {
  results: TestCaseResult[];
  /** Bảng của bài chấm mô phỏng (hiển thị ghi chú rõ ràng) */
  simulated?: boolean;
  className?: string;
}

/**
 * Bảng kết quả từng test (mốc 5, mục 3).
 *
 * **Test ẩn không bao giờ lộ dữ liệu**: cột đầu vào/mong đợi chỉ hiển thị `*`, còn
 * lại chỉ có trạng thái, thời gian và bộ nhớ. Đây là yêu cầu bảo mật của mốc 5
 * (mục 7) và cũng được ghi trong `docs/API_CONTRACT.md`.
 */
export function TestResultTable({ results, simulated = false, className }: TestResultTableProps) {
  const t = useTranslations('code.testTable');
  const [expanded, setExpanded] = useState<number | null>(null);

  if (results.length === 0) return null;

  return (
    <div className={cn('space-y-2', className)}>
      <table className="w-full border-collapse text-sm" aria-label={t('caption')}>
        <caption className="sr-only">{t('caption')}</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="w-10 px-2 py-2">
              #
            </th>
            <th scope="col" className="px-2 py-2">
              {t('status')}
            </th>
            <th scope="col" className="px-2 py-2">
              {t('input')}
            </th>
            <th scope="col" className="px-2 py-2">
              {t('expected')}
            </th>
            <th scope="col" className="px-2 py-2 text-right">
              {t('time')}
            </th>
            <th scope="col" className="px-2 py-2 text-right">
              {t('memory')}
            </th>
            <th scope="col" className="px-2 py-2 text-right">
              {t('score')}
            </th>
            <th scope="col" className="w-10 px-2 py-2">
              <span className="sr-only">{t('actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {results.map((result, position) => {
            const isOpen = expanded === position;
            const preview = (value: string | null) => {
              if (result.isHidden || value === null) return <span aria-hidden="true">*</span>;
              const single = value.replace(/\s+/g, ' ').trim();
              return <span className="truncate">{single.length > 28 ? `${single.slice(0, 28)}…` : single || t('emptyValue')}</span>;
            };
            return (
              <tr key={result.testCaseId} className="border-b border-border/60 align-top">
                <td className="px-2 py-2 tabular-nums text-muted-foreground">{result.index + 1}</td>
                <td className="px-2 py-2">
                  <TestCaseStatusBadge status={result.status} />
                </td>
                <td className="max-w-40 px-2 py-2">
                  <code className="block truncate font-mono text-xs text-muted-foreground">{preview(result.input)}</code>
                </td>
                <td className="max-w-40 px-2 py-2">
                  <code className="block truncate font-mono text-xs text-muted-foreground">{preview(result.expectedOutput)}</code>
                </td>
                <td className="px-2 py-2 text-right tabular-nums text-xs text-muted-foreground">{result.executionMs} ms</td>
                <td className="px-2 py-2 text-right tabular-nums text-xs text-muted-foreground">
                  {result.memoryKb >= 1024 ? `${(result.memoryKb / 1024).toFixed(1)} MB` : `${result.memoryKb} KB`}
                </td>
                <td className="px-2 py-2 text-right tabular-nums text-xs text-muted-foreground">
                  {result.earnedWeight}/{result.weight}
                </td>
                <td className="px-2 py-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="size-7 p-0"
                    aria-expanded={isOpen}
                    aria-label={t('toggleDetail', { index: result.index + 1 })}
                    onClick={() => setExpanded(isOpen ? null : position)}
                  >
                    {isOpen ? (
                      <ChevronDown className="size-4" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {expanded !== null && results[expanded] ? (
        <TestDetail result={results[expanded]!} />
      ) : null}

      {simulated ? <p className="text-xs text-muted-foreground">{t('simulatedNote')}</p> : null}
    </div>
  );
}

function TestDetail({ result }: { result: TestCaseResult }) {
  const t = useTranslations('code.testTable');

  if (result.isHidden) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground">
        {t('hiddenNotice')}
      </div>
    );
  }

  const diff = buildDiff(result.expectedOutput ?? '', result.actualOutput ?? '');

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('input')}</p>
          <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-background p-2 font-mono text-xs">
            {result.input || t('emptyValue')}
          </pre>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('stderr')}</p>
          <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-background p-2 font-mono text-xs">
            {result.stderr || t('noStderr')}
          </pre>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted/50 text-left uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-2 py-1 font-medium">
                {t('expected')}
              </th>
              <th scope="col" className="px-2 py-1 font-medium">
                {t('actual')}
              </th>
            </tr>
          </thead>
          <tbody>
            {diff.map((line, index) => (
              <tr key={index} className={cn('border-t border-border/60', line.mismatch && 'bg-destructive/5')}>
                <td className="px-2 py-1 font-mono">{line.expected || '\u00a0'}</td>
                <td className={cn('px-2 py-1 font-mono', line.mismatch && 'text-destructive')}>{line.actual || '\u00a0'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {result.explanation ? <p className="text-xs text-muted-foreground">{result.explanation}</p> : null}
    </div>
  );
}
