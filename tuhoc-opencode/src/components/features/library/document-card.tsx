'use client';

import { Bookmark, BookmarkCheck, Clock, ExternalLink, FileWarning, MoreHorizontal, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { formatDurationShort, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Progress } from '@/components/ui/progress';
import { RESOURCE_ICON, ResourceTypeBadge } from '@/components/common/resource-type-badge';
import { ProcessingBadge } from './processing-status';
import type { DocumentSummary } from '@/types';

const DIFFICULTY_CLASS = {
  easy: 'border-success/40 bg-success/10 text-success',
  medium: 'border-warning/50 bg-warning/15 text-warning-foreground',
  hard: 'border-destructive/40 bg-destructive/10 text-destructive',
} as const;

export interface DocumentCardProps {
  document: DocumentSummary;
  view?: 'grid' | 'list';
  onOpen?: () => void;
  onToggleFavorite?: (document: DocumentSummary) => void;
  onDelete?: (document: DocumentSummary) => void;
  /** Vị trí tuyệt đối (dùng cho danh sách ảo hoá) */
  style?: React.CSSProperties;
  className?: string;
}

/** Đường dẫn mở tài liệu: video/YouTube dùng trình phát, còn lại dùng trình đọc. */
export function documentHref(document: Pick<DocumentSummary, 'id' | 'resourceType' | 'lastPosition'>): string {
  if (document.resourceType === 'video' || document.resourceType === 'youtube') {
    return document.lastPosition > 0 ? `/video/${document.id}?t=${Math.floor(document.lastPosition)}` : `/video/${document.id}`;
  }
  if (document.resourceType === 'link' || document.resourceType === 'article') return `/documents/${document.id}`;
  return document.lastPosition > 1 ? `/documents/${document.id}?page=${Math.floor(document.lastPosition)}` : `/documents/${document.id}`;
}

/**
 * Thẻ tài liệu trong Thư viện học liệu (mục 2 mốc 2).
 *
 * Hiển thị huy hiệu "Chính thống" + phiên bản cho tài liệu nhà trường, mức bắt
 * buộc/tham khảo, loại học liệu, độ khó, tiến độ đọc/xem và trạng thái xử lý AI.
 */
export function DocumentCard({
  document,
  view = 'grid',
  onOpen,
  onToggleFavorite,
  onDelete,
  style,
  className,
}: DocumentCardProps) {
  const t = useTranslations('library');
  const tLevel = useTranslations('library.level');
  const Icon = RESOURCE_ICON[document.resourceType] ?? RESOURCE_ICON.pdf;
  const isVideo = document.resourceType === 'video' || document.resourceType === 'youtube';
  const canDelete = document.source === 'personal';
  const stage = document.processingStage ?? 'ready';
  const isProcessing = stage !== 'ready';

  const meta = isVideo
    ? document.durationSeconds
      ? formatDurationShort(document.durationSeconds)
      : null
    : document.pageCount
      ? t('pages', { count: document.pageCount })
      : null;

  const progressValue = isProcessing ? 0 : document.progressPercent;

  const body = (
    <>
      {/* Ảnh/khung nhìn trước */}
      <div
        className={cn(
          'relative shrink-0 overflow-hidden rounded-xl border border-border bg-muted',
          view === 'grid' ? 'aspect-video w-full' : 'h-20 w-28',
        )}
      >
        {document.thumbnailUrl && !isProcessing ? (
          // Ảnh từ dữ liệu mock/CDN; dùng thẻ img thuần để không cần cấu hình domain.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={document.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full items-center justify-center">
            <Icon className="size-7 text-muted-foreground" aria-hidden="true" />
          </div>
        )}
        {isProcessing ? (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80">
            <ProcessingBadge stage={document.processingStage} />
          </div>
        ) : null}
        {document.isOfficial ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
            <ShieldCheck className="size-3" aria-hidden="true" />
            {t('official')}
          </span>
        ) : null}
      </div>

      {/* Nội dung */}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="space-y-1">
          <div className="flex items-start gap-2">
            <Link
              href={documentHref(document)}
              onClick={onOpen}
              className="line-clamp-2 flex-1 font-medium leading-snug hover:text-primary hover:underline"
            >
              {document.title}
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={t('actions.menu')}>
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={documentHref(document)} onClick={onOpen} className="cursor-pointer">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    {t('actions.open')}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onToggleFavorite?.(document)}>
                  <Star className="size-4" aria-hidden="true" />
                  {document.isFavorite ? t('actions.unfavorite') : t('actions.favorite')}
                </DropdownMenuItem>
                {canDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => onDelete?.(document)}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      {t('actions.delete')}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <p className="truncate text-xs text-muted-foreground">
            {document.courseShortName}
            {document.chapterTitle ? ` · ${document.chapterTitle}` : ''}
            {document.version && document.isOfficial ? ` · v${document.version}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ResourceTypeBadge resourceType={document.resourceType} />
          {document.officialLevel && (document.officialLevel as string) !== 'none' ? (
            <Badge variant="outline" className="font-normal">
              {tLevel(document.officialLevel)}
            </Badge>
          ) : null}
          {document.difficulty ? (
            <Badge
              variant="outline"
              className={cn(
                'font-normal',
                DIFFICULTY_CLASS[document.difficulty] ?? 'border-border bg-muted text-muted-foreground',
              )}
            >
              {t(`difficulty.${document.difficulty}`)}
            </Badge>
          ) : null}
          {document.tags.slice(0, 2).map((tag) => (
            <Badge key={tag.id} variant="secondary" className="font-normal">
              {tag.name}
            </Badge>
          ))}
          {document.curriculumTrack ? (
            <Badge variant="secondary" className="font-normal text-[10px] bg-primary/10 text-primary border-primary/20">
              Thuộc lộ trình {document.curriculumTrack}{document.curriculumWeekNo ? ` — Tuần ${document.curriculumWeekNo}` : ''}
            </Badge>
          ) : null}
        </div>

        {!isProcessing ? (
          <div className="mt-auto space-y-1">
            <Progress value={progressValue} className="h-1.5" />
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                {document.progressPercent >= 100
                  ? t('progress.completed')
                  : document.progressPercent > 0
                    ? t('progress.percent', { percent: document.progressPercent })
                    : t('progress.notStarted')}
              </span>
              <span className="flex items-center gap-1">
                {meta ? (
                  <>
                    <Clock className="size-3" aria-hidden="true" />
                    {meta}
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                {formatRelative(document.createdAt)}
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-auto flex items-center gap-1 text-[11px] text-muted-foreground">
            <FileWarning className="size-3" aria-hidden="true" />
            {t('processing.hint')}
          </div>
        )}
      </div>
    </>
  );

  return (
    <Card
      style={style}
      className={cn(
        'group relative flex gap-3 p-3 transition-shadow hover:shadow-md',
        view === 'grid' ? 'h-full flex-col' : 'flex-row items-center',
        className,
      )}
    >
      {onToggleFavorite ? (
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-1.5 top-1.5 z-10 size-7 bg-background/70 backdrop-blur"
          aria-label={t('actions.favorite')}
          aria-pressed={document.isFavorite}
          onClick={() => onToggleFavorite(document)}
        >
          {document.isFavorite ? (
            <BookmarkCheck className="size-4 text-primary" aria-hidden="true" />
          ) : (
            <Bookmark className="size-4" aria-hidden="true" />
          )}
        </Button>
      ) : null}
      {body}
    </Card>
  );
}
