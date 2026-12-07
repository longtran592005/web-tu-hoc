'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ListTree,
  Search,
  ShieldCheck,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME, DEFAULT_APP_SETTINGS } from '@/lib/constants';
import { formatMinutes, formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { documentsService, studyService } from '@/services';
import { Link } from '@/i18n/navigation';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { useSettingsStore } from '@/stores/settings.store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ErrorState } from '@/components/common/error-state';
import { StudyStatusBadge } from '@/components/common/study-status-badge';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { MarkdownContent } from '@/components/common/markdown-content';
import { LectureNotesSection } from '@/components/features/lecture-notes/lecture-notes-section';
import { DocumentAiPanel } from './document-ai-panel';
import { DocumentFlashcardPanel } from './document-flashcard-panel';
import { DocumentNotesPanel } from './document-notes-panel';
import { DocumentSummaryPanel } from './document-summary-panel';

/** Trình vẽ PDF được nạp động để pdf.js không nằm trong bundle ban đầu (mục 9) */
const PdfCanvas = dynamic(() => import('./pdf-canvas'), {
  ssr: false,
  loading: () => <Skeleton className="h-[560px] w-full max-w-3xl rounded-xl" />,
});

const PDF_TYPES = new Set(['pdf', 'slide', 'docx', 'pptx']);

export interface DocumentViewerProps {
  documentId: string;
  /** Trang bắt đầu (từ `?page=` trên URL) — ưu tiên hơn vị trí đã lưu */
  initialPage?: number;
}

/**
 * Trình đọc tài liệu (mục 2 mốc 2).
 *
 * Bố cục hai cột: khung PDF bên trái (nạp động), bảng bên phải gồm 4 tab
 * Ghi chú | Hỏi AI | Flashcard | Tóm tắt. Dưới cùng là thanh ghi nhận thời gian
 * học thực tế và phần "Nội dung bài giảng" (Bổ sung B).
 */
export function DocumentViewer({ documentId, initialPage }: DocumentViewerProps) {
  const t = useTranslations('documents.viewer');
  const tLibrary = useTranslations('library');
  const queryClient = useQueryClient();
  const completionThreshold = useSettingsStore(
    (state) => state.settings.study?.completionThreshold ?? DEFAULT_APP_SETTINGS.study.completionThreshold,
  );

  const [page, setPage] = useState(initialPage ?? 1);
  const [numPages, setNumPages] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [tab, setTab] = useState('notes');
  const [highlight, setHighlight] = useState<string | undefined>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [pendingHighlight, setPendingHighlight] = useState<{ text: string; pageNumber: number } | null>(null);
  const [completed, setCompleted] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [aiDraftSeed, setAiDraftSeed] = useState<string | undefined>();
  const restoredRef = useRef(false);

  const documentQuery = useQuery({
    queryKey: ['documents', 'detail', documentId],
    queryFn: () => documentsService.getById(documentId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const outlineQuery = useQuery({
    queryKey: ['documents', 'outline', documentId],
    queryFn: () => documentsService.getOutline(documentId),
    staleTime: QUERY_STALE_TIME.medium,
  });

  const searchQuery = useQuery({
    queryKey: ['documents', 'search', documentId, searchText],
    queryFn: () => documentsService.searchInDocument(documentId, searchText),
    enabled: searchOpen && searchText.trim().length >= 2,
    staleTime: QUERY_STALE_TIME.short,
  });

  const document = documentQuery.data;
  const isPdfLike = document ? PDF_TYPES.has(document.resourceType) : true;

  // Khôi phục vị trí đọc dở nếu URL không chỉ định trang
  useEffect(() => {
    if (!document || restoredRef.current) return;
    restoredRef.current = true;
    setNumPages(document.pageCount ?? 1);
    if (!initialPage && (document.userLastPosition ?? 0) > 1) {
      setPage(Math.floor(document.userLastPosition!));
    }
    setCompleted(Boolean(document.userProgressPercent && document.userProgressPercent >= completionThreshold));
  }, [document, initialPage, completionThreshold]);

  const completedPagesRef = useRef<Set<number>>(new Set());
  const tracker = useStudyTracker({
    resourceId: documentId,
    resourceTitle: document?.title ?? '',
    resourceType: 'document',
    courseId: document?.courseId,
    enabled: Boolean(document),
    requireInteraction: true,
    currentTime: page,
    durationSeconds: Math.max(1, numPages),
  });

  const handlePageRender = useCallback(
    (renderedPage: number) => {
      completedPagesRef.current.add(renderedPage);
      if (renderedPage !== page) return;
      // Chỉ ghi tiến độ khi phiên học đã bắt đầu (state 'active'), nếu không
      // backend trả 404 SESSION_NOT_FOUND (race với startSession).
      if (tracker.state !== 'active') return;
      void studyService
        .saveReadingProgress({
          documentId,
          page: renderedPage,
          pageCount: Math.max(1, numPages),
          coveragePercent: Math.round((completedPagesRef.current.size / Math.max(1, numPages)) * 100),
        })
        .catch(() => {
          /* phiên vừa kết thúc: bỏ qua, lần đọc sau sẽ ghi lại */
        });
    },
    [documentId, numPages, page, tracker.state],
  );

  const favoriteMutation = useMutation({
    mutationFn: () => documentsService.toggleFavorite(documentId),
    onSuccess: (result) => {
      toast.success(result.isFavorite ? tLibrary('toasts.favorited') : tLibrary('toasts.unfavorited'));
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: () => studyService.markCompleted(documentId, 'document'),
    onSuccess: () => {
      setCompleted(true);
      setConfirmComplete(false);
      toast.success(t('completedToast'));
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: () => toast.error(t('completedFailed')),
  });

  const outline = useMemo(() => outlineQuery.data ?? [], [outlineQuery.data]);
  const pagesRead = tracker.segments.length > 0 ? completedPagesRef.current.size : 0;
  const coveragePercent = Math.max(
    Math.round(tracker.coverage),
    Math.round((pagesRead / Math.max(1, numPages)) * 100),
  );
  const canComplete = coveragePercent >= completionThreshold;

  const flatOutline = useMemo(() => {
    const result: { id: string; title: string; pageNumber: number; level: number }[] = [];
    const walk = (items: typeof outline) => {
      items.forEach((item) => {
        result.push({ id: item.id, title: item.title, pageNumber: item.pageNumber, level: item.level });
        if (item.children) walk(item.children);
      });
    };
    walk(outline);
    return result;
  }, [outline]);

  if (documentQuery.isError) {
    const errAny = documentQuery.error as { status?: number; message?: string } | null;
    const isNotFound = errAny?.status === 404 || /404|Không tìm thấy/i.test(errAny?.message ?? '');
    return (
      <ErrorState
        title={isNotFound ? 'Không tìm thấy tài liệu' : 'Lỗi kết nối máy chủ'}
        description={
          isNotFound
            ? 'Tài liệu này chưa có trên hệ thống hoặc đã bị gỡ.'
            : 'Không thể tải nội dung do lỗi mạng/máy chủ. Vui lòng thử lại.'
        }
        error={documentQuery.error}
        onRetry={() => void documentQuery.refetch()}
      />
    );
  }

  if (documentQuery.isPending || !document) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-2/3" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-[560px] w-full rounded-xl" />
          <Skeleton className="h-[560px] w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="space-y-4"
      onMouseUp={() => {
        const text = window.getSelection()?.toString().trim() ?? '';
        if (text.length >= 12 && text.length <= 1_500) setSelectedText(text);
      }}
    >
      {/* ------------------------------- Thanh trên ------------------------------- */}
      <div className="space-y-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 gap-1.5 text-muted-foreground">
          <Link href="/library">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {tLibrary('title')}
          </Link>
        </Button>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{document.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                {document.courseName} · {document.courseShortName}
              </span>
              {document.chapterTitle ? <span>· {document.chapterTitle}</span> : null}
              {document.pageCount ? <span>· {tLibrary('pages', { count: document.pageCount })}</span> : null}
              {document.isOfficial ? (
                <Badge variant="outline" className="gap-1 border-primary/40 bg-primary/10 font-normal text-primary">
                  <ShieldCheck className="size-3" aria-hidden="true" />
                  {tLibrary('official')}
                  {document.version ? ` · v${document.version}` : ''}
                </Badge>
              ) : null}
              {document.officialLevel ? (
                <Badge variant="outline" className="font-normal">
                  {tLibrary(`level.${document.officialLevel}`)}
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {outline.length > 0 ? (
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <ListTree className="size-4" aria-hidden="true" />
                    {t('outline')}
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-sm">
                  <SheetHeader>
                    <SheetTitle>{t('outline')}</SheetTitle>
                  </SheetHeader>
                  <ul className="mt-4 space-y-1">
                    {flatOutline.map((item) => (
                      <li key={item.id} style={{ paddingLeft: `${(item.level - 1) * 12}px` }}>
                        <button
                          type="button"
                          onClick={() => setPage(item.pageNumber)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent"
                        >
                          <span className="line-clamp-2">{item.title}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">{t('pageShort', { page: item.pageNumber })}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </SheetContent>
              </Sheet>
            ) : null}

            <Button
              variant={searchOpen ? 'default' : 'outline'}
              size="sm"
              className="gap-1.5"
              onClick={() => setSearchOpen((previous) => !previous)}
              aria-expanded={searchOpen}
            >
              <Search className="size-4" aria-hidden="true" />
              {t('search')}
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => favoriteMutation.mutate()}
              aria-pressed={document.isFavorite}
            >
              {document.isFavorite ? (
                <BookmarkCheck className="size-4 text-primary" aria-hidden="true" />
              ) : (
                <Bookmark className="size-4" aria-hidden="true" />
              )}
              {document.isFavorite ? tLibrary('actions.unfavorite') : tLibrary('actions.favorite')}
            </Button>
          </div>
        </div>

        {searchOpen ? (
          <Card>
            <CardContent className="space-y-2 p-3">
              <Input
                autoFocus
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
              />
              {searchText.trim().length < 2 ? (
                <p className="text-xs text-muted-foreground">{t('searchHint')}</p>
              ) : searchQuery.isPending ? (
                <Skeleton className="h-12 w-full rounded-lg" />
              ) : (searchQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">{t('searchNoResult')}</p>
              ) : (
                <ul className="max-h-56 space-y-1 overflow-y-auto">
                  {(searchQuery.data ?? []).map((hit) => (
                    <li key={hit.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPage(hit.pageNumber);
                          setHighlight(searchText);
                        }}
                        className="flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-accent"
                      >
                        <Badge variant="secondary" className="shrink-0 font-normal">
                          {t('pageShort', { page: hit.pageNumber })}
                        </Badge>
                        <span className="text-sm">{hit.snippet}</span>
                        {hit.fromOutline ? (
                          <Badge variant="outline" className="ml-auto shrink-0 font-normal">
                            {t('searchFromOutline')}
                          </Badge>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {/* --------------------------- Nội dung hai cột --------------------------- */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={t('previousPage')}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <span className="min-w-24 text-center text-sm tabular-nums">
                {t('pageOf', { page, total: numPages })}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={t('nextPage')}
                onClick={() => setPage((current) => Math.min(numPages, current + 1))}
                disabled={page >= numPages}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>

            {isPdfLike ? (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={t('zoomOut')}
                  onClick={() => setZoom((current) => Math.max(0.6, Number((current - 0.2).toFixed(2))))}
                >
                  <ZoomOut className="size-4" aria-hidden="true" />
                </Button>
                <span className="min-w-12 text-center text-xs tabular-nums text-muted-foreground">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={t('zoomIn')}
                  onClick={() => setZoom((current) => Math.min(2.4, Number((current + 0.2).toFixed(2))))}
                >
                  <ZoomIn className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </div>

          <div
            className={cn(
              'rounded-xl border border-border bg-muted/30 p-4',
              isPdfLike ? 'overflow-auto' : 'flex items-center justify-center py-16',
            )}
          >
            {isPdfLike ? (
              <PdfCanvas
                fileUrl={document.fileUrl ?? '/sample/tai-lieu-mau.pdf'}
                page={page}
                zoom={zoom}
                highlightText={highlight}
                onDocumentLoad={({ numPages: total }) => {
                  setNumPages(total);
                  // Metadata mock có thể nhiều trang hơn tệp PDF mẫu; kẹp trang
                  // hiện tại để pdf.js không báo "Failed to load the page".
                  setPage((current) => Math.min(current, total));
                }}
                onPageRender={handlePageRender}
                onTextSelected={(selection) => {
                  setPendingHighlight(selection);
                  setTab('notes');
                }}
              />
            ) : (document as { contentMarkdown?: string | null }).contentMarkdown || document.description ? (
              <div className="w-full space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {(document.resourceType as string) === 'lecture' || document.resourceType === 'article'
                        ? 'Bài giảng hệ thống'
                        : 'Giáo trình / Tài liệu'}
                    </Badge>
                    {(document as { isAiGenerated?: boolean }).isAiGenerated ||
                    (document.tags as unknown as string[] | undefined)?.includes('ai-authored') ? (
                      <span className="text-amber-700 dark:text-amber-300">
                        Nội dung do hệ thống soạn (AI hỗ trợ), chưa được giảng viên thẩm định
                      </span>
                    ) : null}
                    {(document.tags as unknown as string[] | undefined)?.includes('syllabus-pending') ? (
                      <span className="text-muted-foreground">Khung bài giảng — nội dung đang bổ sung</span>
                    ) : null}
                  </div>
                  {(document as { isAiGenerated?: boolean }).isAiGenerated ||
                  (document.tags as unknown as string[] | undefined)?.includes('ai-authored') ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => toast.info('Đã ghi nhận báo lỗi nội dung để giảng viên rà soát.')}
                    >
                      Báo lỗi
                    </Button>
                  ) : null}
                </div>
                <div className="rounded-lg border border-border bg-background p-6">
                  <MarkdownContent
                    content={
                      (document as { contentMarkdown?: string | null }).contentMarkdown ||
                      document.description ||
                      ''
                    }
                  />
                </div>
                {document.externalUrl ? (
                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <a href={document.externalUrl} target="_blank" rel="noreferrer noopener">
                      <ExternalLink className="size-4" aria-hidden="true" />
                      {t('externalOpen')}
                    </a>
                  </Button>
                ) : null}
              </div>
            ) : (
              <Card className="max-w-lg">
                <CardContent className="space-y-3 p-6 text-center">
                  <ExternalLink className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium">{t('externalTitle')}</p>
                  <p className="text-xs text-muted-foreground">{t('externalDescription')}</p>
                  <p className="text-xs text-muted-foreground">{document.externalUrl}</p>
                  <Button asChild className="gap-1.5">
                    <a href={document.externalUrl ?? '#'} target="_blank" rel="noreferrer noopener">
                      <ExternalLink className="size-4" aria-hidden="true" />
                      {t('externalOpen')}
                    </a>
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>

          {/* ------------------------- Ghi nhận thời gian học ------------------------- */}
          <Card>
            <CardContent className="space-y-3 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StudyStatusBadge reason={tracker.pauseReason} />
                  <span className="text-xs text-muted-foreground">
                    {t('effectiveTime', { time: formatTimecode(tracker.effectiveSeconds) })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t('todayTime', { time: formatMinutes(tracker.todayMinutes) })}
                  </span>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        size="sm"
                        variant={completed ? 'secondary' : 'default'}
                        className="gap-1.5"
                        disabled={completed || !canComplete || completeMutation.isPending}
                        onClick={() => setConfirmComplete(true)}
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        {completed ? t('completed') : t('markCompleted')}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {completed ? t('completedHint') : canComplete ? t('readyHint') : t('notReadyHint', { percent: completionThreshold, current: coveragePercent })}
                  </TooltipContent>
                </Tooltip>
              </div>
              <div className="space-y-1">
                <Progress value={coveragePercent} className="h-1.5" />
                <p className="text-[11px] text-muted-foreground">
                  {t('coverage', { percent: coveragePercent, threshold: completionThreshold, pages: pagesRead, total: numPages })}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ------------------------------ Bảng bên phải ------------------------------ */}
        <div className="rounded-xl border border-border bg-card p-3">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="notes" className="text-xs">
                {t('tabs.notes')}
              </TabsTrigger>
              <TabsTrigger value="ai" className="text-xs">
                {t('tabs.ai')}
              </TabsTrigger>
              <TabsTrigger value="flashcards" className="text-xs">
                {t('tabs.flashcards')}
              </TabsTrigger>
              <TabsTrigger value="summary" className="text-xs">
                {t('tabs.summary')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="notes" className="mt-3">
              <DocumentNotesPanel
                documentId={documentId}
                currentPage={page}
                pendingHighlight={pendingHighlight}
                onClearPendingHighlight={() => setPendingHighlight(null)}
                onJumpToPage={setPage}
              />
            </TabsContent>
            <TabsContent value="ai" className="mt-3">
              <DocumentAiPanel
                documentId={documentId}
                documentTitle={document.title}
                courseId={document.courseId}
                currentPage={page}
                selectedText={selectedText}
                draftSeed={aiDraftSeed}
                onJumpToPage={setPage}
              />
            </TabsContent>
            <TabsContent value="flashcards" className="mt-3">
              <DocumentFlashcardPanel documentId={documentId} currentPage={page} pageCount={document.pageCount} />
            </TabsContent>
            <TabsContent value="summary" className="mt-3">
              <DocumentSummaryPanel documentId={documentId} courseId={document.courseId} chapterId={document.chapterId} />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {selectedText && tab !== 'ai' ? (
        <div className="sticky bottom-4 z-30 flex justify-center">
          <Button
            size="sm"
            className="gap-1.5 shadow-lg"
            onClick={() => {
              setAiDraftSeed(t('askSelectionPrompt', { page }));
              setTab('ai');
            }}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            {t('askSelection')}
          </Button>
        </div>
      ) : null}

      <Separator />

      {/* ------------------------- Bổ sung B: nội dung bài giảng ------------------------- */}
      <LectureNotesSection documentId={documentId} mode="document" hasLectureNotes={document?.hasLectureNotes} />

      <ConfirmDialog
        open={confirmComplete}
        onOpenChange={setConfirmComplete}
        title={t('confirmCompleteTitle')}
        description={t('confirmCompleteDescription', { percent: coveragePercent })}
        confirmLabel={t('markCompleted')}
        cancelLabel={t('cancel')}
        loading={completeMutation.isPending}
        onConfirm={() => completeMutation.mutate()}
      />
    </div>
  );
}

