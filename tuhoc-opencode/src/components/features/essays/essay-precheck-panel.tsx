'use client';

import { CircleCheck, CircleX, Sigma, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { EssayPrecheckCheck, EssayPrecheckResult } from '@/types';

const CATEGORY_KEY: Record<EssayPrecheckCheck['category'], string> = {
  length: 'length',
  structure: 'structure',
  keywords: 'keywords',
  references: 'references',
  format: 'format',
};

export interface EssayPrecheckPanelProps {
  result: EssayPrecheckResult;
  className?: string;
}

/**
 * **Tự kiểm tra miễn phí** (mốc 5, mục 5 — tầng 1).
 *
 * Thuần tuý tính toán trên nội dung bài viết (`lib/essay-precheck.ts`), KHÔNG gọi AI
 * nên không tốn lượt. Điểm ở đây chỉ là **điểm tham khảo từ tự kiểm tra**, không phải
 * điểm chính thức của giảng viên.
 */
export function EssayPrecheckPanel({ result, className }: EssayPrecheckPanelProps) {
  const t = useTranslations('essays.precheck');

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="gap-1 border-success/40 bg-success/10 font-normal text-success">
          <Zap className="size-3" aria-hidden="true" />
          {t('freeBadge')}
        </Badge>
        <Badge variant="secondary" className="gap-1 font-normal">
          <Sigma className="size-3" aria-hidden="true" />
          {t('passed', { passed: result.passedCount, total: result.totalCount })}
        </Badge>
        <span className="text-xs text-muted-foreground">{t('words', { count: result.wordCount })}</span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('scoreLabel')}</span>
          <span className="font-medium text-foreground">{result.score}/100</span>
        </div>
        <Progress value={result.score} aria-label={t('scoreLabel')} />
        <p className="text-xs text-muted-foreground">{t('suggested', { score: result.suggestedScore })}</p>
      </div>

      <ul className="space-y-2">
        {result.checks.map((check) => (
          <li key={check.id} className="flex items-start gap-2 rounded-lg border border-border p-2">
            {check.passed ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            ) : (
              <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
            )}
            <div className="min-w-0 space-y-0.5">
              <p className="flex flex-wrap items-center gap-2 text-xs font-medium">
                {check.label}
                <Badge variant="outline" className="font-normal">
                  {t(`category.${CATEGORY_KEY[check.category]}`)}
                </Badge>
                <span className="text-muted-foreground">
                  {check.score}/{check.weight}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">{check.detail}</p>
            </div>
          </li>
        ))}
      </ul>

      <p className="text-xs text-muted-foreground">{t('disclaimer')}</p>
    </div>
  );
}
