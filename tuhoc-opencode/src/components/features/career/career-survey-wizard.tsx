'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, RefreshCw, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { careerService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import type { CareerSurvey, CareerSurveyAnswer, CareerSurveyQuestion } from '@/types';

const SCALE_VALUES = [1, 2, 3, 4, 5] as const;

/**
 * **Bài khảo sát ngắn về sở thích nghề nghiệp** (mốc 4, mục 6).
 *
 * Mỗi lần một câu, tự lưu nháp nên F5 không mất bài; làm lại được bất cứ lúc nào.
 * Kết quả chấm điểm hoàn toàn bằng luật ở `lib/career.ts` — **không tốn lượt AI**.
 */
export function CareerSurveyWizard({
  survey,
  questions,
  onSubmitted,
}: {
  survey: CareerSurvey | null;
  questions: CareerSurveyQuestion[];
  onSubmitted: () => void;
}) {
  const t = useTranslations('career.survey');
  const queryClient = useQueryClient();

  const list = survey?.questions?.length ? survey.questions : questions;
  const [index, setIndex] = useState(survey?.currentQuestionIndex ?? 0);
  const [answers, setAnswers] = useState<Record<string, CareerSurveyAnswer>>(() =>
    Object.fromEntries(
      (survey?.answers ?? []).map((raw: any) => {
        const questionId = raw?.questionId ?? raw?.question_id ?? '';
        let values: string[] = [];
        if (Array.isArray(raw?.values)) {
          values = raw.values.map(String);
        } else if (raw?.selectedOption !== undefined && raw?.selectedOption !== null) {
          values = [String(raw.selectedOption)];
        } else if (raw?.value !== undefined && raw?.value !== null) {
          values = [String(raw.value)];
        }
        const scale = typeof raw?.scale === 'number' ? raw.scale : undefined;
        return [
          questionId,
          {
            questionId,
            values,
            scale,
            selectedOption: raw?.selectedOption ?? values[0],
          } as CareerSurveyAnswer,
        ];
      }),
    ),
  );
  const [resetOpen, setResetOpen] = useState(false);

  const answersList = useMemo(() => Object.values(answers), [answers]);
  const answeredCount = answersList.filter((answer) => hasAnswerValue(answer)).length;
  const current = list[Math.min(index, Math.max(0, list.length - 1))];

  const saveMutation = useMutation({
    mutationFn: (payload: { complete?: boolean }) =>
      careerService.saveSurvey({
        surveyId: survey?.id ?? 'survey_current',
        answers: answersList.map((a: any) => ({
          ...a,
          selectedOption: a.selectedOption ?? (a.values?.[0] || ''),
        })),
        currentQuestionIndex: index,
        complete: payload.complete,
      }),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      careerService.submitSurvey({
        surveyId: survey?.id,
        answers: answersList.map((a: any) => ({
          ...a,
          selectedOption: a.selectedOption ?? (a.values?.[0] || ''),
        })),
      }),
    onSuccess: () => {
      toast.success(t('submitted'));
      void queryClient.invalidateQueries({ queryKey: ['career'] });
      onSubmitted();
    },
    onError: () => toast.error(t('submitFailed')),
  });

  const resetMutation = useMutation({
    mutationFn: () => careerService.resetSurvey(),
    onSuccess: () => {
      setAnswers({});
      setIndex(0);
      setResetOpen(false);
      toast.success(t('resetDone'));
      void queryClient.invalidateQueries({ queryKey: ['career'] });
    },
    onError: () => toast.error(t('resetFailed')),
  });

  // Tự lưu nháp mỗi khi đổi câu hoặc đổi câu trả lời (giữ qua F5)
  useEffect(() => {
    if (list.length === 0 || answersList.length === 0) return;
    const timer = window.setTimeout(() => {
      saveMutation.mutate({});
    }, 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, answersList.length]);

  const setAnswer = (question: CareerSurveyQuestion, next: Partial<CareerSurveyAnswer> & Record<string, any>) => {
    setAnswers((previous) => {
      const base: CareerSurveyAnswer = previous[question.id] ?? { questionId: question.id, values: [] };
      const updated = { ...base, ...next };
      if (Array.isArray(updated.values) && updated.values.length > 0) {
        (updated as any).selectedOption = updated.values[0];
      }
      return { ...previous, [question.id]: updated };
    });
  };

  if (list.length === 0) {
    return null;
  }

  const progressPercent = (answeredCount / list.length) * 100;
  const isLast = index >= list.length - 1;
  const currentAnswered = current ? hasAnswerValue(answers[current.id]) : false;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base">{t('title')}</CardTitle>
            <p className="text-xs text-muted-foreground">{t('description')}</p>
          </div>
          <Badge variant="outline" className="font-normal">
            {t('progress', { answered: answeredCount, total: list.length })}
          </Badge>
        </div>
        <Progress
          className="mt-2"
          value={progressPercent}
          aria-label={t('progressAria', { answered: answeredCount, total: list.length })}
        />
      </CardHeader>

      <CardContent className="space-y-5">
        {current ? (
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">
              {t('question', { index: index + 1, total: list.length })}
            </legend>
            <p className="text-base font-semibold">{current.question}</p>
            {current.helperText ? (
              <p className="text-xs text-muted-foreground">{current.helperText}</p>
            ) : null}

            {current.type === 'scale' ? (
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={current.question}>
                {SCALE_VALUES.map((value) => {
                  const selected =
                    answers[current.id]?.scale === value ||
                    (answers[current.id]?.values ?? []).includes(String(value));
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setAnswer(current, { scale: value, values: [String(value)], selectedOption: String(value) })}
                      className={cn(
                        'flex size-10 items-center justify-center rounded-xl border text-sm font-medium transition-colors',
                        selected ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent/40',
                      )}
                    >
                      {value}
                    </button>
                  );
                })}
                <span className="text-xs text-muted-foreground">{t('scaleHint')}</span>
              </div>
            ) : (
              <div className="space-y-2" role={current.type === 'single' ? 'radiogroup' : 'group'} aria-label={current.question}>
                {current.options.map((option) => {
                  const currentAns = answers[current.id] as (CareerSurveyAnswer & { selectedOption?: string }) | undefined;
                  const selected =
                    (currentAns?.values ?? []).includes(option.value) ||
                    currentAns?.selectedOption === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role={current.type === 'single' ? 'radio' : 'checkbox'}
                      aria-checked={selected}
                      onClick={() => {
                        if (current.type === 'single') {
                          setAnswer(current, { values: [option.value], selectedOption: option.value });
                          return;
                        }
                        const values = currentAns?.values ?? [];
                        const nextValues = selected ? values.filter((value) => value !== option.value) : [...values, option.value];
                        setAnswer(current, {
                          values: nextValues,
                          selectedOption: nextValues[0],
                        });
                      }}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors',
                        selected ? 'border-primary bg-primary/5' : 'hover:border-primary/40 hover:bg-accent/40',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center border',
                          current.type === 'single' ? 'rounded-full' : 'rounded',
                          selected && 'border-primary bg-primary text-primary-foreground',
                        )}
                        aria-hidden="true"
                      >
                        {selected ? <Check className="size-3.5" /> : null}
                      </span>
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="gap-1.5"
              disabled={index === 0}
              onClick={() => setIndex((value) => Math.max(0, value - 1))}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t('back')}
            </Button>
            {survey && survey.status !== 'not-started' ? (
              <Button variant="ghost" className="gap-1.5" onClick={() => setResetOpen(true)}>
                <RefreshCw className="size-4" aria-hidden="true" />
                {t('retake')}
              </Button>
            ) : null}
          </div>

          {isLast ? (
            <Button
              className="gap-1.5"
              disabled={submitMutation.isPending || answeredCount < list.length}
              onClick={() => submitMutation.mutate()}
            >
              <Send className="size-4" aria-hidden="true" />
              {submitMutation.isPending ? t('submitting') : t('submit')}
            </Button>
          ) : (
            <Button
              className="gap-1.5"
              disabled={!currentAnswered}
              onClick={() => setIndex((value) => Math.min(list.length - 1, value + 1))}
            >
              {t('next')}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        {answeredCount < list.length ? (
          <p className="text-[11px] text-muted-foreground">{t('remaining', { count: list.length - answeredCount })}</p>
        ) : null}
      </CardContent>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={t('resetTitle')}
        description={t('resetDescription')}
        confirmLabel={t('resetConfirm')}
        cancelLabel={t('cancel')}
        destructive
        loading={resetMutation.isPending}
        onConfirm={() => resetMutation.mutate()}
      />
    </Card>
  );
}

function hasAnswerValue(answer?: any): boolean {
  if (!answer) return false;
  if (typeof answer.scale === 'number') return true;
  if (Array.isArray(answer.values) && answer.values.length > 0) return true;
  if (typeof answer.selectedOption === 'string' && answer.selectedOption.length > 0) return true;
  if (typeof answer.value === 'string' && answer.value.length > 0) return true;
  return false;
}
