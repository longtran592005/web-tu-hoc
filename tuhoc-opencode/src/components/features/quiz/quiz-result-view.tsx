'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import {
  Award,
  BookOpenCheck,
  ChevronDown,
  CircleSlash,
  Layers,
  ListPlus,
  Route,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDurationShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { quizService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import { MarkdownContent } from '@/components/common/markdown-content';

/** Nạp động Recharts để không tăng gói JavaScript ban đầu (yêu cầu hiệu năng mốc 4) */
const RadarScoreChart = dynamic(() => import('@/components/common/radar-score-chart').then((mod) => mod.RadarScoreChart), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-xl bg-muted" />,
});

/**
 * Trang **kết quả luyện tập/thi thử** (mốc 4, mục 2).
 *
 * Điểm nhấn:
 * - Biểu đồ radar theo chủ đề + **bảng dữ liệu thay thế** cho trình đọc màn hình.
 * - Xem lại từng câu kèm **giải thích lưu sẵn** (không gọi AI).
 * - Câu sai đưa được vào **thẻ ghi nhớ** hoặc **danh sách ôn lại** — đều miễn phí.
 */
export function QuizResultView({ attemptId }: { attemptId: string }) {
  const t = useTranslations('quiz.result');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const resultQuery = useQuery({
    queryKey: ['quiz', 'result', attemptId],
    queryFn: () => quizService.getResult(attemptId),
    staleTime: QUERY_STALE_TIME.long,
  });

  const addCardsMutation = useMutation({
    mutationFn: (questionIds: string[]) => quizService.addWrongToFlashcards(attemptId, questionIds),
    onSuccess: (result) => {
      toast.success(t('addedCards', { created: result.created, deck: result.deckName }));
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
    },
    onError: () => toast.error(t('actionFailed')),
  });

  const addReviewMutation = useMutation({
    mutationFn: (questionIds: string[]) => quizService.addToReviewList(questionIds),
    onSuccess: (ids) => {
      toast.success(t('addedReview', { count: ids.length }));
      void queryClient.invalidateQueries({ queryKey: ['quiz'] });
    },
    onError: () => toast.error(t('actionFailed')),
  });

  const result = resultQuery.data ?? null;
  const wrongIds = useMemo(
    () => (result?.questionResults ?? []).filter((item) => !item.isCorrect).map((item) => item.questionId),
    [result],
  );

  if (resultQuery.isPending) {
    return <ListSkeleton rows={6} />;
  }

  if (!result) {
    return (
      <EmptyState
        icon={<CircleSlash className="size-6" />}
        title={t('notFoundTitle')}
        description={t('notFoundDescription')}
        action={
          <Button variant="outline" size="sm" onClick={() => router.push('/quiz')}>
            {t('backToQuiz')}
          </Button>
        }
      />
    );
  }

  const radarData = result.topicScores.map((topic) => ({ topic: topic.topic, percentage: topic.percentage }));
  const delta = result.comparedToClassAverage;
  const percentage = result.maxScore > 0 ? (result.score / result.maxScore) * 100 : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{result.courseName}</p>
          <h1 className="text-xl font-semibold">{result.quizTitle}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary" className="font-normal">
            {result.mode === 'exam' ? t('mode.exam') : t('mode.practice')}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t('duration', { duration: formatDurationShort(result.durationSeconds) })}
          </Badge>
          <Button variant="outline" size="sm" onClick={() => router.push('/quiz')}>
            {t('backToQuiz')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className={cn('sm:col-span-2', result.passed ? 'border-success/50' : 'border-warning/50')}>
          <CardContent className="flex items-center gap-4 p-5">
            <div className={cn('flex size-16 shrink-0 items-center justify-center rounded-2xl text-2xl font-semibold tabular-nums', result.passed ? 'bg-success/10 text-success' : 'bg-warning/15 text-warning-foreground')}>
              {Math.round(percentage)}%
            </div>
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <Award className={cn('size-4', result.passed ? 'text-success' : 'text-warning-foreground')} aria-hidden="true" />
                {result.passed ? t('passed') : t('notPassed')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('score', { score: result.score, max: result.maxScore })}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {delta >= 0 ? (
                  <TrendingUp className="size-3.5 text-success" aria-hidden="true" />
                ) : (
                  <TrendingDown className="size-3.5 text-destructive" aria-hidden="true" />
                )}
                {delta >= 0 ? t('aboveClass', { delta: Math.abs(Math.round(delta)) }) : t('belowClass', { delta: Math.abs(Math.round(delta)) })}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('breakdownTitle')}</p>
            <p className="text-sm text-success">{t('correct', { count: result.correctCount })}</p>
            <p className="text-sm text-destructive">{t('incorrect', { count: result.incorrectCount })}</p>
            <p className="text-sm text-muted-foreground">{t('skipped', { count: result.skippedCount })}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('xpTitle')}</p>
            <p className="text-sm">{t('xpHint')}</p>
            <p className="text-xs text-muted-foreground">{t('xpMilestone')}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Target className="size-4 text-primary" aria-hidden="true" />
              {t('radarTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RadarScoreChart
              data={radarData}
              ariaLabel={t('radarAria')}
              tableCaption={t('radarTableCaption', { quiz: result.quizTitle })}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('topicsTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <TopicList title={t('strongTopics')} topics={result.strongTopics} variant="success" empty={t('noStrong')} />
            <TopicList title={t('weakTopics')} topics={result.weakTopics} variant="destructive" empty={t('noWeak')} />

            {wrongIds.length > 0 ? (
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Button
                  size="sm"
                  className="gap-1.5"
                  disabled={addCardsMutation.isPending}
                  onClick={() => addCardsMutation.mutate(wrongIds)}
                >
                  <Layers className="size-3.5" aria-hidden="true" />
                  {t('addCards', { count: wrongIds.length })}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={addReviewMutation.isPending}
                  onClick={() => addReviewMutation.mutate(wrongIds)}
                >
                  <ListPlus className="size-3.5" aria-hidden="true" />
                  {t('addReview', { count: wrongIds.length })}
                </Button>
                <Badge variant="outline" className="border-success/50 font-normal text-success">
                  {t('freeBadge')}
                </Badge>
              </div>
            ) : (
              <p className="border-t pt-3 text-xs text-success">{t('allCorrect')}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {result.recommendations.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Route className="size-4 text-primary" aria-hidden="true" />
              {t('recommendationsTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {result.recommendations.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => router.push(item.href)}
                className="flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent/40"
              >
                <BookOpenCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.title}</span>
                  <span className="block text-xs text-muted-foreground">{item.reason}</span>
                </span>
                <Badge variant="outline" className="shrink-0 font-normal">
                  {t('minutes', { minutes: item.minutes })}
                </Badge>
              </button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('reviewTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {result.questionResults.map((item) => {
            const open = expanded[item.questionId] ?? false;
            return (
              <div key={item.questionId} className="rounded-xl border">
                <button
                  type="button"
                  className="flex w-full items-start gap-3 p-3 text-left"
                  aria-expanded={open}
                  onClick={() => setExpanded((previous) => ({ ...previous, [item.questionId]: !open }))}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium',
                      item.isCorrect ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive',
                    )}
                    aria-hidden="true"
                  >
                    {item.index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <MarkdownContent content={item.content} className="line-clamp-2 text-sm" />
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Badge variant="outline" className="font-normal">
                        {item.topic}
                      </Badge>
                      <Badge variant="outline" className="font-normal">
                        {t('timeSpent', { seconds: item.timeSpentSeconds })}
                      </Badge>
                      {item.tooSlow ? (
                        <Badge variant="outline" className="border-warning/50 font-normal text-warning-foreground">
                          {t('tooSlow')}
                        </Badge>
                      ) : null}
                    </span>
                  </span>
                  <ChevronDown className={cn('mt-1 size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
                </button>

                {open ? (
                  <div className="space-y-2 border-t p-3 text-xs">
                    <p className="text-destructive">
                      {t('yourAnswer', { answer: item.userAnswerLabels.join(', ') || t('noAnswer') })}
                    </p>
                    <p className="text-success">{t('correctAnswer', { answer: item.correctAnswerLabels.join(', ') })}</p>
                    <div className="rounded-lg bg-muted/40 p-2">
                      <p className="mb-1 font-medium">{t('explanationTitle')}</p>
                      <MarkdownContent content={item.explanation} className="text-xs" />
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

function TopicList({
  title,
  topics,
  variant,
  empty,
}: {
  title: string;
  topics: string[];
  variant: 'success' | 'destructive';
  empty: string;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      {topics.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {topics.map((topic) => (
            <Badge
              key={topic}
              variant="outline"
              className={cn('font-normal', variant === 'success' ? 'border-success/50 text-success' : 'border-destructive/50 text-destructive')}
            >
              {topic}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
