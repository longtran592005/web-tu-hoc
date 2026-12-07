'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import {
  Brain,
  CalendarClock,
  CircleHelp,
  ClipboardList,
  History,
  ListPlus,
  Play,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { coursesService, quizService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { MarkdownContent } from '@/components/common/markdown-content';
import type { DifficultyLevel, QuizQuestion } from '@/types';

const QUESTION_COUNTS = [5, 10, 15, 20] as const;
const DIFFICULTIES: Array<DifficultyLevel | 'mixed'> = ['mixed', 'easy', 'medium', 'hard'];

/**
 * Trang trung tâm **Luyện tập & thi thử** (mốc 4, mục 2).
 *
 * Bốn khu vực: luyện tập theo ngân hàng câu hỏi, đề thi thử theo môn, lịch sử làm
 * bài, và danh sách câu cần ôn lại. Mọi thao tác ở đây **miễn phí** — giải thích
 * đáp án lấy từ bể câu hỏi chứ không gọi AI.
 */
export function QuizView() {
  const t = useTranslations('quiz');
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();

  const [courseId, setCourseId] = useState<string>('all');
  const [bankId, setBankId] = useState<string>('');
  const [chapterId, setChapterId] = useState<string>('all');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<DifficultyLevel | 'mixed'>('mixed');

  const banksQuery = useQuery({
    queryKey: ['quiz', 'banks', courseId],
    queryFn: () => quizService.listBanks({ courseId: courseId === 'all' ? 'all' : courseId }),
    staleTime: QUERY_STALE_TIME.short,
  });
  const examsQuery = useQuery({
    queryKey: ['quiz', 'exams', courseId],
    queryFn: () => quizService.listExams({ courseId: courseId === 'all' ? 'all' : courseId }),
    staleTime: QUERY_STALE_TIME.short,
  });
  const historyQuery = useQuery({
    queryKey: ['quiz', 'history'],
    queryFn: () => quizService.listHistory(20),
    staleTime: QUERY_STALE_TIME.short,
  });
  const reviewListQuery = useQuery({
    queryKey: ['quiz', 'review-list'],
    queryFn: () => quizService.getReviewList(),
    staleTime: QUERY_STALE_TIME.short,
  });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });
  const chaptersQuery = useQuery({
    queryKey: ['courses', courseId, 'chapters'],
    queryFn: () => coursesService.getChapters(courseId),
    enabled: courseId !== 'all',
    staleTime: QUERY_STALE_TIME.long,
  });

  const banks = useMemo(() => banksQuery.data ?? [], [banksQuery.data]);

  // Chọn sẵn ngân hàng theo tham số `?bank=` hoặc `?concept=` (deep link từ sơ đồ kiến thức)
  useEffect(() => {
    if (bankId || banks.length === 0) return;
    const fromQuery = searchParams.get('bank');
    if (fromQuery && banks.some((bank) => bank.id === fromQuery)) {
      setBankId(fromQuery);
      return;
    }
    setBankId(banks[0].id);
  }, [bankId, banks, searchParams]);

  const practiceMutation = useMutation({
    mutationFn: () =>
      quizService.startPractice({
        bankId,
        chapterId: chapterId === 'all' ? 'all' : chapterId,
        conceptId: searchParams.get('concept') ?? undefined,
        questionCount,
        difficulty,
        showAnswerImmediately: true,
      }),
    onSuccess: (session) => router.push(`/quiz/session/${session.attemptId}`),
    onError: () => toast.error(t('startFailed')),
  });

  const examMutation = useMutation({
    mutationFn: (examId: string) =>
      quizService.startSession({
        quizId: examId,
        config: {
          mode: 'exam',
          courseId: 'all',
          questionCount,
          difficulty: 'mixed',
          durationMinutes: 15,
          shuffleQuestions: true,
          shuffleOptions: true,
          showAnswerImmediately: false,
          passPercent: 70,
          seed: 0,
        },
      }),
    onSuccess: (session) => router.push(`/quiz/session/${session.attemptId}`),
    onError: () => toast.error(t('startFailed')),
  });

  const removeFromReviewMutation = useMutation({
    mutationFn: (questionIds: string[]) => quizService.removeFromReviewList(questionIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['quiz', 'review-list'] });
      toast.success(t('reviewList.removed'));
    },
    onError: () => toast.error(t('reviewList.removeFailed')),
  });

  const courseOptions = useMemo(
    () => [{ id: 'all', name: t('filters.allCourses') }, ...(coursesQuery.data ?? []).map((course) => ({ id: course.id, name: course.name }))],
    [coursesQuery.data, t],
  );

  const reviewQuestions: QuizQuestion[] = reviewListQuery.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title={t('title')} description={t('subtitle')} />

      <Tabs defaultValue={searchParams.get('tab') === 'review' ? 'review' : 'practice'}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="practice">{t('tabs.practice')}</TabsTrigger>
          <TabsTrigger value="exams">{t('tabs.exams')}</TabsTrigger>
          <TabsTrigger value="history">{t('tabs.history')}</TabsTrigger>
          <TabsTrigger value="review">
            {t('tabs.review')}
            {reviewQuestions.length > 0 ? (
              <Badge variant="secondary" className="ml-1.5 font-normal">
                {reviewQuestions.length}
              </Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>

        {/* ------------------------------- LUYỆN TẬP ------------------------------- */}
        <TabsContent value="practice" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Brain className="size-4 text-primary" aria-hidden="true" />
                {t('practice.title')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">{t('practice.description')}</p>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="quiz-course">{t('filters.course')}</Label>
                  <Select
                    value={courseId}
                    onValueChange={(value) => {
                      setCourseId(value);
                      setBankId('');
                      setChapterId('all');
                    }}
                  >
                    <SelectTrigger id="quiz-course">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {courseOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quiz-bank">{t('filters.bank')}</Label>
                  <Select value={bankId} onValueChange={setBankId}>
                    <SelectTrigger id="quiz-bank">
                      <SelectValue placeholder={t('filters.bankPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {banks.map((bank) => (
                        <SelectItem key={bank.id} value={bank.id}>
                          {t('filters.bankOption', { name: bank.title, count: bank.questionCount })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quiz-chapter">{t('filters.chapter')}</Label>
                  <Select value={chapterId} onValueChange={setChapterId} disabled={courseId === 'all'}>
                    <SelectTrigger id="quiz-chapter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('filters.allChapters')}</SelectItem>
                      {(chaptersQuery.data ?? []).map((chapter) => (
                        <SelectItem key={chapter.id} value={chapter.id}>
                          {chapter.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quiz-count">{t('filters.count')}</Label>
                  <Select value={String(questionCount)} onValueChange={(value) => setQuestionCount(Number.parseInt(value, 10))}>
                    <SelectTrigger id="quiz-count">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {QUESTION_COUNTS.map((count) => (
                        <SelectItem key={count} value={String(count)}>
                          {t('filters.countOption', { count })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quiz-difficulty">{t('filters.difficulty')}</Label>
                  <Select value={difficulty} onValueChange={(value) => setDifficulty(value as DifficultyLevel | 'mixed')}>
                    <SelectTrigger id="quiz-difficulty">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DIFFICULTIES.map((level) => (
                        <SelectItem key={level} value={level}>
                          {t(`difficulty.${level}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {searchParams.get('concept') ? (
                <p className="flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 p-2 text-xs text-primary">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  {t('practice.conceptFilter')}
                </p>
              ) : null}

              <Button
                className="gap-1.5"
                disabled={!bankId || practiceMutation.isPending}
                onClick={() => practiceMutation.mutate()}
              >
                <Play className="size-4" aria-hidden="true" />
                {t('practice.start')}
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {banksQuery.isPending ? <ListSkeleton rows={2} /> : null}
            {banks.map((bank) => (
              <Card key={bank.id} className={cn('transition-shadow hover:shadow-soft', bank.id === bankId && 'ring-1 ring-primary/40')}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{bank.title}</p>
                      <p className="text-xs text-muted-foreground">{bank.courseName}</p>
                    </div>
                    <Badge variant="outline" className="shrink-0 font-normal">
                      {t('bankQuestions', { count: bank.questionCount })}
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{t('bankAccuracy')}</span>
                      <span className="tabular-nums">
                        {bank.attemptsByUser > 0 ? `${bank.accuracyPercent}%` : t('bankNoAttempt')}
                      </span>
                    </div>
                    <Progress value={bank.attemptsByUser > 0 ? bank.accuracyPercent : 0} aria-label={t('bankAccuracyAria', { name: bank.title })} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t('bankAttempts', { count: bank.attemptsByUser })}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full gap-1.5"
                    disabled={practiceMutation.isPending}
                    onClick={() => {
                      setBankId(bank.id);
                      practiceMutation.mutate();
                    }}
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    {t('practice.quickStart')}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* -------------------------------- THI THỬ -------------------------------- */}
        <TabsContent value="exams" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Trophy className="size-4 text-primary" aria-hidden="true" />
                {t('exams.title')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-xs text-muted-foreground">{t('exams.description')}</p>
            </CardContent>
          </Card>

          {examsQuery.isPending ? (
            <ListSkeleton rows={3} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {(examsQuery.data ?? []).map((exam) => (
                <Card key={exam.id} className="flex flex-col">
                  <CardContent className="flex flex-1 flex-col gap-3 p-4">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">{exam.title}</p>
                      <p className="text-xs text-muted-foreground">{exam.courseName}</p>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{exam.description}</p>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <Badge variant="outline" className="font-normal">
                        {t('exams.questionCount', { count: exam.questionCount })}
                      </Badge>
                      <Badge variant="outline" className="gap-1 font-normal">
                        <CalendarClock className="size-3" aria-hidden="true" />
                        {t('exams.duration', { minutes: exam.durationMinutes })}
                      </Badge>
                      {exam.lastAttemptScore !== undefined ? (
                        <Badge variant="secondary" className="font-normal">
                          {t('exams.lastScore', { score: exam.lastAttemptScore })}
                        </Badge>
                      ) : null}
                    </div>
                    <Button
                      className="mt-auto gap-1.5"
                      disabled={examMutation.isPending}
                      onClick={() => examMutation.mutate(exam.id)}
                    >
                      <Play className="size-3.5" aria-hidden="true" />
                      {t('exams.start')}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* -------------------------------- LỊCH SỬ -------------------------------- */}
        <TabsContent value="history" className="space-y-4">
          {historyQuery.isPending ? (
            <ListSkeleton rows={4} />
          ) : (historyQuery.data ?? []).length === 0 ? (
            <EmptyState icon={<History className="size-6" />} title={t('history.emptyTitle')} description={t('history.emptyDescription')} />
          ) : (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <caption className="sr-only">{t('history.tableCaption')}</caption>
                  <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th scope="col" className="p-3 text-left">{t('history.columns.title')}</th>
                      <th scope="col" className="p-3 text-left">{t('history.columns.mode')}</th>
                      <th scope="col" className="p-3 text-right">{t('history.columns.score')}</th>
                      <th scope="col" className="p-3 text-right">{t('history.columns.delta')}</th>
                      <th scope="col" className="p-3 text-left">{t('history.columns.date')}</th>
                      <th scope="col" className="p-3 text-right">{t('history.columns.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(historyQuery.data ?? []).map((item) => (
                      <tr key={item.id} className="border-b last:border-b-0">
                        <td className="p-3">
                          <span className="block font-medium">{item.quizTitle}</span>
                          <span className="text-xs text-muted-foreground">{item.courseName}</span>
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className="font-normal">
                            {item.mode === 'exam' ? t('mode.exam') : t('mode.practice')}
                          </Badge>
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          <span className={cn('font-medium', item.passed ? 'text-success' : 'text-destructive')}>
                            {Math.round(item.percentage)}%
                          </span>
                        </td>
                        <td className="p-3 text-right tabular-nums text-xs">
                          {item.deltaPercent === undefined ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <span className={item.deltaPercent >= 0 ? 'text-success' : 'text-destructive'}>
                              {item.deltaPercent >= 0 ? '+' : ''}
                              {Math.round(item.deltaPercent)}%
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">{formatDateTime(item.startedAt || item.submittedAt || (item as { completedAt?: string }).completedAt)}</td>
                        <td className="p-3 text-right">
                          <Button variant="outline" size="sm" onClick={() => router.push(`/quiz/result/${item.id || (item as { attemptId?: string }).attemptId}`)}>
                            {t('history.view')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ----------------------------- ÔN LẠI CÂU SAI ----------------------------- */}
        <TabsContent value="review" className="space-y-4">
          {reviewListQuery.isPending ? (
            <ListSkeleton rows={4} />
          ) : reviewQuestions.length === 0 ? (
            <EmptyState
              icon={<ListPlus className="size-6" />}
              title={t('reviewList.emptyTitle')}
              description={t('reviewList.emptyDescription')}
            />
          ) : (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardList className="size-4 text-primary" aria-hidden="true" />
                  {t('reviewList.title', { count: reviewQuestions.length })}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {reviewQuestions.map((question) => (
                  <div key={question.id} className="space-y-2 rounded-xl border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <MarkdownContent content={question.content} className="text-sm font-medium" />
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <Badge variant="outline" className="font-normal">{question.topic}</Badge>
                          <Badge variant="outline" className="font-normal">{t(`difficulty.${question.difficulty}`)}</Badge>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-destructive hover:text-destructive"
                        aria-label={t('reviewList.removeAria')}
                        onClick={() => removeFromReviewMutation.mutate([question.id])}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                    <div className="rounded-lg bg-muted/40 p-2 text-xs">
                      <p className="mb-1 flex items-center gap-1.5 font-medium">
                        <CircleHelp className="size-3.5" aria-hidden="true" />
                        {t('reviewList.explanation')}
                      </p>
                      <MarkdownContent content={question.explanation} className="text-xs" />
                    </div>
                    {question.conceptId ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => router.push(`/knowledge-graph?concept=${question.conceptId}`)}
                      >
                        <Brain className="size-3.5" aria-hidden="true" />
                        {t('reviewList.openConcept')}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
