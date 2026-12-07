'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { CheckCircle2, HelpCircle, Loader2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { SusSurveyResponse } from '@/types/admin';

export function SusSurveyView() {
  const t = useTranslations('admin.sus');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submittedResult, setSubmittedResult] = useState<SusSurveyResponse | null>(null);

  const submitMutation = useMutation({
    mutationFn: (responses: number[]) => adminService.submitSusSurvey(responses),
    onSuccess: (data) => {
      setSubmittedResult(data);
      toast.success(t('successTitle'));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Có lỗi xảy ra');
    },
  });

  const questionKeys = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10'] as const;

  const answeredCount = Object.keys(answers).length;
  const isComplete = answeredCount === 10;

  const handleSelect = (qIndex: number, score: number) => {
    setAnswers((prev) => ({ ...prev, [qIndex]: score }));
  };

  const handleSubmit = () => {
    if (!isComplete) {
      toast.warning('Vui lòng trả lời đủ 10 câu hỏi trước khi gửi.');
      return;
    }
    const responseArray: number[] = [];
    for (let i = 0; i < 10; i++) {
      responseArray.push(answers[i] ?? 3);
    }
    submitMutation.mutate(responseArray);
  };

  if (submittedResult) {
    const grade =
      submittedResult.score >= 80.3
        ? 'A+'
        : submittedResult.score >= 68
          ? 'A'
          : submittedResult.score >= 51
            ? 'B'
            : submittedResult.score >= 38
              ? 'C'
              : 'D';

    return (
      <div className="mx-auto max-w-2xl space-y-6 py-6">
        <PageHeader title={t('title')} description={t('subtitle')} />

        <Card className="border-primary/30 shadow-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <CheckCircle2 className="size-8" />
            </div>
            <CardTitle className="text-xl">{t('successTitle')}</CardTitle>
            <CardDescription>{t('alreadySubmitted')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 text-center">
            <div className="rounded-xl bg-muted/40 p-6">
              <p className="text-sm font-medium text-muted-foreground">{t('scoreResult', { score: submittedResult.score, grade })}</p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <span className="text-4xl font-extrabold text-primary">{submittedResult.score}</span>
                <span className="text-lg text-muted-foreground">/ 100</span>
                <Badge variant="outline" className="text-base font-semibold uppercase">
                  Xếp loại {grade}
                </Badge>
              </div>
              <Progress value={submittedResult.score} className="mt-4 h-3" />
            </div>

            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 text-emerald-600" />
              <span>{t('anonymousNote')}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Badge variant="secondary" className="flex items-center gap-1.5 py-1 px-3">
            <ShieldCheck className="size-4 text-emerald-600" />
            <span>Ẩn danh 100%</span>
          </Badge>
        }
      />

      <Card className="border-border/60 bg-muted/20">
        <CardContent className="pt-5">
          <div className="flex items-start gap-3">
            <HelpCircle className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-foreground">{t('desc')}</p>
              <p className="text-xs text-muted-foreground">
                Thang điểm 1 - 5 ({t('scaleLow')} đến {t('scaleHigh')}).
              </p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>Tiến độ: {answeredCount}/10 câu</span>
            <span>{Math.round((answeredCount / 10) * 100)}%</span>
          </div>
          <Progress value={(answeredCount / 10) * 100} className="mt-1 h-2" />
        </CardContent>
      </Card>

      <div className="space-y-4">
        {questionKeys.map((qKey, index) => {
          const selected = answers[index];
          return (
            <Card key={qKey} className={selected ? 'border-primary/40 transition-colors' : 'border-border/70'}>
              <CardContent className="p-4 sm:p-5">
                <p className="text-sm font-semibold text-foreground sm:text-base">
                  {t(qKey)}
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-muted-foreground">{t('scaleLow')}</span>
                  <div className="grid grid-cols-5 gap-2 sm:flex sm:gap-3">
                    {[1, 2, 3, 4, 5].map((val) => {
                      const isValSelected = selected === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleSelect(index, val)}
                          className={`flex h-10 w-full sm:w-12 items-center justify-center rounded-lg border text-sm font-semibold transition-all ${
                            isValSelected
                              ? 'border-primary bg-primary text-primary-foreground shadow-sm scale-105'
                              : 'border-input bg-background hover:bg-muted text-foreground'
                          }`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs text-muted-foreground text-right">{t('scaleHigh')}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 pb-8">
        <p className="text-xs text-muted-foreground">{t('anonymousNote')}</p>
        <Button
          size="lg"
          className="w-full sm:w-auto"
          disabled={!isComplete || submitMutation.isPending}
          onClick={handleSubmit}
        >
          {submitMutation.isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <Send className="mr-2 size-4" />
          )}
          {t('submit')} ({answeredCount}/10)
        </Button>
      </div>
    </div>
  );
}
