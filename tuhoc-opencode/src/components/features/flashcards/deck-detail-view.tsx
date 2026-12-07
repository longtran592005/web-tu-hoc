'use client';

import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowLeft,
  CalendarClock,
  FileSpreadsheet,
  Layers,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { flashcardsService } from '@/services';
import { Link, useRouter } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { CardFormDialog, CsvImportDialog, DeckFormDialog } from './flashcard-dialogs';
import type { Flashcard } from '@/types';

/**
 * Trang chi tiết **một bộ thẻ** (mốc 4, mục 1): danh sách thẻ dài được **ảo hoá**
 * để mở được bộ vài nghìn thẻ mà vẫn mượt, kèm thêm/sửa/xoá thẻ và nhập/xuất CSV.
 */
export function DeckDetailView({ deckId }: { deckId: string }) {
  const t = useTranslations('flashcards.deck');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [cardDialogOpen, setCardDialogOpen] = useState(false);
  const [deckDialogOpen, setDeckDialogOpen] = useState(false);
  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [deletingCard, setDeletingCard] = useState<Flashcard | null>(null);
  const [deckDeleteOpen, setDeckDeleteOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const deckQuery = useQuery({
    queryKey: ['flashcards', 'deck', deckId],
    queryFn: () => flashcardsService.getDeck(deckId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const cardsQuery = useQuery({
    queryKey: ['flashcards', 'deck', deckId, 'cards', search],
    queryFn: () => flashcardsService.listCards(deckId, search || undefined),
    staleTime: QUERY_STALE_TIME.short,
  });

  const deleteCardMutation = useMutation({
    mutationFn: (cardId: string) => flashcardsService.deleteCard(cardId),
    onSuccess: () => {
      toast.success(t('cardDeleted'));
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
      setDeletingCard(null);
    },
    onError: () => toast.error(t('deleteFailed')),
  });

  const deleteDeckMutation = useMutation({
    mutationFn: () => flashcardsService.deleteDeck(deckId),
    onSuccess: () => {
      toast.success(t('deckDeleted'));
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
      router.push('/flashcards');
    },
    onError: () => toast.error(t('deleteFailed')),
  });

  const cards = useMemo(() => cardsQuery.data ?? [], [cardsQuery.data]);
  const virtualizer = useVirtualizer({
    count: cards.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 132,
    overscan: 6,
  });

  if (deckQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('loadingTitle')} />
        <ListSkeleton rows={6} />
      </div>
    );
  }

  if (deckQuery.isError || !deckQuery.data) {
    return (
      <div className="space-y-5">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link href="/flashcards">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('back')}
          </Link>
        </Button>
        <EmptyState icon={<Layers className="size-6" />} title={t('notFoundTitle')} description={t('notFoundDescription')} />
      </div>
    );
  }

  const deck = deckQuery.data;
  const totalCount = deck.cardCount ?? (deck as unknown as { totalCards?: number }).totalCards ?? 0;
  const masteredPercent = totalCount > 0 ? Math.round((deck.masteredCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="gap-1.5">
        <Link href="/flashcards">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('back')}
        </Link>
      </Button>

      <PageHeader
        eyebrow={deck.courseName}
        title={deck.name}
        description={deck.description || t('noDescription')}
        actions={
          <>
            <Button variant="outline" className="gap-1.5" onClick={() => setDeckDialogOpen(true)}>
              <Pencil className="size-4" aria-hidden="true" />
              {t('editDeck')}
            </Button>
            <Button variant="outline" className="gap-1.5" onClick={() => setCsvDialogOpen(true)}>
              <FileSpreadsheet className="size-4" aria-hidden="true" />
              {t('csv')}
            </Button>
            <Button className="gap-1.5" disabled={totalCount === 0} onClick={() => router.push(`/flashcards/review?deckId=${deck.id}&mode=due`)}>
              <Play className="size-4" aria-hidden="true" />
              {t('reviewDeck')}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label={t('stats.total')} value={totalCount} />
        <SummaryTile label={t('stats.due')} value={deck.dueCount} accent="text-warning-foreground" />
        <SummaryTile label={t('stats.new')} value={deck.newCount} accent="text-info" />
        <SummaryTile label={t('stats.mastered')} value={deck.masteredCount} accent="text-success" />
      </div>

      <Card>
        <CardContent className="space-y-2 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t('progressLabel', { mastered: deck.masteredCount, total: totalCount })}</span>
            <span className="tabular-nums">{masteredPercent}%</span>
          </div>
          <Progress value={masteredPercent} aria-label={t('progressAria')} />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-10"
            aria-label={t('searchLabel')}
          />
        </div>
        <Button className="gap-1.5" onClick={() => { setEditingCard(null); setCardDialogOpen(true); }}>
          <Plus className="size-4" aria-hidden="true" />
          {t('addCard')}
        </Button>
        <Button variant="ghost" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setDeckDeleteOpen(true)}>
          <Trash2 className="size-4" aria-hidden="true" />
          {t('deleteDeck')}
        </Button>
      </div>

      {cardsQuery.isPending ? (
        <ListSkeleton rows={5} />
      ) : cards.length === 0 ? (
        <EmptyState
          icon={<Wand2 className="size-6" />}
          title={search ? t('noMatchTitle') : t('emptyTitle')}
          description={search ? t('noMatchDescription') : t('emptyDescription')}
          action={
            search ? (
              <Button variant="outline" size="sm" onClick={() => setSearch('')}>
                {t('clearSearch')}
              </Button>
            ) : (
              <Button size="sm" onClick={() => { setEditingCard(null); setCardDialogOpen(true); }}>
                {t('addCard')}
              </Button>
            )
          }
        />
      ) : (
        <div ref={scrollRef} className="max-h-[32rem] overflow-y-auto rounded-xl border">
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const card = cards[virtualRow.index];
              return (
                <div
                  key={card.id}
                  ref={virtualizer.measureElement}
                  data-index={virtualRow.index}
                  className="absolute left-0 top-0 w-full border-b p-3 last:border-b-0"
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                >
                  <CardRow
                    card={card}
                    onEdit={() => { setEditingCard(card); setCardDialogOpen(true); }}
                    onDelete={() => setDeletingCard(card)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      <DeckFormDialog open={deckDialogOpen} onOpenChange={setDeckDialogOpen} deck={deck} />
      <CardFormDialog
        open={cardDialogOpen}
        onOpenChange={setCardDialogOpen}
        deckId={deckId}
        card={editingCard}
      />
      <CsvImportDialog open={csvDialogOpen} onOpenChange={setCsvDialogOpen} deckId={deckId} deckName={deck.name} />

      <ConfirmDialog
        open={Boolean(deletingCard)}
        onOpenChange={(open) => { if (!open) setDeletingCard(null); }}
        title={t('deleteCardTitle')}
        description={t('deleteCardDescription', { front: deletingCard?.front ?? '' })}
        confirmLabel={t('confirmDelete')}
        cancelLabel={t('cancel')}
        destructive
        loading={deleteCardMutation.isPending}
        onConfirm={() => { if (deletingCard) deleteCardMutation.mutate(deletingCard.id); }}
      />

      <ConfirmDialog
        open={deckDeleteOpen}
        onOpenChange={setDeckDeleteOpen}
        title={t('deleteDeckTitle')}
        description={t('deleteDeckDescription', { name: deck.name, count: deck.cardCount })}
        confirmLabel={t('confirmDelete')}
        cancelLabel={t('cancel')}
        destructive
        loading={deleteDeckMutation.isPending}
        onConfirm={() => deleteDeckMutation.mutate()}
      />
    </div>
  );
}

function SummaryTile({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={`text-2xl font-semibold tabular-nums ${accent ?? ''}`}>{formatNumber(value)}</p>
      </CardContent>
    </Card>
  );
}

function CardRow({ card, onEdit, onDelete }: { card: Flashcard; onEdit: () => void; onDelete: () => void }) {
  const t = useTranslations('flashcards.deck');
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-sm font-medium">{card.front}</p>
        <p className="line-clamp-2 text-xs text-muted-foreground">{card.back}</p>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <Badge variant="outline" className="font-normal">
            <CalendarClock className="mr-1 size-3" aria-hidden="true" />
            {card.sm2.dueDate ? t('dueOn', { date: card.sm2.dueDate }) : t('noDue')}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t('interval', { days: card.sm2.intervalDays })}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t('ease', { value: card.sm2.easeFactor.toFixed(2) })}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t(`origin.${card.createdBy}`)}
          </Badge>
          {card.tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="font-normal">
              #{tag}
            </Badge>
          ))}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon" onClick={onEdit} aria-label={t('editCardAria', { front: card.front })}>
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-destructive hover:text-destructive"
          onClick={onDelete}
          aria-label={t('deleteCardAria', { front: card.front })}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
