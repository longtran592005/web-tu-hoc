'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import {
  BookOpenCheck,
  CalendarClock,
  Layers,
  Play,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatNumber, toDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { flashcardsService } from '@/services';
import { useRouter } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState } from '@/components/common/empty-state';
import { StatCard } from '@/components/common/stat-card';
import { ListSkeleton } from '@/components/common/skeletons';
import { DeckFormDialog } from './flashcard-dialogs';
import type { AiGeneratedFlashcard, FlashcardDeck } from '@/types';

/**
 * Trang **Flashcard** (mốc 4, mục 1).
 *
 * Bố cục: dải số liệu → lịch ôn 14 ngày → lưới bộ thẻ → kho thẻ AI sinh sẵn.
 *
 * Điểm cần lưu ý về chi phí AI: xem/duyệt thẻ AI sinh sẵn **miễn phí**; chỉ nút
 * "Sinh mới cho tài liệu" mới tốn 1 lượt AI và nút đó nằm ở màn hình tài liệu
 * (trình xem PDF) cùng nhãn ⚡ rõ ràng.
 */
export function FlashcardsView() {
  const t = useTranslations('flashcards');
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [deckDialogOpen, setDeckDialogOpen] = useState(false);
  const [selectedAiCards, setSelectedAiCards] = useState<string[]>([]);

  const overviewQuery = useQuery({
    queryKey: ['flashcards', 'overview'],
    queryFn: () => flashcardsService.getOverview(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const acceptMutation = useMutation({
    mutationFn: () => flashcardsService.acceptAiCards({ cardIds: selectedAiCards }),
    onSuccess: (result) => {
      toast.success(t('ai.added', { count: result.accepted, deck: result.deckId }));
      setSelectedAiCards([]);
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
    },
    onError: () => toast.error(t('ai.failed')),
  });

  const overview = overviewQuery.data;
  const decks = overview?.decks ?? [];

  const maxForecast = useMemo(
    () => Math.max(1, ...(overview?.forecast ?? []).map((point) => point.dueCount)),
    [overview],
  );

  const allAiCards = useMemo(
    () => (overview?.aiBatches ?? []).flatMap((batch) => batch.cards),
    [overview],
  );

  if (overviewQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('title')} description={t('subtitle')} />
        <ListSkeleton rows={6} />
      </div>
    );
  }

  if (overviewQuery.isError || !overview) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('title')} description={t('subtitle')} />
        <EmptyState
          icon={<Layers className="size-6" />}
          title={t('errorTitle')}
          description={t('errorDescription')}
          action={
            <Button variant="outline" size="sm" onClick={() => void overviewQuery.refetch()}>
              {t('retry')}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <>
            <Button variant="outline" className="gap-1.5" onClick={() => setDeckDialogOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('createDeck')}
            </Button>
            <Button
              className="gap-1.5"
              disabled={overview.dueToday + overview.newAvailable === 0}
              onClick={() => router.push('/flashcards/review?mode=due')}
            >
              <Play className="size-4" aria-hidden="true" />
              {t('reviewAll', { count: overview.dueToday })}
            </Button>
          </>
        }
      />

      {searchParams.get('aiAdded') ? (
        <div className="rounded-xl border border-success/40 bg-success/10 p-3 text-sm text-success">
          {t('ai.addedBanner')}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('stats.dueToday')}
          value={formatNumber(overview.dueToday)}
          hint={t('stats.dueTodayHint')}
          icon={<CalendarClock className="size-5" />}
          accent="warning"
        />
        <StatCard
          label={t('stats.newCards')}
          value={formatNumber(overview.newAvailable)}
          hint={t('stats.newCardsHint')}
          icon={<Sparkles className="size-5" />}
          accent="info"
        />
        <StatCard
          label={t('stats.learning')}
          value={formatNumber(overview.learningCount)}
          hint={t('stats.learningHint')}
          icon={<BookOpenCheck className="size-5" />}
          accent="primary"
        />
        <StatCard
          label={t('stats.mastered')}
          value={formatNumber(overview.masteredCount)}
          hint={t('stats.reviewedToday', { count: overview.reviewedToday })}
          icon={<Target className="size-5" />}
          accent="success"
        />
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="size-4 text-primary" aria-hidden="true" />
            {t('forecast.title')}
          </CardTitle>
          <span className="text-xs text-muted-foreground">{t('forecast.hint')}</span>
        </CardHeader>
        <CardContent>
          <div
            className="flex h-28 items-end gap-1.5"
            role="img"
            aria-label={t('forecast.aria', { total: overview.forecast.reduce((sum, point) => sum + point.dueCount, 0) })}
          >
            {overview.forecast.map((point) => {
              const height = Math.round((point.dueCount / maxForecast) * 100);
              const date = toDate(`${point.date}T00:00:00`);
              const dayLabel = date.toLocaleDateString('vi-VN', { weekday: 'short' });
              return (
                <div key={point.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className={cn('text-[10px] tabular-nums', point.dueCount > 0 ? 'text-foreground' : 'text-muted-foreground')}>
                    {point.dueCount > 0 ? point.dueCount : ''}
                  </span>
                  <div
                    className={cn('w-full rounded-t', point.dueCount > 0 ? 'bg-primary/70' : 'bg-muted')}
                    style={{ height: `${Math.max(4, height)}%` }}
                  />
                  <span className="truncate text-[10px] text-muted-foreground">{dayLabel}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('decksTitle')}</h2>
          <Badge variant="secondary" className="font-normal">
            {t('deckCount', { count: decks.length })}
          </Badge>
        </div>

        {decks.length === 0 ? (
          <EmptyState
            icon={<Layers className="size-6" />}
            title={t('emptyDecksTitle')}
            description={t('emptyDecksDescription')}
            action={
              <Button size="sm" onClick={() => setDeckDialogOpen(true)}>
                {t('createDeck')}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {decks.map((deck) => (
              <DeckCard key={deck.id} deck={deck} onReview={() => router.push(`/flashcards/review?deckId=${deck.id}&mode=due`)} />
            ))}
          </div>
        )}
      </section>

      {overview.aiBatches.length > 0 && allAiCards.length > 0 ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              <Sparkles className="size-4 text-violet-500" aria-hidden="true" />
              {t('ai.title')}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-success/50 font-normal text-success">
                {t('ai.freeBadge')}
              </Badge>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={selectedAiCards.length === 0 || acceptMutation.isPending}
                onClick={() => acceptMutation.mutate()}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {t('ai.addSelected', { count: selectedAiCards.length })}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t('ai.description')}</p>

          <div className="space-y-3">
            {overview.aiBatches.map((batch) => (
              <Card key={batch.documentId}>
                <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-sm">{batch.documentTitle}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {batch.courseName} · {t('ai.page', { page: batch.pageNumber })} · {t('ai.cardCount', { count: batch.cards.length })}
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0 font-normal">
                    {t('ai.savedCredits', { count: batch.savedCredits })}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-2">
                  {batch.cards.slice(0, 4).map((card: AiGeneratedFlashcard) => (
                    <label
                      key={card.id}
                      className="flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm hover:bg-accent/40"
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={selectedAiCards.includes(card.id)}
                        disabled={card.accepted}
                        onCheckedChange={(checked) =>
                          setSelectedAiCards((previous) =>
                            checked ? [...previous, card.id] : previous.filter((id) => id !== card.id),
                          )
                        }
                        aria-label={card.front}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{card.front}</span>
                        <span className="line-clamp-2 text-xs text-muted-foreground">{card.back}</span>
                      </span>
                      {card.accepted ? <Badge variant="outline" className="shrink-0 text-[10px]">{t('ai.accepted')}</Badge> : null}
                    </label>
                  ))}
                  {batch.cards.length > 4 ? (
                    <p className="text-xs text-muted-foreground">{t('ai.more', { count: batch.cards.length - 4 })}</p>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      <DeckFormDialog
        open={deckDialogOpen}
        onOpenChange={setDeckDialogOpen}
        onSaved={(deck) => router.push(`/flashcards/${deck.id}`)}
      />
    </div>
  );
}

function DeckCard({ deck, onReview }: { deck: FlashcardDeck; onReview: () => void }) {
  const t = useTranslations('flashcards');
  const router = useRouter();
  const masteredPercent = deck.cardCount > 0 ? Math.round((deck.masteredCount / deck.cardCount) * 100) : 0;

  return (
    <Card className="flex flex-col transition-shadow hover:shadow-soft">
      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: deck.colorHex }} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => router.push(`/flashcards/${deck.id}`)}
              className="block w-full truncate text-left text-sm font-semibold hover:text-primary"
            >
              {deck.name}
            </button>
            <p className="truncate text-xs text-muted-foreground">{deck.courseName}</p>
          </div>
          {deck.fromSharedLibrary ? (
            <Badge variant="outline" className="shrink-0 border-violet-400/60 text-[10px] text-violet-600 dark:text-violet-300">
              AI
            </Badge>
          ) : null}
        </div>

        {deck.description ? <p className="line-clamp-2 text-xs text-muted-foreground">{deck.description}</p> : null}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{t('deckProgress', { mastered: deck.masteredCount, total: deck.cardCount })}</span>
            <span className="tabular-nums">{masteredPercent}%</span>
          </div>
          <Progress value={masteredPercent} aria-label={t('deckProgressLabel', { name: deck.name })} />
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <Badge variant="outline" className="font-normal">
            {t('deckCounts.due', { count: deck.dueCount })}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t('deckCounts.new', { count: deck.newCount })}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t('deckCounts.learning', { count: deck.learningCount })}
          </Badge>
        </div>

        <div className="mt-auto flex gap-2 pt-1">
          <Button size="sm" className="flex-1 gap-1.5" disabled={deck.cardCount === 0} onClick={onReview}>
            <Play className="size-3.5" aria-hidden="true" />
            {t('reviewDeck')}
          </Button>
          <Button size="sm" variant="outline" className="flex-1" onClick={() => router.push(`/flashcards/${deck.id}`)}>
            {t('manageDeck')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
