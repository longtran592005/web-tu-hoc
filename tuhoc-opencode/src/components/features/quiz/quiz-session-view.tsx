'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { AlertTriangle, ArrowLeft, ArrowRight, Clock, Flag, ListChecks, Send, Timer } from 'lucide-react';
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
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { QuizQuestionPanel, isAnswerCorrect } from './quiz-question-panel';
import type { QuizAnswer, QuizDraft } from '@/types';

/** Khoảng thời gian tự lưu bản nháp (giây) */
const AUTOSAVE_SECONDS = 5;

/**
 * Trình làm bài dùng chung cho **luyện tập** và **thi thử** (mốc 4, mục 2).
 *
 * Ba điểm cần nhớ:
 * 1. **Bản nháp sống qua F5**: câu trả lời + vị trí + thời gian còn lại được lưu định kỳ.
 * 2. **Thi thử có đồng hồ**: hết giờ thì **tự nộp** (không cần người học bấm).
 * 3. **Luyện tập hiện đáp án ngay**: dùng bể câu hỏi có sẵn giải thích, không gọi AI.
 */
export function QuizSessionView({ attemptId }: { attemptId: string }) {
  const t = useTranslations('quiz.session');
  const router = useRouter();
  const queryClient = useQueryClient();

  const [answers, setAnswers] = useState<Record<string, QuizAnswer>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const savedAtRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);

  const sessionQuery = useQuery({
    queryKey: ['quiz', 'session', attemptId],
    queryFn: () => quizService.getSession(attemptId),
    staleTime: Infinity,
  });

  const session = sessionQuery.data ?? null;
  // Backend trả { attemptId, isCompleted: true } (không có config/questions)
  // khi bài đã nộp ⇒ chuyển thẳng sang trang kết quả thay vì crash.
  const sessionCompleted = Boolean(session?.isCompleted);
  const isExam = session?.config?.mode === 'exam';

  useEffect(() => {
    if (sessionCompleted) router.replace(`/quiz/result/${attemptId}`);
  }, [sessionCompleted, attemptId, router]);

  // Nạp bản nháp (nếu có) để F5 không mất bài
  useEffect(() => {
    if (!session || hydrated || sessionCompleted) return;
    let cancelled = false;
    void (async () => {
      const draft = await quizService.getDraft(attemptId);
      if (cancelled) return;
      if (draft) {
        setAnswers(Object.fromEntries(draft.answers.map((answer) => [answer.questionId, answer])));
        setCurrentIndex(Math.min(draft.currentIndex, session.questions.length - 1));
        setRemainingSeconds(Math.min(draft.remainingSeconds, session.durationSeconds));
      } else {
        setRemainingSeconds(session.durationSeconds);
      }
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [session, attemptId, hydrated, sessionCompleted]);

  const saveDraft = useCallback(
    async (patch?: Partial<QuizDraft>) => {
      if (!session) return;
      const draft: QuizDraft = {
        attemptId,
        answers: Object.values(answers),
        currentIndex,
        remainingSeconds: remainingSeconds ?? session.durationSeconds,
        savedAt: new Date().toISOString(),
        ...patch,
      };
      try {
        await quizService.saveDraft(draft);
        savedAtRef.current = Date.now();
      } catch {
        /* mất mạng thì bỏ qua, lần lưu sau sẽ thử lại */
      }
    },
    [session, attemptId, answers, currentIndex, remainingSeconds],
  );

  // Đồng hồ thi thử: đếm ngược và tự nộp khi hết giờ.
  // Chỉ cần bật/tắt bộ đếm nên theo dõi một giá trị boolean thay vì số giây mỗi tick.
  const examCountdownActive = hydrated && isExam && remainingSeconds !== null;
  useEffect(() => {
    if (!examCountdownActive) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((value) => (value === null ? value : Math.max(0, value - 1)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [examCountdownActive]);

  const submitMutation = useMutation({
    mutationFn: (payload: { autoSubmitted?: boolean }) =>
      quizService.submitAttempt({
        attemptId,
        answers: Object.values(answers),
        durationSeconds: session ? session.durationSeconds - (remainingSeconds ?? 0) : 0,
        autoSubmitted: payload.autoSubmitted,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['quiz'] });
      router.replace(`/quiz/result/${attemptId}`);
    },
    onError: () => toast.error(t('submitFailed')),
  });

  const submit = useCallback(
    (autoSubmitted = false) => {
      if (submitMutation.isPending) return;
      submitMutation.mutate({ autoSubmitted });
    },
    [submitMutation],
  );

  // Hết giờ ⇒ tự nộp đúng một lần
  useEffect(() => {
    if (!isExam || remainingSeconds === null || remainingSeconds > 0) return;
    if (autoSubmittedRef.current || submitMutation.isPending) return;
    autoSubmittedRef.current = true;
    toast.warning(t('autoSubmitted'));
    submit(true);
  }, [isExam, remainingSeconds, submit, submitMutation.isPending, t]);

  // Tự lưu định kỳ
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setInterval(() => {
      void saveDraft();
    }, AUTOSAVE_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [hydrated, saveDraft]);

  const tracker = useStudyTracker({
    resourceId: attemptId,
    resourceTitle: session?.quizTitle ?? '',
    resourceType: 'quiz',
    courseId: session?.courseId,
    enabled: Boolean(session) && !sessionCompleted && !submitMutation.isSuccess,
  });

  const questions = useMemo(() => session?.questions ?? [], [session]);
  const current = questions[currentIndex];
  const answeredCount = useMemo(
    () => questions.filter((question) => hasAnswer(answers[question.id])).length,
    [questions, answers],
  );
  const flaggedCount = useMemo(
    () => Object.values(answers).filter((answer) => answer.flagged).length,
    [answers],
  );

  const setAnswer = useCallback(
    (questionId: string, patch: Partial<QuizAnswer>) => {
      setAnswers((previous) => {
        const base: QuizAnswer = previous[questionId] ?? {
          questionId,
          selectedOptionIds: [],
          timeSpentSeconds: 0,
          flagged: false,
        };
        return { ...previous, [questionId]: { ...base, ...patch } };
      });
    },
    [],
  );

  if (sessionQuery.isPending || !hydrated) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <ListSkeleton rows={6} />
      </div>
    );
  }

  if (!session) {
    return (
      <EmptyState
        icon={<ListChecks className="size-6" />}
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

  const hasCurrentAnswer = Boolean(current && hasAnswer(answers[current.id]));
  const revealed = !isExam && Boolean(session.config?.showAnswerImmediately) && hasCurrentAnswer;
  const progressValue = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <a href="/quiz">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('exit')}
          </a>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="font-normal">
            {isExam ? t('mode.exam') : t('mode.practice')}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {session.courseName}
          </Badge>
          {isExam && remainingSeconds !== null ? (
            <Badge
              variant="outline"
              className={cn(
                'gap-1 font-normal tabular-nums',
                remainingSeconds <= 60 && 'border-destructive/50 text-destructive',
                remainingSeconds <= 300 && remainingSeconds > 60 && 'border-warning/50 text-warning-foreground',
              )}
            >
              <Timer className="size-3.5" aria-hidden="true" />
              {formatDurationShort(remainingSeconds)}
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 font-normal">
              <Clock className="size-3.5" aria-hidden="true" />
              {t('trackedMinutes', { minutes: tracker.todayMinutes })}
            </Badge>
          )}
          {tracker.pauseReason ? (
            <Badge variant="outline" className="border-warning/50 font-normal text-warning-foreground">
              {t(`pause.${tracker.pauseReason}`)}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('progress', { answered: answeredCount, total: questions.length })}</span>
          <span>{t('flaggedCount', { count: flaggedCount })}</span>
        </div>
        <Progress value={progressValue} aria-label={t('progressAria', { answered: answeredCount, total: questions.length })} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{session.quizTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {current ? (
              <QuizQuestionPanel
                question={current}
                index={currentIndex}
                total={questions.length}
                answer={answers[current.id]}
                revealed={revealed}
                onAnswer={(patch) => setAnswer(current.id, patch)}
                onToggleFlag={() => setAnswer(current.id, { flagged: !answers[current.id]?.flagged })}
              />
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <Button
                variant="outline"
                className="gap-1.5"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((value) => Math.max(0, value - 1))}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                {t('previous')}
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                {revealed && current ? (
                  <span className="text-xs text-muted-foreground">
                    {isAnswerCorrect(current, answers[current.id]) ? t('correctNow') : t('incorrectNow')}
                  </span>
                ) : null}
                <Button variant="ghost" size="sm" onClick={() => void saveDraft()}>
                  {t('saveDraftNow')}
                </Button>
              </div>

              {currentIndex < questions.length - 1 ? (
                <Button className="gap-1.5" onClick={() => setCurrentIndex((value) => Math.min(questions.length - 1, value + 1))}>
                  {t('next')}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button className="gap-1.5" onClick={() => setConfirmOpen(true)}>
                  <Send className="size-4" aria-hidden="true" />
                  {t('submit')}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">{t('navigatorTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-6 gap-1.5" role="group" aria-label={t('navigatorAria')}>
              {questions.map((question, index) => {
                const answered = hasAnswer(answers[question.id]);
                const flagged = Boolean(answers[question.id]?.flagged);
                return (
                  <button
                    key={question.id}
                    type="button"
                    onClick={() => setCurrentIndex(index)}
                    aria-current={index === currentIndex ? 'true' : undefined}
                    aria-label={t('navigatorItem', {
                      index: index + 1,
                      state: flagged ? t('stateFlagged') : answered ? t('stateAnswered') : t('stateEmpty'),
                    })}
                    className={cn(
                      'flex h-9 items-center justify-center rounded-lg border text-xs font-medium tabular-nums transition-colors',
                      index === currentIndex && 'ring-2 ring-primary ring-offset-1',
                      answered ? 'border-primary/40 bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent',
                      flagged && 'border-warning/60',
                    )}
                  >
                    {flagged ? <Flag className="size-3 fill-current" aria-hidden="true" /> : index + 1}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 text-[11px] text-muted-foreground">
              <p className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-primary/60" aria-hidden="true" />
                {t('legendAnswered')}
              </p>
              <p className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full border border-warning/60" aria-hidden="true" />
                {t('legendFlagged')}
              </p>
            </div>

            <Button className="w-full gap-1.5" onClick={() => setConfirmOpen(true)}>
              <Send className="size-4" aria-hidden="true" />
              {t('submit')}
            </Button>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('confirmTitle')}
        description={
          answeredCount === questions.length
            ? t('confirmAllAnswered', { total: questions.length })
            : t('confirmMissing', { answered: answeredCount, total: questions.length })
        }
        confirmLabel={t('confirmSubmit')}
        cancelLabel={t('continueWorking')}
        loading={submitMutation.isPending}
        onConfirm={() => submit(false)}
      />

      {tracker.pauseReason ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          {t('pauseHint')}
        </p>
      ) : null}
    </div>
  );
}

function hasAnswer(answer?: QuizAnswer): boolean {
  if (!answer) return false;
  if (answer.answerText) return answer.answerText.trim().length > 0;
  return answer.selectedOptionIds.length > 0;
}
