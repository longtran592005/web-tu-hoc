'use client';

import { useState } from 'react';
import { AlertTriangle, BookOpen, Eye, Lightbulb, Lock, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { MarkdownContent } from '@/components/common/markdown-content';
import { CODE_LANGUAGE_LABEL } from '@/services/mock/data/code';
import { HINT_LEVELS, SOLUTION_HINT_LEVEL, hintGateReason } from '@/lib/hints';
import { cn } from '@/lib/utils';
import type { CodeLanguage, CodeProblem, HintLevel } from '@/types';

export interface HintPanelProps {
  problem: CodeProblem;
  /** Ngôn ngữ đang mở để lấy lời giải tương ứng */
  language: CodeLanguage;
  /** Tầng đang được yêu cầu mở (để hiện trạng thái chờ) */
  unlockingLevel: HintLevel | null;
  onUnlock: (level: HintLevel) => void;
  /** Lời giải tham khảo (chỉ có khi đã đủ điều kiện) */
  solution?: { code?: string; approach?: string; language: CodeLanguage } | undefined;
  solutionLoading?: boolean;
}

/**
 * Khung **gợi ý theo tầng** (mốc 5, mục 3).
 *
 * Ba tầng mở tuần tự, mỗi tầng đều phải xác nhận; tầng 3 là **xem lời giải**, chỉ
 * mở khi đã mở Gợi ý 2 và đã nộp đủ số lần tối thiểu. Bài đạt sau khi xem lời giải
 * vẫn tính là đã đạt nhưng bị đánh dấu `solutionViewed` (mốc 6 không cộng thưởng).
 */
export function HintPanel({ problem, language, unlockingLevel, onUnlock, solution, solutionLoading = false }: HintPanelProps) {
  const t = useTranslations('code.hints');
  const [pending, setPending] = useState<HintLevel | null>(null);

  const state = {
    hintsUsed: problem.hintsUsed,
    attemptCount: problem.userAttemptCount,
    minSubmissionsForSolution: problem.minSubmissionsForSolution,
  };

  const blockReason = (level: HintLevel): string | null => {
    switch (hintGateReason(state, level)) {
      case 'ok':
      case 'already-opened':
        return null;
      case 'needs-hint-2':
        return t('needHint2');
      case 'needs-attempts':
        return t('needAttempts', { count: problem.minSubmissionsForSolution, current: problem.userAttemptCount });
      case 'out-of-order':
      default:
        return t('outOfOrder');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-lg border border-info/30 bg-info/5 p-3 text-xs text-muted-foreground">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
        <p>{t('intro')}</p>
      </div>

      {HINT_LEVELS.filter((level) => level !== SOLUTION_HINT_LEVEL).map((level) => {
        const opened = problem.hintsUsed.includes(level);
        const hint = problem.hints.find((item) => item.level === level);
        const reason = blockReason(level);
        const isNext = problem.nextHintLevel === level;

        return (
          <Card key={level} className={cn(opened && 'border-primary/30')}>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                {t('level', { level })}
              </CardTitle>
              {opened ? (
                <Badge variant="outline" className="border-success/40 bg-success/10 font-normal text-success">
                  {t('opened')}
                </Badge>
              ) : (
                <Button
                  size="sm"
                  variant={isNext ? 'default' : 'outline'}
                  disabled={Boolean(reason) || unlockingLevel === level}
                  onClick={() => setPending(level)}
                >
                  {reason ? <Lock className="size-3.5" aria-hidden="true" /> : null}
                  {unlockingLevel === level ? t('opening') : t('open', { level })}
                </Button>
              )}
            </CardHeader>
            <CardContent className="pt-0">
              {opened && hint ? (
                <MarkdownContent content={hint.content} />
              ) : (
                <p className="text-xs text-muted-foreground">{reason ?? t('lockedHint', { level })}</p>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card className={cn(problem.solutionViewed && 'border-warning/40')}>
        <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <BookOpen className="size-4 text-warning" aria-hidden="true" />
            {t('solutionTitle')}
          </CardTitle>
          {problem.solutionViewed ? (
            <Badge variant="outline" className="border-warning/50 bg-warning/15 font-normal text-warning-foreground">
              {t('solutionViewedBadge')}
            </Badge>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={Boolean(blockReason(SOLUTION_HINT_LEVEL)) || unlockingLevel === SOLUTION_HINT_LEVEL}
              onClick={() => setPending(SOLUTION_HINT_LEVEL)}
            >
              {blockReason(SOLUTION_HINT_LEVEL) ? <Lock className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
              {t('viewSolution')}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          {!problem.solutionViewed ? (
            <p className="text-xs text-muted-foreground">
              {blockReason(SOLUTION_HINT_LEVEL) ?? t('solutionUnlockHint', { count: problem.minSubmissionsForSolution })}
            </p>
          ) : solutionLoading ? (
            <p className="text-xs text-muted-foreground">{t('solutionLoading')}</p>
          ) : solution?.code ? (
            <>
              {solution.approach ? <MarkdownContent content={solution.approach} /> : null}
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {CODE_LANGUAGE_LABEL[solution.language]}
                </p>
                <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
                  {solution.code}
                </pre>
              </div>
              <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs text-warning-foreground">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {t('solutionNoBonus')}
              </p>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">{t('solutionMissing', { language: CODE_LANGUAGE_LABEL[language] })}</p>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title={pending === SOLUTION_HINT_LEVEL ? t('confirmSolutionTitle') : t('confirmTitle', { level: pending ?? 1 })}
        description={
          pending === SOLUTION_HINT_LEVEL ? (
            <span className="block space-y-1">
              <span className="block">{t('confirmSolutionDescription')}</span>
              <span className="block">{t('confirmSolutionAttempts', { current: problem.userAttemptCount })}</span>
            </span>
          ) : (
            t('confirmDescription')
          )
        }
        confirmLabel={t('confirmAction')}
        onConfirm={() => {
          if (pending !== null) onUnlock(pending);
          setPending(null);
        }}
      />
    </div>
  );
}
