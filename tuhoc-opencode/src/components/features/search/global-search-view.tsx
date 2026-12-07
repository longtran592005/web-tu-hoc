'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, History, Search, SearchX, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { searchService } from '@/services';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Icon } from '@/components/common/icon';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import type { GlobalSearchResult } from '@/types';

/**
 * **Trang tìm kiếm toàn cục** (mốc 6, mục 5.4): dùng cùng `searchService` với
 * Ctrl+K nhưng trình bày đầy đủ — chọn chế độ từ khoá/ngữ nghĩa, tổng hợp kết
 * quả theo nguồn (PDF/video/diễn đàn/nhóm/note/code/flashcard), lịch sử tìm
 * kiếm có thể xoá.
 */

const ENTITY_LABEL_KEYS: Record<GlobalSearchResult['entityType'], string> = {
  document: 'entities.document',
  video: 'entities.video',
  flashcard: 'entities.flashcard',
  'code-problem': 'entities.codeProblem',
  forum: 'entities.forum',
  note: 'entities.note',
  course: 'entities.course',
  quiz: 'entities.quiz',
  group: 'entities.group',
};

const MATCH_BADGE_CLASS: Record<GlobalSearchResult['matchType'], string> = {
  keyword: 'border-border text-muted-foreground',
  semantic: 'border-violet/40 text-violet',
  title: 'border-success/40 text-success-foreground',
  recent: 'border-info/40 text-info',
};

export function GlobalSearchView() {
  const t = useTranslations('searchPage');
  const queryClient = useQueryClient();

  const { query: term, setQuery: setTerm, debouncedQuery: submitted } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });
  const [mode, setMode] = useState<'keyword' | 'semantic'>('keyword');
  const [entityFilter, setEntityFilter] = useState<'all' | GlobalSearchResult['entityType']>('all');

  const results = useQuery({
    queryKey: ['search', 'page', mode, submitted],
    queryFn: () => searchService.query(submitted.trim(), mode),
    staleTime: QUERY_STALE_TIME.short,
    enabled: submitted.trim().length >= 2,
  });

  /* Mỗi truy vấn mới làm mới lại lịch sử (mock ghi lịch sử trong chính query) */
  useEffect(() => {
    if (results.data) void queryClient.invalidateQueries({ queryKey: ['search', 'history'] });
  }, [results.data, queryClient]);

  const history = useQuery({
    queryKey: ['search', 'history'],
    queryFn: () => searchService.history(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const clearHistory = useMutation({
    mutationFn: () => searchService.clearHistory(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['search', 'history'] });
      toast.success(t('historyCleared'));
    },
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : t('actionFailed')),
  });

  const nonHistory = results.isLoading
    ? null
    : results.data?.results.filter((item) => (entityFilter === 'all' ? true : item.entityType === entityFilter)) ?? [];

  const suggestion = results.data?.suggestions ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(term.trim());
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t('inputPlaceholder')}
            className="pl-10"
            aria-label={t('inputPlaceholder')}
            autoFocus
            maxLength={120}
          />
        </div>
        <Select value={mode} onValueChange={(value) => setMode(value as typeof mode)}>
          <SelectTrigger className="w-48" aria-label={t('mode')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="keyword">{t('modes.keyword')}</SelectItem>
            <SelectItem value="semantic">{t('modes.semantic')}</SelectItem>
          </SelectContent>
        </Select>
        {results.data ? (
          <Select value={entityFilter} onValueChange={(value) => setEntityFilter(value as typeof entityFilter)}>
            <SelectTrigger className="w-48" aria-label={t('entityFilter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('entities.all')}</SelectItem>
              {results.data.results
                .filter((item, index, arr) => arr.findIndex((other) => other.entityType === item.entityType) === index)
                .map((item) => (
                  <SelectItem key={item.entityType} value={item.entityType}>{t(ENTITY_LABEL_KEYS[item.entityType])}</SelectItem>
                ))}
            </SelectContent>
          </Select>
        ) : null}
      </form>

      {suggestion.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{t('suggestionPrefix')}</span>
          {suggestion.slice(0, 4).map((item) => (
            <button
              key={item}
              type="button"
              className="rounded-md border border-border px-2 py-0.5 hover:bg-accent"
              onClick={() => {
                setTerm(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}

      {history.data && history.data.length > 0 && submitted.length < 2 ? (
        <Card>
          <CardContent className="py-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <History className="size-3.5" aria-hidden="true" />
                {t('historyTitle')}
              </p>
              <Button size="sm" variant="ghost" className="h-7 gap-1 text-[11px]" disabled={clearHistory.isPending} onClick={() => clearHistory.mutate()}>
                <Trash2 className="size-3" aria-hidden="true" />
                {t('clearHistory')}
              </Button>
            </div>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {history.data.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left underline-offset-2 hover:underline"
                    onClick={() => {
                      setTerm(item.query);
                      setMode(item.mode);
                    }}
                  >
                    {item.query}
                  </button>
                  <span className="text-[11px] text-muted-foreground">{formatRelative(item.searchedAt)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {submitted.length < 2 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('empty.title')} description={t('empty.description')} icon={<Search className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : results.isLoading ? (
        <ListSkeleton rows={5} />
      ) : (nonHistory ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('noResults.title')} description={t('noResults.description')} icon={<SearchX className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {t('resultCount', { count: nonHistory?.length ?? 0, total: results.data?.total ?? 0, took: results.data?.tookMs ?? 0 })}
          </p>
          {(nonHistory ?? []).map((result) => (
            <a
              key={`${result.entityType}-${result.id}`}
              href={result.href}
              className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/30"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="gap-1 font-normal">
                  <Icon name={result.icon} className="size-3" />
                  {t(ENTITY_LABEL_KEYS[result.entityType])}
                </Badge>
                <Badge variant="outline" className={cnSemanticBadge(result.matchType)}>{t('match.' + result.matchType)}</Badge>
                {result.isOfficial ? <Badge variant="secondary" className="font-normal">{t('official')}</Badge> : null}
              </div>
              <p className="pt-1.5 font-medium leading-snug">{result.title}</p>
              {result.subtitle ? <p className="text-xs text-muted-foreground">{result.subtitle}</p> : null}
              <p className="line-clamp-2 pt-1 text-xs text-foreground/80">{result.snippet}</p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function cnSemanticBadge(matchType: GlobalSearchResult['matchType']): string {
  return MATCH_BADGE_CLASS[matchType] ?? '';
}
