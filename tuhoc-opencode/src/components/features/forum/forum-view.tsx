'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, ChevronLeft, ChevronRight, Eye, Flame, MessageSquare, PlusCircle, ShieldCheck, Sparkles, ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { coursesService, forumService } from '@/services';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import type { ForumFilters, ForumQuestion } from '@/types';

/**
 * **Sàn hỏi-đáp** (mốc 6, mục 3): danh sách câu hỏi lọc theo môn/khoá DH12–DH15,
 * bộ lọc trạng thái, đăng câu hỏi (kèm gợi ý câu hỏi tương tự) —(sign bài AI
 * vẫn miễn phí cho cả cộng đồng và tốn lượt AI của người gợi ý).
 */

const STATUS_FILTERS: Array<{ value: ForumFilters['status']; labelKey?: string }> = [
  { value: 'all' },
  { value: 'unanswered' },
  { value: 'solved' },
  { value: 'teacher-verified' },
  { value: 'mine' },
];

export function ForumView() {
  const t = useTranslations('forum');
  const queryClient = useQueryClient();
  const router = useRouter();

  const [courseId, setCourseId] = useState<ForumFilters['courseId']>('all');
  const [status, setStatus] = useState<ForumFilters['status']>('all');
  const [sortBy, setSortBy] = useState<ForumFilters['sortBy']>('recent');
  const [page, setPage] = useState(1);
  const { query: search, setQuery: setSearch, debouncedQuery: debouncedSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
    onDebouncedChange: () => setPage(1),
  });
  const [createOpen, setCreateOpen] = useState(false);
  /* Advisor (mục 6.3): mở dialog với câu hỏi điền sẵn từ `/forum?prefill=...`,
     hoặc lọc sẵn theo môn từ nhóm học `/forum?course=...` */
  const [prefillTitle, setPrefillTitle] = useState('');
  const [prefillCourseId, setPrefillCourseId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get('prefill') ?? '';
    const course = params.get('course');
    if (!prefill && !course) return;
    if (prefill) setPrefillTitle(prefill);
    if (course) setPrefillCourseId(course);
    setCreateOpen(Boolean(prefill));
    /* Xoá query để refresh không lặp lại dialog */
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const courses = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const filters: ForumFilters = {
    courseId,
    status,
    sortBy,
    search: debouncedSearch || undefined,
    page,
    pageSize: 12,
  };

  const list = useQuery({
    queryKey: ['forum', 'questions', courseId, status, sortBy, debouncedSearch, page],
    queryFn: () => forumService.listQuestions(filters),
    staleTime: QUERY_STALE_TIME.short,
  });

  const questions = list.data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button onClick={() => setCreateOpen(true)} className="gap-2">
            <PlusCircle className="size-4" aria-hidden="true" />
            {t('askQuestion')}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={status ?? 'all'} onValueChange={(value) => { setStatus(value as ForumFilters['status']); setPage(1); }}>
          <TabsList>
            {STATUS_FILTERS.map((item) => (
              <TabsTrigger key={item.value} value={item.value ?? 'all'}>
                {t(`status.${item.value === 'all' ? 'all' : item.value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Select value={courseId ?? 'all'} onValueChange={(value) => { setCourseId(value); setPage(1); }}>
          <SelectTrigger className="w-52" aria-label={t('course')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allCourses')}</SelectItem>
            {(courses.data ?? []).map((course) => (
              <SelectItem key={course.id} value={course.id}>{course.shortName}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sortBy} onValueChange={(value) => { setSortBy(value as ForumFilters['sortBy']); setPage(1); }}>
          <SelectTrigger className="w-40" aria-label={t('sortBy')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="recent">{t('sortByOptions.recent')}</SelectItem>
            <SelectItem value="votes">{t('sortByOptions.votes')}</SelectItem>
            <SelectItem value="answers">{t('sortByOptions.answers')}</SelectItem>
            <SelectItem value="views">{t('sortByOptions.views')}</SelectItem>
          </SelectContent>
        </Select>

        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-56"
          aria-label={t('searchPlaceholder')}
        />
      </div>

      {list.isLoading ? (
        <ListSkeleton rows={5} />
      ) : questions.length === 0 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('empty.title')} description={t('empty.description')} icon={<MessageSquare className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-2.5">
          {questions.map((question) => (
            <li key={question.id}>
              <Link href={`/forum/${question.id}`} className="block outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
                <Card className="transition-colors hover:border-primary/40 hover:bg-accent/40">
                  <CardContent className="flex items-start gap-4 py-4">
                    <VoteColumn question={question} />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {question.pinned ? <Badge variant="outline" className="gap-1 border-warning/40 text-warning-foreground"> <Flame className="size-3" aria-hidden="true" />{t('pinned')}</Badge> : null}
                        {question.solved ? (
                          <Badge variant="outline" className="gap-1 border-success/40 text-success-foreground">
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            {t('solved')}
                          </Badge>
                        ) : null}
                        {question.teacherVerified ? (
                          <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
                            <ShieldCheck className="size-3" aria-hidden="true" />
                            {t('verified')}
                          </Badge>
                        ) : null}
                        <Badge variant="secondary" className="font-normal">{question.courseShortName}</Badge>
                        {question.tags.map((tag) => (
                          <span key={tag} className="text-[11px] text-muted-foreground">#{tag}</span>
                        ))}
                      </div>
                      <h3 className="line-clamp-2 font-medium leading-snug">{question.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {question.author.fullName}
                        {question.author.className ? ` · ${question.author.className}` : ''} · {formatRelative(question.createdAt)}
                      </p>
                    </div>
                    <QuestionStats question={question} />
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {list.data && list.data.totalPages > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" size="icon" disabled={page <= 1} aria-label={t('prevPage')} onClick={() => setPage((current) => current - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <span className="text-sm tabular-nums text-muted-foreground">
            {list.data.page} / {list.data.totalPages}
          </span>
          <Button variant="outline" size="icon" disabled={page >= list.data.totalPages} aria-label={t('nextPage')} onClick={() => setPage((current) => current + 1)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <CreateQuestionDialog
        key={`${prefillCourseId ?? 'none'}:${prefillTitle}`}
        open={createOpen}
        onOpenChange={setCreateOpen}
        courses={(courses.data ?? []).map((course) => ({ id: course.id, name: course.name, shortName: course.shortName }))}
        defaultCourseId={prefillCourseId}
        defaultTitle={prefillTitle}
        onCreated={(question) => {
          setCreateOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['forum'] });
          toast.success(t('create.success'));
          router.push(`/forum/${question.id}`); /* sang trang chi tiết ngay sau khi đăng */
        }}
      />
    </div>
  );
}

function VoteColumn({ question }: { question: ForumQuestion }) {
  const t = useTranslations('forum');
  return (
    <div className="flex w-12 shrink-0 flex-col items-center gap-1 text-muted-foreground">
      <span className={cn('flex items-center gap-0.5 text-xs font-medium', question.voteCount > 0 && 'text-primary')} title={t('votes')}>
        <ThumbsUp className="size-3.5" aria-hidden="true" />
        {question.voteCount}
      </span>
      <span className={cn('flex items-center gap-0.5 text-xs', question.answerCount === 0 ? 'text-muted-foreground' : 'text-success-foreground')}>
        <MessageSquare className="size-3.5" aria-hidden="true" />
        {question.answerCount}
      </span>
      <span className="flex items-center gap-0.5 text-[10px]">
        <Eye className="size-3" aria-hidden="true" />
        {question.viewCount}
      </span>
    </div>
  );
}

function QuestionStats({ question }: { question: ForumQuestion }) {
  const t = useTranslations('forum');
  return (
    <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
      {question.hasAcceptedAnswer ? (
        <Badge variant="outline" className="gap-1 border-success/40 text-success-foreground">
          <Award className="size-3" aria-hidden="true" />
          {t('acceptedBadge')}
        </Badge>
      ) : question.hasAiSuggestedAnswer ? (
        <Badge variant="outline" className="gap-1 border-violet/40 text-violet">
          <Sparkles className="size-3" aria-hidden="true" />
          {t('aiSuggestedBadge')}
        </Badge>
      ) : null}
    </div>
  );
}

interface CourseOption { id: string; name: string; shortName: string }

export function CreateQuestionDialog({
  open,
  onOpenChange,
  courses,
  defaultCourseId,
  defaultTitle,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: CourseOption[];
  defaultCourseId?: string;
  defaultTitle?: string;
  onCreated: (question: ForumQuestion) => void;
}) {
  const t = useTranslations('forum.create');
  const [title, setTitle] = useState(defaultTitle ?? '');
  const [content, setContent] = useState('');
  const [courseId, setCourseId] = useState(defaultCourseId ?? courses[0]?.id ?? '');
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (!courseId && courses.length > 0) {
      setCourseId(defaultCourseId ?? courses[0].id);
    }
  }, [courseId, courses, defaultCourseId]);

  /* Gợi ý câu hỏi tương tự khi tựa đề đủ dài — demo trước khi đăng */
  const similar = useQuery({
    queryKey: ['forum', 'similar-demo', title],
    queryFn: () => forumService.similarQuestions(title),
    enabled: open && title.trim().length >= 8,
    staleTime: QUERY_STALE_TIME.medium,
  });

  const create = useMutation({
    mutationFn: () =>
      forumService.createQuestion({
        title: title.trim(),
        content: content.trim(),
        courseId: courseId || courses[0]?.id || 'crs_py',
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 5),
      }),
    onSuccess: (question) => {
      onOpenChange(false);
      onCreated(question);
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('failed');
      toast.error(message);
    },
  });

  const canSubmit = title.trim().length >= 10 && content.trim().length >= 10 && courseId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="forum-title" className="text-sm font-medium">{t('titleLabel')}</label>
            <Input
              id="forum-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t('titlePlaceholder')}
              maxLength={120}
            />
          </div>

          {title.trim().length >= 8 && (similar.data?.length ?? 0) > 0 ? (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <p className="mb-1 flex items-center gap-1.5 font-medium text-primary">
                <Sparkles className="size-3.5" aria-hidden="true" />
                {t('similarSuggestion')}
              </p>
              <ul className="space-y-1">
                {(similar.data ?? []).slice(0, 3).map((item) => (
                  <li key={item.id} className="text-xs text-muted-foreground">
                    <Link href={`/forum/${item.id}`} className="underline-offset-2 hover:underline">
                      {item.title}
                    </Link>
                    <span className="ml-1 tabular-nums opacity-70">· {Math.round(item.score * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor="forum-content" className="text-sm font-medium">{t('contentLabel')}</label>
            <Textarea
              id="forum-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={t('contentPlaceholder')}
              rows={5}
              maxLength={4000}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="forum-course" className="text-sm font-medium">{t('courseLabel')}</label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger id="forum-course"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label htmlFor="forum-tags" className="text-sm font-medium">{t('tagsLabel')}</label>
              <Input
                id="forum-tags"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder={t('tagsPlaceholder')}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button disabled={!canSubmit || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? t('submitting') : t('submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
