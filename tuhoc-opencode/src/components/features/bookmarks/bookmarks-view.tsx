'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, BookmarkPlus, Clock, Pencil, Search, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME, STORAGE_KEYS } from '@/lib/constants';
import { formatDurationShort, formatRelative, formatTimecode } from '@/lib/format';
import { storage } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { studyService } from '@/services';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { useRouter } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { BookmarkDialog } from '@/components/features/video/bookmark-dialog';
import type { VideoBookmarkFilters, VideoBookmarkGroup, VideoBookmarkListItem } from '@/types';

interface StoredBookmarkFilters {
  courseId: string;
  sortBy: NonNullable<VideoBookmarkFilters['sortBy']>;
}

const DEFAULT_FILTERS: StoredBookmarkFilters = { courseId: 'all', sortBy: 'recent' };

/**
 * Trang \"Ghi nhớ\" (Bổ sung C).
 *
 * Điểm ghi nhớ được lưu theo tài khoản (riêng tư, đồng bộ nhiều thiết bị), nhóm
 * theo môn học, tìm kiếm được và khi bấm sẽ mở đúng video tại đúng giây
 * (`/video/:id?t=<giây>`), kèm tua tự động.
 */
export function BookmarksView() {
  const t = useTranslations('bookmarks');
  const tVideo = useTranslations('video.bookmarks');
  const router = useRouter();
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState<StoredBookmarkFilters>(DEFAULT_FILTERS);
  const { query: search, setQuery: setSearch, debouncedQuery: debouncedSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });
  const [editing, setEditing] = useState<VideoBookmarkListItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<VideoBookmarkListItem | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    setFilters(storage.get<StoredBookmarkFilters>(STORAGE_KEYS.bookmarkFilters, DEFAULT_FILTERS));
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    storage.set(STORAGE_KEYS.bookmarkFilters, filters);
  }, [filters, restored]);

  const bookmarksQuery = useQuery({
    queryKey: ['study', 'bookmarks', filters.courseId, filters.sortBy, debouncedSearch],
    queryFn: () =>
      studyService.listBookmarks({
        courseId: filters.courseId as VideoBookmarkFilters['courseId'],
        sortBy: filters.sortBy,
        search: debouncedSearch.trim() || undefined,
      }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const deleteMutation = useMutation({
    mutationFn: (bookmarkId: string) => studyService.removeBookmark(bookmarkId),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success(tVideo('deleted'));
      void queryClient.invalidateQueries({ queryKey: ['study', 'bookmarks'] });
      // Điểm ghi nhớ cũng nằm trong dữ liệu trình phát video
      void queryClient.invalidateQueries({ queryKey: ['documents', 'player'] });
    },
    onError: () => toast.error(tVideo('failed')),
  });

  const items = useMemo(() => bookmarksQuery.data ?? [], [bookmarksQuery.data]);

  const courses = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    items.forEach((item) => {
      const cId = item.courseId || 'general';
      const cName = item.courseName || 'Chung';
      map.set(cId, { id: cId, name: cName });
    });
    return Array.from(map.values());
  }, [items]);

  const groups = useMemo<VideoBookmarkGroup[]>(() => {
    const map = new Map<string, VideoBookmarkGroup>();
    items.forEach((item) => {
      const cId = item.courseId || 'general';
      const cName = item.courseName || 'Chung';
      const cShortName = item.courseShortName || cId;
      const group = map.get(cId);
      if (group) {
        group.items.push(item);
        return;
      }
      map.set(cId, {
        courseId: cId,
        courseName: cName,
        courseShortName: cShortName,
        colorHex: '#6366f1',
        items: [item],
      });
    });
    return Array.from(map.values());
  }, [items]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button
            className="gap-1.5"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <BookmarkPlus className="size-4" aria-hidden="true" />
            {t('add')}
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select
            value={filters.courseId}
            onValueChange={(value) => setFilters((previous) => ({ ...previous, courseId: value }))}
          >
            <SelectTrigger className="sm:w-[220px]" aria-label={t('courseFilter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allCourses')}</SelectItem>
              {courses.map((course) => (
                <SelectItem key={course.id} value={course.id}>
                  {course.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Tabs
            value={filters.sortBy}
            onValueChange={(value) =>
              setFilters((previous) => ({ ...previous, sortBy: value as StoredBookmarkFilters['sortBy'] }))
            }
          >
            <TabsList>
              <TabsTrigger value="recent" className="text-xs">
                {t('sort.recent')}
              </TabsTrigger>
              <TabsTrigger value="time" className="text-xs">
                {t('sort.time')}
              </TabsTrigger>
              <TabsTrigger value="title" className="text-xs">
                {t('sort.title')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardContent>
      </Card>

      {bookmarksQuery.isPending ? (
        <ListSkeleton rows={5} />
      ) : bookmarksQuery.isError ? (
        <EmptyState
          icon={<Bookmark className="size-6" />}
          title={t('errorTitle')}
          description={t('errorDescription')}
          action={
            <Button variant="outline" size="sm" onClick={() => void bookmarksQuery.refetch()}>
              {t('retry')}
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="size-6" />}
          title={search || filters.courseId !== 'all' ? t('emptyFilteredTitle') : t('emptyTitle')}
          description={search || filters.courseId !== 'all' ? t('emptyFilteredDescription') : t('emptyDescription')}
        />
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">{t('resultCount', { count: items.length })}</p>
          {groups.map((group) => (
            <section key={group.courseId} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: group.colorHex }} aria-hidden="true" />
                <h2 className="text-sm font-semibold">{group.courseName}</h2>
                <Badge variant="secondary" className="font-normal">
                  {group.items.length}
                </Badge>
              </div>

              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <Card className="transition-shadow hover:shadow-md">
                      <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4">
                        <button
                          type="button"
                          onClick={() => router.push(`/video/${item.videoId}?t=${item.timeSeconds}`)}
                          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1 text-sm font-semibold tabular-nums hover:bg-secondary/70"
                          aria-label={t('openAt', { time: formatTimecode(item.timeSeconds) })}
                        >
                          <Clock className="size-3.5" aria-hidden="true" />
                          {item.timecode || formatTimecode(item.timeSeconds ?? 0)}
                        </button>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => router.push(`/video/${item.videoId}?t=${item.timeSeconds}`)}
                            className="block w-full truncate text-left text-sm font-medium hover:text-primary"
                          >
                            {item.label}
                          </button>
                          {item.note ? (
                            <p className="line-clamp-2 text-xs text-muted-foreground">{item.note}</p>
                          ) : null}
                          <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                            <span className="truncate">{item.documentTitle}</span>
                            {item.chapterTitle ? <span>· {item.chapterTitle}</span> : null}
                            <span>· {formatDurationShort(item.durationSeconds ?? 0)}</span>
                            <span>· {item.createdAt ? formatRelative(item.createdAt) : ''}</span>
                          </p>
                        </div>

                        <div className={cn('flex shrink-0 items-center gap-1')}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={tVideo('editTitle')}
                            onClick={() => {
                              setEditing(item);
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive"
                            aria-label={t('delete')}
                            onClick={() => setPendingDelete(item)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <BookmarkDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
        bookmark={editing}
        videoId={editing?.videoId ?? ''}
        durationSeconds={editing?.durationSeconds ?? 0}
        currentTime={editing?.timeSeconds ?? 0}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['study', 'bookmarks'] });
        }}
        onDeleted={() => {
          void queryClient.invalidateQueries({ queryKey: ['study', 'bookmarks'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t('deleteTitle')}
        description={t('deleteDescription', { label: pendingDelete?.label ?? '' })}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
      />
    </div>
  );
}
