'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Layers,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDurationShort, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { flashcardsService } from '@/services';
import { useRouter } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import { MarkdownContent } from '@/components/common/markdown-content';
import { CodeBlock } from '@/components/common/code-block';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { REVIEW_RATING_LABELS, type FlashcardPreferences, type ReviewQueueItem, type ReviewRating, type ReviewSessionMode, type ReviewSessionState } from '@/types';

/** Số lượt tối đa cho mỗi lựa chọn "giới hạn thẻ trong phiên" */
const LIMIT_OPTIONS = [10, 20, 50, 0] as const;
const RATINGS: ReviewRating[] = [0, 1, 2, 3];
const RATING_KEYS: Record<ReviewRating, string> = {
  0: 'again',
  1: 'hard',
  2: 'good',
  3: 'easy',
};
const RATING_STYLES: Record<ReviewRating, string> = {
  0: 'border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20',
  1: 'border-warning/50 bg-warning/15 text-warning-foreground hover:bg-warning/25',
  2: 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/20',
  3: 'border-success/40 bg-success/10 text-success hover:bg-success/20',
};

/**
 * Phiên **ôn thẻ** (mốc 4, mục 1).
 *
 * Bám sát yêu cầu:
 * - Thẻ tới hạn trước, thẻ mới sau; giới hạn thẻ mới/ngày chỉnh được và lưu theo tài khoản.
 * - Lật thẻ, 4 nút đánh giá, **xem trước khoảng cách ôn của cả 4 nút**.
 * - Phím tắt: Space lật, 1–4 chấm điểm, Z hoàn tác lần chấm gần nhất.
 * - Thời gian học ghi qua `useStudyTracker` với hoạt động `flashcard` nên `/stats` khớp.
 */
