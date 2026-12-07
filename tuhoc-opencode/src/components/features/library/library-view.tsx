'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronLeft, ChevronRight, LayoutGrid, Library, List, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME, STORAGE_KEYS } from '@/lib/constants';
import { storage } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { coursesService, documentsService } from '@/services';
import { useAuth } from '@/hooks/use-auth';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { AddDocumentDialog } from './add-document-dialog';
import { DocumentCard } from './document-card';
import { LibraryFilters } from './library-filters';
import type { DocumentFilters, DocumentSummary } from '@/types';

type Scope = 'school' | 'personal' | 'community';
type ViewMode = 'grid' | 'list';

const DEFAULT_FILTERS: DocumentFilters = {
  courseId: 'all',
  semesterId: 'all',
  resourceType: 'all',
  difficulty: 'all',
  officialLevel: 'all',
  tagIds: [],
  sortBy: 'recent',
  sortDir: 'desc',
  semanticSearch: false,
  onlyFavorites: false,
  page: 1,
  pageSize: 24,
};

/** Số cột của lưới theo kích thước màn hình (dùng để tính chỉ số hàng ảo hoá) */
function useColumns(view: ViewMode) {
  const [columns, setColumns] = useState(3);

  useEffect(() => {
    const update = () => {
      if (view === 'list') {
        setColumns(1);
        return;
      }
      const width = window.innerWidth;
      setColumns(width >= 1536 ? 4 : width >= 1024 ? 3 : width >= 640 ? 2 : 1);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [view]);

  return columns;
}

/**
 * Trang Thư viện học liệu (mục 2 mốc 2).
 *
 * Hai nhóm tài liệu: "Tài liệu nhà trường" (chính thống, do giảng viên đăng, sinh
 * viên chỉ đọc) và "Tài liệu của tôi". Bộ lọc được lưu lại giữa các lần truy cập,
 * danh sách dài được ảo hoá để cuộn mượt.
 */
export function LibraryView() {
  const t = useTranslations('library');
  const tNav = useTranslations('nav');
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canShare = hasPermission('library:share-to-community');

  const [scope, setScope] = useState<Scope>(() => storage.get<Scope>(STORAGE_KEYS.libraryView, 'school'));
  const [view, setView] = useState<ViewMode>('grid');
  const [filters, setFilters] = useState<DocumentFilters>(() =>
    storage.get<DocumentFilters>(STORAGE_KEYS.documentFilters, DEFAULT_FILTERS),
  );
  const { query: libSearch, setQuery: setLibSearch, debouncedQuery: debouncedLibSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
    onDebouncedChange: () => setFilters((prev) => ({ ...prev, page: 1 })),
  });
  useEffect(() => {
    setLibSearch(filters.search ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.search]);
  const [addOpen, setAddOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DocumentSummary | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    storage.set(STORAGE_KEYS.libraryView, scope);
  }, [scope]);

  useEffect(() => {
    storage.set(STORAGE_KEYS.documentFilters, filters);
  }, [filters]);

  const queryFilters = useMemo<DocumentFilters>(
    () => ({ ...filters, search: debouncedLibSearch.trim() || undefined, scope }),
    [filters, debouncedLibSearch, scope],
  );

  const documentsQuery = useQuery({
    queryKey: ['documents', 'list', queryFilters],
    queryFn: () => documentsService.list(queryFilters),
    staleTime: QUERY_STALE_TIME.short,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['courses', 'list', 'library-view'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const { data: semesters = [] } = useQuery({
    queryKey: ['courses', 'semesters'],
    queryFn: () => coursesService.listSemesters(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const { data: tags = [] } = useQuery({
    queryKey: ['documents', 'tags'],
    queryFn: () => documentsService.listTags(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const favoriteMutation = useMutation({
    mutationFn: (document: DocumentSummary) => documentsService.toggleFavorite(document.id),
    onSuccess: (result) => {
      toast.success(result.isFavorite ? t('toasts.favorited') : t('toasts.unfavorited'));
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: () => toast.error(t('toasts.actionFailed')),
  });

  const deleteMutation = useMutation({
    mutationFn: (document: DocumentSummary) => documentsService.remove(document.id),
    onSuccess: () => {
      toast.success(t('toasts.deleted'));
      setPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: () => toast.error(t('toasts.actionFailed')),
  });

  const items = documentsQuery.data?.items ?? [];
  const total = documentsQuery.data?.total ?? 0;
  const page = documentsQuery.data?.page ?? 1;
  const totalPages = documentsQuery.data?.totalPages ?? 1;
  const columns = useColumns(view);
  const rowCount = Math.ceil(items.length / columns);
  const isProcessingVisible = items.some((document) => document.processingStage !== 'ready');

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => (view === 'list' ? 132 : 336),
    overscan: 3,
  });

  // Khi có tài liệu đang xử lý AI, hỏi lại định kỳ để cập nhật tiến trình
  const refetchDocuments = documentsQuery.refetch;
  useEffect(() => {
    if (!isProcessingVisible) return;
    const timer = window.setInterval(() => void refetchDocuments(), 3_000);
    return () => window.clearInterval(timer);
  }, [isProcessingVisible, refetchDocuments]);

  const updateFilters = (patch: Partial<DocumentFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };

  const resetFilters = () => {
    setFilters({ ...DEFAULT_FILTERS, page: 1 });
  };

  const emptyState = (
    <EmptyState
      icon={<Library className="size-6" />}
      title={scope === 'school' ? t('empty.schoolTitle') : t('empty.personalTitle')}
      description={scope === 'school' ? t('empty.schoolDescription') : t('empty.personalDescription')}
      action={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={resetFilters}>
            {t('filters.reset')}
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            {t('addDocument')}
          </Button>
        </div>
      }
    />
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tNav('library')}
        title={t('title')}
        description={t('subtitle')}
        actions={
          <>
            <ToggleGroup type="single" value={view} onValueChange={(value) => value && setView(value as ViewMode)} size="sm">
              <ToggleGroupItem value="grid" aria-label={t('view.grid')}>
                <LayoutGrid className="size-4" aria-hidden="true" />
              </ToggleGroupItem>
              <ToggleGroupItem value="list" aria-label={t('view.list')}>
                <List className="size-4" aria-hidden="true" />
              </ToggleGroupItem>
            </ToggleGroup>
            <Button size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('addDocument')}
            </Button>
          </>
        }
      />

      <ToggleGroup
        type="single"
        value={scope}
        onValueChange={(value) => {
          if (!value) return;
          setScope(value as Scope);
          updateFilters({ page: 1 });
        }}
        className="justify-start rounded-md bg-muted p-1"
        aria-label={t('title')}
      >
        <ToggleGroupItem
          value="school"
          className="rounded-sm px-3 data-[state=on]:bg-background data-[state=on]:shadow-sm"
        >
          {t('tabs.school')}
        </ToggleGroupItem>
        <ToggleGroupItem
          value="personal"
          className="rounded-sm px-3 data-[state=on]:bg-background data-[state=on]:shadow-sm"
        >
          {t('tabs.personal')}
        </ToggleGroupItem>
        <ToggleGroupItem
          value="community"
          className="rounded-sm px-3 data-[state=on]:bg-background data-[state=on]:shadow-sm"
        >
          {t('tabs.community')}
        </ToggleGroupItem>
      </ToggleGroup>

      {scope === 'school' ? <p className="text-xs text-muted-foreground">{t('schoolNote')}</p> : null}

      <LibraryFilters
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        courses={courses}
        semesters={semesters}
        tags={tags}
        scope={scope}
      />

      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{t('resultCount', { count: total })}</span>
        <span>{t('pageOf', { page, total: totalPages })}</span>
      </div>

      {documentsQuery.isPending ? (
        <ListSkeleton rows={6} />
      ) : documentsQuery.isError ? (
        <ErrorState error={documentsQuery.error} onRetry={() => void documentsQuery.refetch()} />
      ) : items.length === 0 ? (
        emptyState
      ) : (
        <>
          <div
            ref={scrollRef}
            className={cn(
              'max-h-[calc(100vh-360px)] min-h-[320px] overflow-y-auto rounded-xl p-1',
              view === 'list' && 'space-y-2',
            )}
          >
            <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
              {virtualizer.getVirtualItems().map((row) => {
                const rowItems = items.slice(row.index * columns, row.index * columns + columns);
                return (
                  <div
                    key={row.key}
                    className={cn(
                      'absolute left-0 top-0 grid w-full gap-3',
                      view === 'list' ? 'grid-cols-1' : columns === 1 ? 'grid-cols-1' : columns === 2 ? 'grid-cols-2' : columns === 3 ? 'grid-cols-3' : 'grid-cols-4',
                    )}
                    style={{ height: row.size, transform: `translateY(${row.start}px)` }}
                  >
                    {rowItems.map((document) => (
                      <DocumentCard
                        key={document.id}
                        document={document}
                        view={view}
                        className={view === 'grid' ? 'h-[324px]' : 'h-[124px]'}
                        onToggleFavorite={(item) => favoriteMutation.mutate(item)}
                        onDelete={(item) => setPendingDelete(item)}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateFilters({ page: page - 1 })}
                className="gap-1"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                {t('pagination.previous')}
              </Button>
              <span className="text-sm tabular-nums text-muted-foreground">
                {t('pageOf', { page, total: totalPages })}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => updateFilters({ page: page + 1 })}
                className="gap-1"
              >
                {t('pagination.next')}
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </>
      )}

      <AddDocumentDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={() => void queryClient.invalidateQueries({ queryKey: ['documents'] })}
        defaultScope={scope === 'school' ? 'school' : 'personal'}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t('deleteDialog.title')}
        description={pendingDelete ? t('deleteDialog.description', { title: pendingDelete.title }) : undefined}
        confirmLabel={t('deleteDialog.confirm')}
        cancelLabel={t('deleteDialog.cancel')}
        destructive
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete);
        }}
      />

      {canShare ? null : null}
    </div>
  );
}
