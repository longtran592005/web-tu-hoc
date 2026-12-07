'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useSearchParams } from 'next/navigation';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Bookmark, FilterX, Search, Star, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { CODE_JUDGE, QUERY_STALE_TIME, STORAGE_KEYS } from '@/lib/constants';
import { createId } from '@/lib/id';
import { storage } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { codeService, coursesService, knowledgeService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { ListSkeleton } from '@/components/common/skeletons';
import { CodeProblemItem } from './code-problem-item';
import type { CodeLanguage, CodeProblem, CodeProblemFilters, DifficultyLevel } from '@/types';

const DIFFICULTIES: Array<DifficultyLevel | 'all'> = ['all', 'easy', 'medium', 'hard'];
const LANGUAGES: Array<CodeLanguage | 'all'> = ['all', 'c', 'cpp', 'java', 'python', 'javascript', 'sql'];
const STATUSES: Array<CodeProblem['userStatus'] | 'all'> = ['all', 'not-started', 'attempted', 'solved'];
const SORTS: Array<NonNullable<CodeProblemFilters['sortBy']>> = ['recent', 'difficulty', 'acceptance', 'popular'];
const MAX_SAVED_FILTERS = 6;

const KID_TOPICS = [
  { id: 'all', label: 'Tất cả chủ đề', prefix: '' },
  { id: 'io', label: '🔢 Nhập xuất & Số học', prefix: 'kid-io-' },
  { id: 'branch', label: '🔀 Rẽ nhánh (if/else)', prefix: 'kid-branch-' },
  { id: 'loop', label: '🔁 Vòng lặp', prefix: 'kid-loop-' },
  { id: 'str', label: '🔤 Chuỗi ký tự', prefix: 'kid-str-' },
  { id: 'arr', label: '📦 Mảng & Danh sách', prefix: 'kid-arr-' },
] as const;

interface SavedFilter {
  id: string;
  name: string;
  filters: CodeProblemFilters;
}

function readSavedFilters(): SavedFilter[] {
  const stored = storage.get<SavedFilter[] | null>(STORAGE_KEYS.codeFilters, null);
  return Array.isArray(stored) ? stored : [];
}

/**
 * **Danh sách bài luyện code** (mốc 5, mục 2).
 *
 * Bộ lọc theo môn/chương/khái niệm/độ khó/ngôn ngữ/trạng thái, tìm kiếm, sắp xếp,
 * danh sách ảo hoá và **bộ lọc đã lưu** (giữ trong localStorage). Gợi ý "bài nên
 * làm tiếp" lấy từ mức thành thạo mốc 4 nên **không tốn lượt AI**.
 */
export function CodeView() {
  const t = useTranslations('code');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { query: search, setQuery: setSearch, debouncedQuery, clear: clearSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });

  const [filters, setFilters] = useState<CodeProblemFilters>(() => ({
    sortBy: (searchParams.get('sortBy') as CodeProblemFilters['sortBy']) ?? 'recent',
    difficulty: (searchParams.get('difficulty') as DifficultyLevel | 'all') ?? undefined,
    language: (searchParams.get('language') as CodeLanguage | 'all') ?? undefined,
    status: (searchParams.get('status') as CodeProblem['userStatus'] | 'all') ?? undefined,
    courseId: searchParams.get('courseId') ?? undefined,
  }));
  const [saved, setSaved] = useState<SavedFilter[]>(() => readSavedFilters());
  const [selectedTopic, setSelectedTopic] = useState<string>(() => searchParams.get('topic') ?? 'all');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const patchFilters = useCallback((patch: Partial<CodeProblemFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
  }, []);

  // Keep filter/topic state in URL query so back/refresh preserves filters
  useEffect(() => {
    const next = new URLSearchParams(searchParams.toString());
    const pairs: Array<[string, string | undefined]> = [
      ['topic', selectedTopic !== 'all' ? selectedTopic : undefined],
      ['difficulty', filters.difficulty && filters.difficulty !== 'all' ? filters.difficulty : undefined],
      ['language', filters.language && filters.language !== 'all' ? filters.language : undefined],
      ['status', filters.status && filters.status !== 'all' ? filters.status : undefined],
      ['courseId', filters.courseId && filters.courseId !== 'all' ? filters.courseId : undefined],
      ['sortBy', filters.sortBy && filters.sortBy !== 'recent' ? filters.sortBy : undefined],
    ];
    let changed = false;
    for (const [k, v] of pairs) {
      const cur = next.get(k) ?? undefined;
      if (cur !== v) {
        changed = true;
        if (v) next.set(k, v);
        else next.delete(k);
      }
    }
    if (changed) {
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [filters, selectedTopic, pathname, router, searchParams]);

  const effectiveFilters = useMemo<CodeProblemFilters>(
    () => ({
      ...filters,
      search: debouncedQuery.trim() || undefined,
    }),
    [filters, debouncedQuery],
  );

  const problemsQuery = useQuery({
    queryKey: ['code', 'problems', effectiveFilters],
    queryFn: () => codeService.listProblems(effectiveFilters),
    staleTime: QUERY_STALE_TIME.short,
  });
  const summaryQuery = useQuery({
    queryKey: ['code', 'summary'],
    queryFn: () => codeService.summary(),
    staleTime: QUERY_STALE_TIME.short,
  });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });
  const chaptersQuery = useQuery({
    queryKey: ['courses', filters.courseId, 'chapters'],
    queryFn: () => coursesService.getChapters(filters.courseId as string),
    enabled: Boolean(filters.courseId) && filters.courseId !== 'all',
    staleTime: QUERY_STALE_TIME.long,
  });
  const conceptsQuery = useQuery({
    queryKey: ['knowledge', 'concepts', filters.courseId],
    queryFn: () => knowledgeService.listConcepts(filters.courseId && filters.courseId !== 'all' ? filters.courseId : undefined),
    staleTime: QUERY_STALE_TIME.long,
  });

  const problems = useMemo(() => {
    const list = problemsQuery.data ?? [];
    if (selectedTopic === 'all') return list;
    const target = KID_TOPICS.find((t) => t.id === selectedTopic);
    if (!target || !target.prefix) return list;
    return list.filter((p) => p.slug?.startsWith(target.prefix));
  }, [problemsQuery.data, selectedTopic]);
  const recommended = summaryQuery.data?.recommended;

  const virtualizer = useVirtualizer({
    count: problems.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 172,
    overscan: 6,
  });

  const saveCurrentFilters = useCallback(() => {
    if (saved.length >= MAX_SAVED_FILTERS) {
      toast.error(t('filters.saveLimit', { count: MAX_SAVED_FILTERS }));
      return;
    }
    const name = window.prompt(t('filters.savePrompt'))?.trim();
    if (!name) return;
    const next: SavedFilter[] = [...saved, { id: createId('cf'), name, filters }];
    setSaved(next);
    storage.set(STORAGE_KEYS.codeFilters, next);
    toast.success(t('filters.saved'));
  }, [filters, saved, t]);

  const openProblem = useCallback(
    (problem: CodeProblem) => router.push(`/code/${problem.id}`),
    [router],
  );

  const clearFilters = useCallback(() => {
    setFilters({ sortBy: 'recent' });
    clearSearch();
    setSelectedTopic('all');
  }, [clearSearch]);

  const activeFilterCount = useMemo(
    () =>
      Object.entries(filters).filter(
        ([key, value]) => key !== 'sortBy' && value !== undefined && value !== 'all' && value !== '',
      ).length,
    [filters],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        eyebrow={t('eyebrow')}
        actions={
          <>
            <Button variant="outline" onClick={() => router.push('/code/playground')}>
              {t('actions.playground')}
            </Button>
            <Badge variant="outline" className="hidden gap-1 font-normal sm:inline-flex">
              {t('summary.total', { value: summaryQuery.data?.totalProblems ?? 0 })}
            </Badge>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('summary.solved')} value={summaryQuery.data?.solved ?? 0} accent="success" />
        <StatCard label={t('summary.attempted')} value={summaryQuery.data?.attempted ?? 0} accent="warning" />
        <StatCard label={t('summary.solvedToday')} value={summaryQuery.data?.solvedToday ?? 0} accent="info" />
        <StatCard label={t('summary.submissions')} value={summaryQuery.data?.submissionCount ?? 0} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Chủ đề thiếu nhi:</span>
        {KID_TOPICS.map((topic) => (
          <Button
            key={topic.id}
            variant={selectedTopic === topic.id ? 'default' : 'outline'}
            size="sm"
            className="h-8 text-xs font-normal"
            onClick={() => setSelectedTopic(topic.id)}
          >
            {topic.label}
          </Button>
        ))}
      </div>

      {recommended ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('recommended.title')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-semibold">{recommended.title}</p>
              <p className="text-xs text-muted-foreground">
                {t('recommended.reason', { course: recommended.courseName })}
              </p>
            </div>
            <Button size="sm" onClick={() => openProblem(recommended)}>
              {t('recommended.cta')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="gap-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">{t('filters.title')}</CardTitle>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={saveCurrentFilters}>
                <Bookmark className="size-4" aria-hidden="true" />
                {t('filters.save')}
              </Button>
              <Button variant="ghost" size="sm" onClick={clearFilters} disabled={activeFilterCount === 0 && !search}>
                <FilterX className="size-4" aria-hidden="true" />
                {t('filters.reset')}
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 items-end">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="code-search">{t('filters.search')}</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="code-search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                  }}
                  placeholder={t('filters.searchPlaceholder')}
                  aria-label={t('filters.search')}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code-course">{t('filters.course')}</Label>
              <Select
                value={filters.courseId ?? 'all'}
                onValueChange={(value) => {
                  patchFilters({ courseId: value as CodeProblemFilters['courseId'], chapterId: 'all', conceptId: undefined });
                }}
              >
                <SelectTrigger id="code-course">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filters.allCourses')}</SelectItem>
                  {(coursesQuery.data ?? []).map((course) => (
                    <SelectItem key={course.id} value={course.id}>
                      {course.shortName ?? course.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code-chapter">{t('filters.chapter')}</Label>
              <Select
                value={filters.chapterId ?? 'all'}
                onValueChange={(value) => patchFilters({ chapterId: value as CodeProblemFilters['chapterId'] })}
                disabled={!filters.courseId || filters.courseId === 'all'}
              >
                <SelectTrigger id="code-chapter">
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

            <div className="space-y-1">
              <Label htmlFor="code-concept">{t('filters.concept')}</Label>
              <Select
                value={filters.conceptId ?? 'all'}
                onValueChange={(value) => patchFilters({ conceptId: value === 'all' ? undefined : value })}
              >
                <SelectTrigger id="code-concept">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filters.allConcepts')}</SelectItem>
                  {(conceptsQuery.data ?? []).map((concept) => (
                    <SelectItem key={concept.id} value={concept.id}>
                      {concept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code-difficulty">{t('filters.difficulty')}</Label>
              <Select
                value={filters.difficulty ?? 'all'}
                onValueChange={(value) => patchFilters({ difficulty: value as DifficultyLevel | 'all' })}
              >
                <SelectTrigger id="code-difficulty">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIFFICULTIES.map((difficulty) => (
                    <SelectItem key={difficulty} value={difficulty}>
                      {difficulty === 'all' ? t('filters.allDifficulties') : t(`difficulty.${difficulty}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code-language">{t('filters.language')}</Label>
              <Select
                value={filters.language ?? 'all'}
                onValueChange={(value) => patchFilters({ language: value as CodeLanguage | 'all' })}
              >
                <SelectTrigger id="code-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((language) => (
                    <SelectItem key={language} value={language}>
                      {language === 'all' ? t('filters.allLanguages') : t(`language.${language}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code-status">{t('filters.status')}</Label>
              <Select
                value={filters.status ?? 'all'}
                onValueChange={(value) => patchFilters({ status: value as CodeProblem['userStatus'] | 'all' })}
              >
                <SelectTrigger id="code-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status === 'all' ? t('filters.allStatuses') : t(`status.${status}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code-sort">{t('filters.sort')}</Label>
              <Select
                value={filters.sortBy ?? 'recent'}
                onValueChange={(value) => patchFilters({ sortBy: value as CodeProblemFilters['sortBy'] })}
              >
                <SelectTrigger id="code-sort">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORTS.map((sort) => (
                    <SelectItem key={sort} value={sort}>
                      {t(`sort.${sort}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {saved.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">{t('filters.savedTitle')}</span>
              {saved.map((item) => (
                <span key={item.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 ps-2.5 pe-1 text-xs">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 py-1 text-foreground hover:text-primary"
                    onClick={() => {
                      setFilters({ ...item.filters });
                      setSearch(item.filters.search ?? '');
                      toast.success(t('filters.savedApplied', { name: item.name }));
                    }}
                  >
                    <Star className="size-3" aria-hidden="true" />
                    {item.name}
                  </button>
                  <button
                    type="button"
                    className="grid size-5 place-items-center rounded-full text-muted-foreground hover:text-destructive"
                    aria-label={t('filters.savedDelete', { name: item.name })}
                    onClick={() => {
                      const next = saved.filter((candidate) => candidate.id !== item.id);
                      setSaved(next);
                      storage.set(STORAGE_KEYS.codeFilters, next);
                    }}
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </CardHeader>

        <CardContent>
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Trạng thái ngôn ngữ:</span>
            <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-normal">
              Python: Chạy thật (dạng hàm)
            </Badge>
            <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-normal">
              C: Chạy thật (stdin)
            </Badge>
            <Badge variant="outline" className="border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-normal">
              SQL: Chạy thật (SQLite)
            </Badge>
            <Badge variant="outline" className="border-border bg-background text-muted-foreground font-normal">
              JS / C++ / Java: Đang khóa
            </Badge>
          </div>
          {problemsQuery.isPending ? (
            <ListSkeleton rows={6} />
          ) : problemsQuery.isError ? (
            <ErrorState error={problemsQuery.error} onRetry={() => void problemsQuery.refetch()} />
          ) : problems.length === 0 ? (
            <EmptyState
              title={activeFilterCount === 0 && !search ? t('list.empty.title') : t('list.emptyFiltered.title')}
              description={activeFilterCount === 0 && !search ? t('list.empty.description') : t('list.emptyFiltered.description')}
              action={
                activeFilterCount === 0 && !search ? undefined : (
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    <FilterX className="size-4" aria-hidden="true" />
                    {t('filters.reset')}
                  </Button>
                )
              }
            />
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground" aria-live="polite">
                {t('list.count', { count: problems.length })}
              </p>
              <div ref={scrollRef} className="max-h-[calc(100vh-420px)] min-h-[320px] overflow-y-auto rounded-xl p-1">
                <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
                  {virtualizer.getVirtualItems().map((row) => {
                    const problem = problems[row.index];
                    if (!problem) return null;
                    return (
                      <div
                        key={row.key}
                        className="absolute left-0 top-0 w-full pb-3"
                        style={{ height: row.size, transform: `translateY(${row.start}px)` }}
                      >
                        <CodeProblemItem
                          problem={problem}
                          onOpen={openProblem}
                          style={{ height: row.size - 12 }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{t('list.sizeLimit', { chars: CODE_JUDGE.maxCodeChars })}</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
