'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Timer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { PLACEMENT } from '@/lib/constants';
import { formatDurationShort } from '@/lib/format';
import { placementService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { QuizQuestionPanel } from '../quiz/quiz-question-panel';
import { PlacementResultPanel } from './placement-result-panel';
import type { PlacementResult, QuizAnswer, QuizQuestion } from '@/types';

/**
 * Trình làm **bài kiểm tra đầu vào thích ứng** (mốc 4, mục 3).
 *
 * Mỗi lần chỉ hiện một câu. Câu kế tiếp do `lib/placement.ts` chọn (thuần, không
 * gọi AI): bắt đầu ở mức trung bình, đúng ⇒ khó hơn, sai ⇒ dễ hơn, và luôn ưu
 * tiên chủ đề chưa hỏi. Tiến độ lưu tự động nên **thoát ra vẫn làm tiếp được**.
 */
export function PlacementSessionView({ testId }: { testId: string }) {
  const t = useTranslations('placement.session');
  const router = useRouter();

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [history, setHistory] = useState<QuizAnswer[]>([]);
  const [current, setCurrent] = useState<QuizQuestion | null>(null);
  const [draft, setDraft] = useState<QuizAnswer | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const autoSubmittedRef = useRef(false);
  const startedAtRef = useRef(Date.now());
  const currentStartRef = useRef(Date.now());

  const testQuery = useQuery({
    queryKey: ['placement', 'test', testId],
    queryFn: () => placementService.getTest(testId),
    staleTime: Infinity,
  });

  const submitMutation = useMutation({
    mutationFn: (payload: { answers: QuizAnswer[]; auto?: boolean }) =>
      placementService.submit({
        attemptId: attemptId as string,
        answers: payload.answers,
        durationSeconds: Math.max(60, Math.round((Date.now() - startedAtRef.current) / 1000)),
      }),
    onSuccess: ({ result: value }) => {
      setResult(value);
      toast.success(t('submitted'));
    },
    onError: () => toast.error(t('submitFailed')),
  });

  const pullNext = useCallback(
    async (id: string, answers: QuizAnswer[]) => {
      setLoadingNext(true);
      setLoadError(null);
      try {
        const next = await placementService.nextQuestion({ attemptId: id, answers });
        if (!next) {
          // Hết câu hỏi thích ứng -> tự động nộp bài để chấm điểm (không treo)
          const res = await placementService.submit({
            attemptId: id,
            answers,
            durationSeconds: Math.max(60, Math.round((Date.now() - startedAtRef.current) / 1000)),
          });
          setResult(res.result);
          toast.success(t('submitted'));
          return;
        }
        setCurrent(next);
        setDraft(null);
        currentStartRef.current = Date.now();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối khi tải câu hỏi tiếp theo.';
        setLoadError(msg);
      } finally {
        setLoadingNext(false);
      }
    },
    [t],
  );

  // Bắt đầu (hoặc làm tiếp) rồi lấy câu hỏi đầu tiên
  useEffect(() => {
    if (!testQuery.data || attemptId) return;
    let cancelled = false;
    void (async () => {
      try {
        const session = await placementService.startTest({ testId });
        if (cancelled) return;
        setAttemptId(session.attemptId);
        setHistory(session.history);
        setRemainingSeconds(session.remainingSeconds);
        startedAtRef.current = Date.now();
        await pullNext(session.attemptId, session.history);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Không thể khởi tạo phiên kiểm tra.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [testQuery.data, testId, attemptId, pullNext]);

  // Đồng hồ đếm ngược (bài kiểm tra cũng có giới hạn thời gian).
  // Chỉ cần bật/tắt bộ đếm nên theo dõi một giá trị boolean thay vì số giây mỗi tick.
  const countdownActive = remainingSeconds !== null && !result;
  useEffect(() => {
    if (!countdownActive) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((value) => (value === null ? value : Math.max(0, value - 1)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdownActive]);

  const finish = useCallback(
    (answers: QuizAnswer[]) => {
      if (submitMutation.isPending) return;
      submitMutation.mutate({ answers });
    },
    [submitMutation],
  );

  useEffect(() => {
    if (remainingSeconds === null || remainingSeconds > 0 || result) return;
    if (autoSubmittedRef.current || submitMutation.isPending) return;
    autoSubmittedRef.current = true;
    toast.warning(t('autoSubmitted'));
    // Hết giờ vẫn giữ câu đang làm nếu người học đã chọn đáp án
    const answers = current && draft && hasAnswer(draft) ? [...history, draft] : history;
    finish(answers);
  }, [remainingSeconds, result, finish, history, draft, current, submitMutation.isPending, t]);

  // Lưu tiến độ định kỳ để làm tiếp sau khi thoát
  useEffect(() => {
    if (!attemptId || result) return;
    const timer = window.setInterval(() => {
      void placementService.saveProgress({
        attemptId,
        answers: history,
        remainingSeconds: remainingSeconds ?? 0,
      });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [attemptId, history, remainingSeconds, result]);

  const tracker = useStudyTracker({
    resourceId: attemptId ?? 'placement-pending',
    resourceTitle: testQuery.data?.title ?? '',
    resourceType: 'quiz',
    courseId: testQuery.data?.courseId,
    enabled: Boolean(attemptId) && !result,
  });

  const answeredCount = history.length;
  const maxQuestions = testQuery.data?.questionCount ?? PLACEMENT.maxQuestions;
  const progressPercent = Math.min(100, (answeredCount / Math.max(1, maxQuestions)) * 100);

  const next = async () => {
    if (!attemptId || !current || !draft || !hasAnswer(draft)) return;
    const answers = [...history, draft];
    setHistory(answers);
    void placementService.saveProgress({ attemptId, answers, remainingSeconds: remainingSeconds ?? 0 });
    await pullNext(attemptId, answers);
  };

  const finishNow = () => {
    if (!attemptId) return;
    const answers = current && draft && hasAnswer(draft) ? [...history, draft] : history;
    setHistory(answers);
    finish(answers);
  };

  const explanationFor = useMemo(
    () => t('adaptiveHint'),
    [t],
  );

  if (testQuery.isPending || (!attemptId && !testQuery.isError)) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <ListSkeleton rows={6} />
      </div>
    );
  }

  if (testQuery.isError || !testQuery.data) {
    return (
      <EmptyState
        icon={<Info className="size-6" />}
        title={t('notFoundTitle')}
        description={t('notFoundDescription')}
        action={
          <Button variant="outline" size="sm" onClick={() => router.push('/placement')}>
            {t('backToList')}
          </Button>
        }
      />
    );
  }

  if (result) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm" className="gap-1.5">
            <a href="/placement">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t('backToList')}
            </a>
          </Button>
          <Badge variant="secondary" className="font-normal">
            {t('resultBadge')}
          </Badge>
        </div>
        <PlacementResultPanel result={result} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <a href="/placement">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('exit')}
          </a>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-normal">
            {testQuery.data.courseName}
          </Badge>
          {remainingSeconds !== null ? (
            <Badge
              variant="outline"
              className={
                remainingSeconds <= 60
                  ? 'gap-1 border-destructive/50 font-normal tabular-nums text-destructive'
                  : 'gap-1 font-normal tabular-nums'
              }
            >
              <Timer className="size-3.5" aria-hidden="true" />
              {formatDurationShort(remainingSeconds)}
            </Badge>
          ) : null}
          <Badge variant="outline" className="font-normal">
            {t('studyMinutes', { minutes: tracker.todayMinutes })}
          </Badge>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('progress', { answered: answeredCount, max: maxQuestions })}</span>
          <span>{t('remainingHint', { remaining: Math.max(0, maxQuestions - answeredCount) })}</span>
        </div>
        <Progress
          value={progressPercent}
          aria-label={t('progressAria', { answered: answeredCount, max: maxQuestions })}
        />
      </div>

      <p className="flex items-start gap-2 rounded-lg border border-info/40 bg-info/10 p-2 text-xs text-info">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {explanationFor}
      </p>

      <Card>
        <CardContent className="space-y-5 p-5">
          {loadError ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm font-medium text-destructive">{loadError}</p>
              <div className="flex justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => attemptId && void pullNext(attemptId, history)}
                >
                  Thử lại
                </Button>
                {history.length > 0 ? (
                  <Button size="sm" onClick={finishNow} disabled={submitMutation.isPending}>
                    Nộp bài với {history.length} câu đã trả lời
                  </Button>
                ) : null}
              </div>
            </div>
          ) : loadingNext || !current ? (
            <div className="space-y-3 py-6">
              <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
              <div className="h-10 w-full animate-pulse rounded bg-muted" />
              <div className="h-10 w-full animate-pulse rounded bg-muted" />
            </div>
          ) : (
            <>
              <QuizQuestionPanel
                question={current}
                index={answeredCount}
                total={maxQuestions}
                answer={draft ?? undefined}
                revealed={false}
                onAnswer={(patch) =>
                  setDraft((previous) => ({
                    questionId: current.id,
                    selectedOptionIds: previous?.selectedOptionIds ?? [],
                    answerText: previous?.answerText,
                    timeSpentSeconds: Math.max(1, Math.round((Date.now() - currentStartRef.current) / 1000)),
                    flagged: false,
                    ...patch,
                  }))
                }
              />

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                <Button variant="ghost" size="sm" onClick={finishNow} disabled={submitMutation.isPending}>
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  {t('finishEarly')}
                </Button>
                <Button
                  className="gap-1.5"
                  disabled={!draft || !hasAnswer(draft) || loadingNext || submitMutation.isPending}
                  onClick={() => void next()}
                >
                  {t('next')}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function hasAnswer(answer: QuizAnswer): boolean {
  if (answer.answerText) return answer.answerText.trim().length > 0;
  return answer.selectedOptionIds.length > 0;
}
