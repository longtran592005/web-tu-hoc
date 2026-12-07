'use client';

import { CircleCheck, Database, Info, Lightbulb, ShieldAlert, Sparkles, ThumbsUp, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RubricTable } from './essay-rubric-table';
import { formatDateTime } from '@/lib/format';
import type { EssayAiFeedback, RubricCriterion } from '@/types';

export interface EssayAiFeedbackPanelProps {
  feedback: EssayAiFeedback;
  rubric: RubricCriterion[];
  className?: string;
}

/**
 * **Phản hồi AI theo rubric** (mốc 5, mục 5 — tầng 2).
 *
 * Nguyên tắc bắt buộc: điểm của AI **luôn** được dán nhãn "Điểm tham khảo do AI" và
 * không bao giờ được coi là điểm chính thức. Bài đã có phản hồi thì xem lại **miễn
 * phí**; hết lượt AI thì giao diện nói rõ vì sao không có điểm mới.
 */
export function EssayAiFeedbackPanel({ feedback, rubric, className }: EssayAiFeedbackPanelProps) {
  const t = useTranslations('essays.aiFeedback');
  const router = useRouter();

  const maxScore = rubric.reduce((sum, criterion) => sum + criterion.maxPoints, 0);

  return (
    <div className={className}>
      <Card className="border-violet/30">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="size-4 text-violet" aria-hidden="true" />
            {t('title')}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-violet/40 bg-violet/10 font-normal text-violet">
              {t('referenceBadge')}
            </Badge>
            {feedback.outOfQuota ? (
              <Badge variant="outline" className="border-border bg-muted font-normal text-muted-foreground">
                <Info className="size-3" aria-hidden="true" />
                {t('outOfQuotaBadge')}
              </Badge>
            ) : feedback.fromCache ? (
              <Badge variant="outline" className="border-info/40 bg-info/10 font-normal text-info">
                <Database className="size-3" aria-hidden="true" />
                {t('cacheBadge')}
              </Badge>
            ) : (
              <Badge variant="outline" className="border-success/40 bg-success/10 font-normal text-success">
                {t('billedBadge')}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-0">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-2xl font-semibold tabular-nums">
              {feedback.overallScore}
              <span className="text-sm font-normal text-muted-foreground">/{maxScore}</span>
            </p>
            <span className="text-xs text-muted-foreground">
              {t('meta', { tokens: feedback.tokensUsed, remaining: feedback.quotaRemaining })}
            </span>
          </div>

          {feedback.outOfQuota ? (
            <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs text-warning-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {t('outOfQuotaNotice')}
            </p>
          ) : null}

          <p className="text-sm text-muted-foreground">{feedback.summary}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            {feedback.strengths.length > 0 ? (
              <div className="space-y-1">
                <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <ThumbsUp className="size-3" aria-hidden="true" />
                  {t('strengths')}
                </p>
                <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
                  {feedback.strengths.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {feedback.improvements.length > 0 ? (
              <div className="space-y-1">
                <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <TrendingUp className="size-3" aria-hidden="true" />
                  {t('improvements')}
                </p>
                <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
                  {feedback.improvements.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <RubricTable criteria={rubric} scores={feedback.rubricScores} />

          {feedback.suggestions.length > 0 ? (
            <div className="space-y-1">
              <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <Lightbulb className="size-3" aria-hidden="true" />
                {t('suggestions')}
              </p>
              <ul className="space-y-1 text-xs">
                {feedback.suggestions.map((suggestion) => (
                  <li key={suggestion.title} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{suggestion.title}</span>
                    <span className="text-muted-foreground">{suggestion.detail}</span>
                    {suggestion.documentId ? (
                      <Button
                        size="sm"
                        variant="link"
                        className="h-auto p-0 text-xs"
                        onClick={() => router.push(`/documents/${suggestion.documentId}`)}
                      >
                        {t('openDocument')}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="size-3" aria-hidden="true" />
              {t('plagiarism', { value: Math.round(feedback.plagiarismRisk * 100) })}
            </span>
            <span className="inline-flex items-center gap-1">
              <CircleCheck className="size-3" aria-hidden="true" />
              {formatDateTime(feedback.createdAt)}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
