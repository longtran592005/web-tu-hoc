'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, NotebookPen, Pencil, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { summarizeLectureNoteBlocks } from '@/lib/lecture-notes';
import { cn } from '@/lib/utils';
import { documentsService } from '@/services';
import { useAuth } from '@/hooks/use-auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { LectureNotesEditor } from './lecture-notes-editor';
import { LectureNotesReader } from './lecture-notes-reader';
import type { ID } from '@/types';

export interface LectureNotesSectionProps {
  documentId: ID;
  /** `video` cho phép gắn mốc thời gian và bấm để tua; `document` thì không */
  mode: 'video' | 'document';
  onSeek?: (seconds: number) => void;
  /** Thời điểm hiện tại của video (giây), dùng cho nút "Lấy mốc hiện tại" */
  currentTime?: number;
  /**
   * `false` khi backend báo tài liệu chưa có bài giảng ⇒ không gọi
   * `/lecture-notes` (tránh 404 thừa trong console). `undefined` = chưa biết
   * (chế độ mock) nên vẫn gọi như cũ.
   */
  hasLectureNotes?: boolean;
  className?: string;
}

/**
 * Phần "Nội dung bài giảng" nằm dưới trình xem video/PDF (Bổ sung B).
 *
 * Sinh viên chỉ đọc. Giảng viên/quản trị viên (quyền `library:author-lecture-notes`)
 * có thể sửa tại chỗ, xuất bản và khôi phục phiên bản cũ. Toàn bộ phần này
 * KHÔNG tốn lượt AI.
 */
export function LectureNotesSection({
  documentId,
  mode,
  onSeek,
  currentTime,
  hasLectureNotes,
  className,
}: LectureNotesSectionProps) {
  const t = useTranslations('lectureNotes');
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canAuthor = hasPermission('library:author-lecture-notes');
  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{ id: string; version: number } | null>(null);

  const notesQuery = useQuery({
    queryKey: ['documents', 'lecture-notes', documentId],
    queryFn: () => documentsService.getLectureNotes(documentId),
    enabled: hasLectureNotes !== false,
    staleTime: QUERY_STALE_TIME.short,
  });

  const versionsQuery = useQuery({
    queryKey: ['documents', 'lecture-notes', 'versions', documentId],
    queryFn: () => documentsService.listLectureNoteVersions(documentId),
    enabled: historyOpen,
    staleTime: QUERY_STALE_TIME.short,
  });

  const restoreMutation = useMutation({
    mutationFn: (versionId: string) => documentsService.restoreLectureNoteVersion(documentId, versionId),
    onSuccess: () => {
      setPendingRestore(null);
      toast.success(t('restored'));
      void queryClient.invalidateQueries({ queryKey: ['documents', 'lecture-notes'] });
    },
    onError: () => toast.error(t('restoreFailed')),
  });

  const notes = notesQuery.data;
  const blocks = notes?.blocks ?? [];
  const stats = summarizeLectureNoteBlocks(blocks);
  const hasDraft = Boolean(notes?.draft) || (notes?.pendingChanges ?? 0) > 0;

  return (
    <Card className={cn(className)}>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <NotebookPen className="size-4 text-primary" aria-hidden="true" />
              {t('title')}
              {notes ? (
                <Badge variant="outline" className="font-normal">
                  {t('versionLabel', { version: notes.version })}
                </Badge>
              ) : null}
              {hasDraft ? (
                <Badge variant="outline" className="border-warning/50 bg-warning/15 font-normal text-warning-foreground">
                  {t('draftBadge')}
                </Badge>
              ) : null}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {t('subtitle')} ·{' '}
              {notes ? t('meta', { author: notes.updatedBy?.fullName ?? 'Giảng viên', time: formatRelative(notes.updatedAt) }) : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-success/40 bg-success/10 font-normal text-success">
              {t('freeBadge')}
            </Badge>
            {canAuthor && notes ? (
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setHistoryOpen(true)}>
                <History className="size-4" aria-hidden="true" />
                {t('history')}
              </Button>
            ) : null}
            {canAuthor && notes && !editing ? (
              <Button size="sm" className="gap-1.5" onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden="true" />
                {t('edit')}
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>

      <Separator />

      <CardContent className="pt-4">
        {notesQuery.isPending && hasLectureNotes !== false ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : blocks.length === 0 && !editing ? (
          <div className="space-y-2 rounded-xl border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">{t('empty')}</p>
            {canAuthor ? (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                {t('emptyAction')}
              </Button>
            ) : null}
          </div>
        ) : editing && notes ? (
          <LectureNotesEditor
            documentId={documentId}
            initialBlocks={notes.draft?.blocks ?? notes.blocks}
            currentTime={currentTime}
            mode={mode}
            onSeek={onSeek}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              void queryClient.invalidateQueries({ queryKey: ['documents', 'lecture-notes'] });
            }}
          />
        ) : (
          <div className="space-y-4">
            {stats.code > 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('stats', { total: stats.total, code: stats.code, timestamped: stats.withTimestamp })}
              </p>
            ) : null}
            <LectureNotesReader
              blocks={blocks}
              onSeek={onSeek}
              sourceDocumentId={documentId}
              sourceDocumentTitle={notes?.updatedBy?.fullName}
            />
          </div>
        )}
      </CardContent>

      {/* --------------------------- Lịch sử phiên bản --------------------------- */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('historyTitle')}</DialogTitle>
            <DialogDescription>{t('historyDescription')}</DialogDescription>
          </DialogHeader>
          {versionsQuery.isPending ? (
            <Skeleton className="h-24 w-full rounded-xl" />
          ) : (
            <ul className="space-y-2">
              {(versionsQuery.data ?? []).map((version) => (
                <li key={version.id} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium">
                        {t('versionLabel', { version: version.version })}
                        {version.isCurrent ? (
                          <Badge variant="secondary" className="ml-2 font-normal">
                            {t('current')}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {version.note || t('noNote')} · {version.createdBy.fullName} · {formatRelative(version.createdAt)}
                      </p>
                    </div>
                    {version.isCurrent ? null : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => setPendingRestore({ id: version.id, version: version.version })}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        {t('restore')}
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('versionBlocks', { count: version.blocks.length })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(open) => {
          if (!open) setPendingRestore(null);
        }}
        title={t('restoreTitle', { version: pendingRestore?.version ?? 0 })}
        description={t('restoreDescription')}
        confirmLabel={t('restore')}
        cancelLabel={t('cancel')}
        loading={restoreMutation.isPending}
        onConfirm={() => {
          if (pendingRestore) restoreMutation.mutate(pendingRestore.id);
        }}
      />
    </Card>
  );
}
