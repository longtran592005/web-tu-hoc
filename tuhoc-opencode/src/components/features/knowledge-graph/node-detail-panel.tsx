'use client';

import { AlertTriangle, ArrowRight, BookOpen, Layers, Route, Sparkles, Target } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { MASTERY_LABELS } from './graph-canvas';
import type { KnowledgeNodeDetail } from '@/types';

const MASTERY_BADGE: Record<string, string> = {
  'not-started': 'border-muted-foreground/40 text-muted-foreground',
  learning: 'border-warning/50 text-warning-foreground',
  strong: 'border-success/50 text-success',
  weak: 'border-destructive/50 text-destructive',
};

/**
 * Bảng chi tiết một khái niệm (mốc 4, mục 5).
 *
 * Trả lời câu hỏi "vì sao khái niệm này được xếp mức này": liệt kê **bằng chứng**
 * (trắc nghiệm, kiểm tra đầu vào, ôn thẻ, mức độ học liệu) cùng các yếu tố kéo điểm
 * xuống, danh sách tài liệu/bộ thẻ liên quan và kế hoạch học gợi ý.
 */
export function NodeDetailPanel({
  detail,
  loading,
  onOpenHref,
  onOpenDeck,
  onTraceGaps,
}: {
  detail: KnowledgeNodeDetail | null;
  loading: boolean;
  onOpenHref: (href: string) => void;
  onOpenDeck: (deckId: string) => void;
  onTraceGaps: (conceptId: string) => void;
}) {
  const t = useTranslations('knowledgeGraph.detail');

  if (loading) {
    return (
      <Card>
        <CardContent className="space-y-3 p-5">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!detail) {
    return (
      <Card>
        <CardContent className="p-5">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <Target className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('emptyHint')}
          </p>
        </CardContent>
      </Card>
    );
  }

  const { evidence } = detail.mastery;
  const nextStep = detail.studyPlan.find((step) => step.href);
  const blockedCount = detail.node.blockedBy.length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-base">{detail.node.label}</CardTitle>
            <p className="text-xs text-muted-foreground">{detail.node.courseName}</p>
          </div>
          <Badge variant="outline" className={cn('shrink-0 font-normal', MASTERY_BADGE[detail.mastery.level])}>
            {MASTERY_LABELS[detail.mastery.level]} · {Math.round(detail.mastery.score)}%
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{detail.description}</p>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!nextStep?.href}
            onClick={() => nextStep?.href && onOpenHref(nextStep.href)}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            {t('studyNow')}
          </Button>
          {blockedCount > 0 || detail.mastery.level === 'weak' || detail.mastery.level === 'not-started' ? (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => onTraceGaps(detail.nodeId)}
            >
              <Route className="size-3.5" aria-hidden="true" />
              {t('traceGaps')}
            </Button>
          ) : null}
        </div>

        <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('evidenceTitle')}</p>
          <EvidenceBar label={t('evidence.quiz')} value={Math.round(evidence.quizAccuracy * 100)} meta={t('evidence.attempts', { count: evidence.quizAttempts })} />
          <EvidenceBar
            label={t('evidence.placement')}
            value={evidence.placementScore === undefined ? null : Math.round(evidence.placementScore * 100)}
            meta={t('evidence.placementHint')}
          />
          <EvidenceBar
            label={t('evidence.cards')}
            value={Math.round(evidence.flashcardRetention * 100)}
            meta={t('evidence.reviews', { count: evidence.flashcardReviews })}
          />
          <EvidenceBar label={t('evidence.coverage')} value={Math.round(evidence.coverageRatio * 100)} meta={t('evidence.coverageHint')} />
        </div>

        {detail.mastery.weakSignals.length > 0 ? (
          <ul className="space-y-1 text-xs text-destructive">
            {detail.mastery.weakSignals.map((signal) => (
              <li key={signal} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {signal}
              </li>
            ))}
          </ul>
        ) : null}

        {detail.prerequisites.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('prerequisites')}</p>
            <div className="flex flex-wrap gap-1.5">
              {detail.prerequisites.map((item) => (
                <Badge key={item.nodeId} variant="outline" className={cn('font-normal', MASTERY_BADGE[item.mastery])}>
                  {item.label} · {Math.round(item.masteryScore)}%
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {detail.unlocks.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('unlocks')}</p>
            <div className="flex flex-wrap gap-1.5">
              {detail.unlocks.map((item) => (
                <Badge key={item.nodeId} variant="outline" className={cn('font-normal', MASTERY_BADGE[item.mastery])}>
                  {item.label}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {detail.relatedDocuments.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('documents')}</p>
            <ul className="space-y-1.5">
              {detail.relatedDocuments.map((document) => (
                <li key={document.id}>
                  <button
                    type="button"
                    onClick={() => onOpenHref(`/documents/${document.id}`)}
                    className="flex w-full items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors hover:bg-accent/40"
                  >
                    <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{document.title}</span>
                    <span className="shrink-0 text-muted-foreground">{t('minutes', { minutes: document.minutes })}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {detail.relatedDecks.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('decks')}</p>
            <ul className="space-y-1.5">
              {detail.relatedDecks.map((deck) => (
                <li key={deck.id}>
                  <button
                    type="button"
                    onClick={() => onOpenDeck(deck.id)}
                    className="flex w-full items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors hover:bg-accent/40"
                  >
                    <Layers className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{deck.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {t('deckCounts', { cards: deck.cardCount, due: deck.dueCount })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {detail.studyPlan.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('studyPlan', { minutes: detail.estimatedMinutes })}
            </p>
            <ol className="space-y-1.5">
              {detail.studyPlan.map((step) => (
                <li key={`${step.order}-${step.title}`}>
                  <button
                    type="button"
                    disabled={!step.href}
                    onClick={() => step.href && onOpenHref(step.href)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors',
                      step.href ? 'hover:bg-accent/40' : 'opacity-60',
                    )}
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-medium text-primary">
                      {step.order}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{step.title}</span>
                    <span className="shrink-0 text-muted-foreground">{t('minutes', { minutes: step.minutes })}</span>
                    {step.href ? <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" /> : null}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function EvidenceBar({ label, value, meta }: { label: string; value: number | null; meta: string }) {
  const t = useTranslations('knowledgeGraph.detail');
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">{value === null ? t('evidence.noData') : `${value}%`}</span>
      </div>
      <Progress value={value ?? 0} className="h-1.5" aria-label={`${label}: ${value ?? 0}%`} />
      <p className="text-[10px] text-muted-foreground">{meta}</p>
    </div>
  );
}
