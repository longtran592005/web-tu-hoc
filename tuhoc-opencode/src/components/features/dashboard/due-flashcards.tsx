'use client';

import { Layers } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/common/empty-state';
import { RouteLink } from '@/components/common/route-link';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { DueFlashcardSummary } from '@/types';

/** Thẻ ôn tập đến hạn hôm nay, kèm phân bố theo bộ thẻ. */
export function DueFlashcardsCard({ summary }: { summary: DueFlashcardSummary }) {
  const t = useTranslations('dashboard.dueFlashcards');
  const dueToday = summary?.dueToday ?? 0;
  const overdue = summary?.overdue ?? 0;
  const newAvailable = summary?.newAvailable ?? 0;
  const breakdown = summary?.deckBreakdown ?? [];
  const hasDue = dueToday > 0 || newAvailable > 0;

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t('title')}</CardTitle>
        {hasDue ? (
          <RouteLink href="/flashcards" className={cn(buttonVariants({ size: 'sm' }), 'h-8 gap-1 px-3 text-xs')}>
            <Layers className="size-3.5" aria-hidden="true" />
            {t('reviewNow')}
          </RouteLink>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {dueToday === 0 && newAvailable === 0 ? (
          <EmptyState title={t('empty')} icon={<Layers className="size-5" />} className="border-0 bg-transparent py-6" />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Metric value={dueToday} label={t('dueToday')} tone="primary" />
              <Metric value={overdue} label={t('overdue')} tone={overdue > 0 ? 'destructive' : 'muted'} />
              <Metric value={newAvailable} label={t('newAvailable')} tone="violet" />
            </div>

            {breakdown.length > 0 ? (
              <ul className="space-y-2">
                {breakdown.map((deck) => (
                  <li key={deck.deckId} className="flex items-center gap-2.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: deck.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{deck.deckName}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{deck.courseName}</span>
                    <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums">
                      {deck.dueCount}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ value, label, tone }: { value: number; label: string; tone: 'primary' | 'violet' | 'destructive' | 'muted' }) {
  const toneClass = {
    primary: 'border-primary/30 bg-primary/5 text-primary',
    violet: 'border-violet/30 bg-violet/5 text-violet',
    destructive: 'border-destructive/30 bg-destructive/5 text-destructive',
    muted: 'border-border bg-muted/40 text-muted-foreground',
  }[tone];

  return (
    <div className={cn('rounded-xl border p-2.5 text-center', toneClass)}>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11px] leading-tight">{label}</p>
    </div>
  );
}