export function ReviewSessionView({ initialDeckId, initialMode }: { initialDeckId?: string; initialMode?: string }) {
  const t = useTranslations('flashcards.session');
  const router = useRouter();
  const queryClient = useQueryClient();

  const [deckId, setDeckId] = useState<string | undefined>(initialDeckId);
  const [mode, setMode] = useState<ReviewSessionMode>((initialMode as ReviewSessionMode) || 'due');
  const [limit, setLimit] = useState<number>(20);
  const [session, setSession] = useState<ReviewSessionState | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [finished, setFinished] = useState(false);
  const [startedAtMs] = useState(() => Date.now());
  const startedRef = useRef(false);

  const overviewQuery = useQuery({
    queryKey: ['flashcards', 'overview'],
    queryFn: () => flashcardsService.getOverview(),
    staleTime: QUERY_STALE_TIME.short,
  });
  const decks = useMemo(() => overviewQuery.data?.decks ?? [], [overviewQuery.data]);
  const preferences = overviewQuery.data?.preferences;

  // Chưa chọn bộ thẻ (nút "Ôn tất cả") ⇒ tự chọn bộ có nhiều thẻ tới hạn nhất
  useEffect(() => {
    if (deckId || decks.length === 0) return;
    const best = [...decks].sort((a, b) => b.dueCount - a.dueCount || b.cardCount - a.cardCount)[0];
    setDeckId(best.id);
  }, [deckId, decks]);

  const startMutation = useMutation({
    mutationFn: (payload: { deckId: string; mode: ReviewSessionMode; limit?: number }) =>
      flashcardsService.startSession({
        deckId: payload.deckId,
        mode: payload.mode,
        limit: payload.limit === 0 ? undefined : payload.limit,
        prefs: preferences ? { ...preferences } : undefined,
      }),
    onSuccess: (state) => {
      setSession(state);
      setIndex(0);
      setFlipped(false);
      setFinished(false);
    },
    onError: () => toast.error(t('startFailed')),
  });

  // Bắt đầu khi đã biết bộ thẻ; chỉ chạy một lần cho mỗi lần vào trang
  useEffect(() => {
    if (!deckId || startedRef.current || !preferences) return;
    startedRef.current = true;
    startMutation.mutate({ deckId, mode, limit });
  }, [deckId, preferences, mode, limit, startMutation]);

  const reviewMutation = useMutation({
    mutationFn: (rating: ReviewRating) =>
      flashcardsService.reviewCard({
        cardId: session!.queue[index].card.id,
        deckId: session!.deckId,
        rating,
        responseSeconds: Math.max(1, Math.round((Date.now() - startedAtMs - index * 8_000) / 1000)),
      }),
    onSuccess: () => {
      setFlipped(false);
      setIndex((value) => value + 1);
    },
    onError: () => toast.error(t('rateFailed')),
  });

  const undoMutation = useMutation({
    mutationFn: () => flashcardsService.undoLastReview(session!.id),
    onSuccess: (state) => {
      setSession(state);
      setIndex((value) => Math.max(0, value - 1));
      setFlipped(false);
    },
    onError: () => toast.error(t('undoFailed')),
  });

  const finishMutation = useMutation({
    mutationFn: (payload: { sessionId: string; deckId: string; durationSeconds: number }) =>
      flashcardsService.finishSession(payload),
    onSuccess: () => {
      setFinished(true);
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
    },
    onError: () => toast.error(t('finishFailed')),
  });

  const tracker = useStudyTracker({
    resourceId: session?.id ?? 'flashcards-pending',
    resourceTitle: session?.deckName ?? '',
    resourceType: 'flashcard',
    courseId: decks.find((deck) => deck.id === session?.deckId)?.courseId,
    enabled: Boolean(session) && !finished,
  });

  const queue = session?.queue ?? [];
  const current: ReviewQueueItem | undefined = queue[index];
  const total = queue.length;
  const done = Math.min(index, total);

  const finish = useCallback(() => {
    if (!session) return;
    const durationSeconds = Math.max(60, tracker.activeSeconds || Math.round((Date.now() - startedAtMs) / 1000));
    finishMutation.mutate({ sessionId: session.id, deckId: session.deckId, durationSeconds });
  }, [session, tracker.activeSeconds, startedAtMs, finishMutation]);

  // Tự kết thúc khi hết thẻ
  useEffect(() => {
    if (session && !finished && total > 0 && index >= total && !finishMutation.isPending && !finishMutation.isSuccess) {
      finish();
    }
  }, [session, finished, total, index, finish, finishMutation.isPending, finishMutation.isSuccess]);

  const rate = useCallback(
    (rating: ReviewRating) => {
      if (!session || !current || !flipped || reviewMutation.isPending) return;
      reviewMutation.mutate(rating);
    },
    [session, current, flipped, reviewMutation],
  );

  // Phím tắt: Space lật, 1–4 chấm điểm, Z hoàn tác
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      if (typing) return;
      if (event.code === 'Space') {
        event.preventDefault();
        if (current && !finished) setFlipped((value) => !value);
        return;
      }
      if (event.key === 'z' || event.key === 'Z') {
        if (index > 0 && !undoMutation.isPending) undoMutation.mutate();
        return;
      }
      const digit = Number.parseInt(event.key, 10);
      if (digit >= 1 && digit <= 4 && !Number.isNaN(digit)) {
        event.preventDefault();
        rate((digit - 1) as ReviewRating);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [current, finished, index, rate, undoMutation]);

  const setPreference = useMutation({
    mutationFn: (patch: Partial<FlashcardPreferences>) => flashcardsService.updatePreferences(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['flashcards', 'overview'], (previous: typeof overviewQuery.data) =>
        previous ? { ...previous, preferences: updated } : previous,
      );
      toast.success(t('prefsSaved'));
    },
    onError: () => toast.error(t('prefsFailed')),
  });

  const modeOptions = useMemo<Array<{ value: ReviewSessionMode; label: string }>>(
    () => [
      { value: 'due', label: t('mode.due') },
      { value: 'all', label: t('mode.all') },
      { value: 'new', label: t('mode.new') },
      { value: 'weak', label: t('mode.weak') },
    ],
    [t],
  );

  if (overviewQuery.isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <ListSkeleton rows={5} />
      </div>
    );
  }

  if (!deckId || decks.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <a href="/flashcards">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('back')}
          </a>
        </Button>
        <EmptyState
          icon={<Layers className="size-6" />}
          title={t('noDecksTitle')}
          description={t('noDecksDescription')}
        />
      </div>
    );
  }

  if (startMutation.isPending && !session) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <ListSkeleton rows={5} />
      </div>
    );
  }

  if (session && total === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <a href={`/flashcards/${session.deckId}`}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('back')}
          </a>
        </Button>
        <EmptyState
          icon={<CheckCircle2 className="size-6 text-success" />}
          title={t('nothingDueTitle')}
          description={t('nothingDueDescription', { deck: session.deckName })}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                className="gap-1.5"
                onClick={() => startMutation.mutate({ deckId: session.deckId, mode: 'all', limit: 20 })}
              >
                <Play className="size-3.5" aria-hidden="true" />
                {t('reviewAll')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => router.push('/flashcards')}>
                {t('backToList')}
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  /* ------------------------------- TỔNG KẾT ------------------------------- */

  if (finished && finishMutation.data) {
    const summary = finishMutation.data.summary;
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <Card>
          <CardContent className="space-y-5 p-6 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-success/10">
              <CheckCircle2 className="size-7 text-success" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold">{t('summary.title')}</h1>
              <p className="text-sm text-muted-foreground">{t('summary.deck', { deck: session?.deckName ?? '' })}</p>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
              <SummaryCell label={t('summary.reviewed')} value={formatNumber(summary.reviewedCards)} />
              <SummaryCell label={t('summary.correctRate')} value={`${Math.round(summary.correctRate * 100)}%`} />
              <SummaryCell label={t('summary.duration')} value={formatDurationShort(summary.durationSeconds)} />
              <SummaryCell label={t('summary.mastered')} value={formatNumber(summary.masteredToday)} />
            </dl>

            <div className="space-y-1.5 rounded-xl border bg-muted/30 p-3 text-left">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t('summary.deckProgress')}</span>
                <span className="tabular-nums">{summary.deckProgressPercent}%</span>
              </div>
              <Progress value={summary.deckProgressPercent} aria-label={t('summary.deckProgressAria')} />
              {summary.nextDueDate ? (
                <p className="text-xs text-muted-foreground">{t('summary.nextDue', { date: summary.nextDueDate })}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button className="gap-1.5" onClick={() => { startedRef.current = false; setSession(null); setFinished(false); startMutation.mutate({ deckId: session!.deckId, mode, limit }); }}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t('summary.again')}
              </Button>
              <Button variant="outline" onClick={() => router.push(`/flashcards/${session?.deckId ?? ''}`)}>
                {t('summary.backToDeck')}
              </Button>
              <Button variant="ghost" onClick={() => router.push('/flashcards')}>
                {t('summary.allDecks')}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              {t('summary.studyTime', { minutes: tracker.todayMinutes })}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  /* -------------------------------- ĐANG ÔN -------------------------------- */

  const previews = current?.preview ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <a href={`/flashcards/${session?.deckId ?? ''}`}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('back')}
          </a>
        </Button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary" className="font-normal">
            {t('progress', { done, total })}
          </Badge>
          {tracker.todayMinutes > 0 ? (
            <Badge variant="outline" className="font-normal">
              {t('todayMinutes', { minutes: tracker.todayMinutes })}
            </Badge>
          ) : null}
          {tracker.pauseReason ? (
            <Badge variant="outline" className="border-warning/50 font-normal text-warning-foreground">
              {t(`pause.${tracker.pauseReason}`)}
            </Badge>
          ) : null}
        </div>
      </div>

      <Progress value={total > 0 ? (done / total) * 100 : 0} aria-label={t('progressAria', { done, total })} />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
        <div className="space-y-1.5">
          <Label htmlFor="review-deck" className="text-xs">
            {t('setup.deck')}
          </Label>
          <Select
            value={deckId}
            onValueChange={(value) => {
              setDeckId(value);
              startedRef.current = false;
              setSession(null);
              startMutation.mutate({ deckId: value, mode, limit });
            }}
          >
            <SelectTrigger id="review-deck" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {decks.map((deck) => (
                <SelectItem key={deck.id} value={deck.id}>
                  {t('setup.deckOption', { name: deck.name, due: deck.dueCount })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="review-mode" className="text-xs">
            {t('setup.mode')}
          </Label>
          <Select
            value={mode}
            onValueChange={(value) => {
              const next = value as ReviewSessionMode;
              setMode(next);
              startedRef.current = false;
              setSession(null);
              startMutation.mutate({ deckId, mode: next, limit });
            }}
          >
            <SelectTrigger id="review-mode" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modeOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="review-limit" className="text-xs">
            {t('setup.limit')}
          </Label>
          <Select
            value={String(limit)}
            onValueChange={(value) => {
              const next = Number.parseInt(value, 10);
              setLimit(next);
              startedRef.current = false;
              setSession(null);
              startMutation.mutate({ deckId, mode, limit: next });
            }}
          >
            <SelectTrigger id="review-limit" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIMIT_OPTIONS.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option === 0 ? t('setup.noLimit') : t('setup.limitOption', { count: option })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {preferences ? (
          <div className="space-y-1.5">
            <Label htmlFor="review-new-cap" className="text-xs">
              {t('setup.newPerDay')}
            </Label>
            <Select
              value={String(preferences.newCardsPerDay)}
              onValueChange={(value) => setPreference.mutate({ newCardsPerDay: Number.parseInt(value, 10) })}
            >
              <SelectTrigger id="review-new-cap" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[10, 20, 30, 50].map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      {current ? (
        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <Badge variant="outline" className="font-normal">
                {t(`reason.${current.reason}`)}
              </Badge>
              <span className="text-xs text-muted-foreground">{t('hintHotkeys')}</span>
            </div>

            {preferences?.showHintBeforeAnswer && current.card.hint && !flipped ? (
              <p className="flex items-start gap-2 rounded-lg border border-info/40 bg-info/10 p-2 text-sm text-info">
                <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {current.card.hint}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => setFlipped((value) => !value)}
              className={cn(
                'w-full rounded-2xl border-2 border-dashed p-6 text-left transition-colors',
                flipped ? 'border-primary/40 bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/40 hover:bg-accent/40',
              )}
              aria-label={flipped ? t('flipBack') : t('flipFront')}
            >
              <div className="space-y-3">
                <MarkdownContent content={current.card.front} className="text-base font-medium" />
                {flipped ? (
                  <div className="space-y-3 border-t pt-3">
                    <MarkdownContent content={current.card.back} className="text-sm" />
                    {current.card.codeSnippet ? (
                      <CodeBlock code={current.card.codeSnippet} language="javascript" compact />
                    ) : null}
                    {current.card.hint ? (
                      <p className="text-xs text-muted-foreground">💡 {current.card.hint}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">{t('flipPrompt')}</p>
                )}
              </div>
            </button>

            {flipped ? (
              <div className="space-y-2">
                <div
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                  role="group"
                  aria-label={t('ratingGroupLabel')}
                >
                  {RATINGS.map((rating, order) => {
                    const preview = previews.find((item) => item.rating === rating);
                    return (
                      <Button
                        key={rating}
                        variant="outline"
                        className={cn('h-auto flex-col gap-1 py-2.5', RATING_STYLES[rating])}
                        disabled={reviewMutation.isPending}
                        onClick={() => rate(rating)}
                        aria-label={t('ratingAria', {
                          label: REVIEW_RATING_LABELS[rating],
                          shortcut: order + 1,
                          interval: preview ? intervalLabel(preview.intervalDays, preview.rating, t) : '',
                        })}
                      >
                        <span className="flex items-center gap-1 text-sm font-medium">
                          <kbd className="rounded border px-1 text-[10px] opacity-70">{order + 1}</kbd>
                          {t(`rating.${RATING_KEYS[rating]}`)}
                        </span>
                        <span className="text-[11px] opacity-80">
                          {preview ? intervalLabel(preview.intervalDays, preview.rating, t) : '—'}
                        </span>
                      </Button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5"
                    disabled={index === 0 || undoMutation.isPending}
                    onClick={() => undoMutation.mutate()}
                  >
                    <Undo2 className="size-3.5" aria-hidden="true" />
                    {t('undo')}
                  </Button>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={finish} disabled={finishMutation.isPending}>
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    {t('finishEarly')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  {t('spacePrompt')}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="flex justify-center py-10">
          <XCircle className="size-6 animate-pulse text-muted-foreground" aria-hidden="true" />
        </div>
      )}

      <p aria-live="polite" className="sr-only">
        {current ? t('srStatus', { done: done + 1, total, flipped: flipped ? 1 : 0 }) : ''}
      </p>
    </div>
  );
}

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Nhãn khoảng cách ôn: nút "Quên" luôn hiển thị riêng để không gây hiểu nhầm "0 ngày" */
function intervalLabel(days: number, rating: ReviewRating, t: (key: string, values?: Record<string, string | number>) => string): string {
  if (rating === 0 || days <= 0) return t('interval.underOneDay');
  if (days === 1) return t('interval.oneDay');
  return t('interval.nDays', { count: days });
}
