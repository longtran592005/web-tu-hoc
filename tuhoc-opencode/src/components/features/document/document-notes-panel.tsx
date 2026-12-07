'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquarePlus, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { documentsService } from '@/services';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import { Textarea } from '@/components/ui/textarea';
import type { DocumentNote } from '@/types';

const COLOR_CLASS: Record<DocumentNote['color'], string> = {
  yellow: 'border-l-4 border-l-amber-400',
  green: 'border-l-4 border-l-emerald-400',
  blue: 'border-l-4 border-l-sky-400',
  pink: 'border-l-4 border-l-pink-400',
};

const COLORS: DocumentNote['color'][] = ['yellow', 'green', 'blue', 'pink'];

export interface DocumentNotesPanelProps {
  documentId: string;
  /** Trang đang xem, dùng làm trang mặc định cho ghi chú mới */
  currentPage: number;
  /** Đoạn văn bản người dùng vừa bôi đen */
  pendingHighlight?: { text: string; pageNumber: number } | null;
  onClearPendingHighlight?: () => void;
  onJumpToPage?: (page: number) => void;
}

/**
 * Tab "Ghi chú" của trình đọc tài liệu: ghi chú theo trang, có neo theo đoạn văn
 * bản bôi đen, sửa ngay tại chỗ và xoá có xác nhận.
 */
export function DocumentNotesPanel({
  documentId,
  currentPage,
  pendingHighlight,
  onClearPendingHighlight,
  onJumpToPage,
}: DocumentNotesPanelProps) {
  const t = useTranslations('documents.notes');
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [color, setColor] = useState<DocumentNote['color']>('yellow');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [pendingDelete, setPendingDelete] = useState<DocumentNote | null>(null);

  const notesQuery = useQuery({
    queryKey: ['documents', 'notes', documentId],
    queryFn: () => documentsService.listNotes(documentId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['documents', 'notes', documentId] });

  const createMutation = useMutation({
    mutationFn: (payload: { content: string; pageNumber: number; color: DocumentNote['color']; highlightedText?: string }) =>
      documentsService.createNote(documentId, payload),
    onSuccess: () => {
      setDraft('');
      setColor('yellow');
      onClearPendingHighlight?.();
      toast.success(t('created'));
      void invalidate();
    },
    onError: () => toast.error(t('failed')),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { noteId: string; content: string }) =>
      documentsService.updateNote(payload.noteId, { content: payload.content }),
    onSuccess: () => {
      setEditingId(null);
      toast.success(t('updated'));
      void invalidate();
    },
    onError: () => toast.error(t('failed')),
  });

  const deleteMutation = useMutation({
    mutationFn: (noteId: string) => documentsService.removeNote(noteId),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success(t('deleted'));
      void invalidate();
    },
    onError: () => toast.error(t('failed')),
  });

  const notes = notesQuery.data ?? [];
  const highlight = pendingHighlight?.text;

  const submit = () => {
    const content = draft.trim();
    if (!content) return;
    createMutation.mutate({
      content,
      pageNumber: pendingHighlight?.pageNumber ?? currentPage,
      color,
      highlightedText: highlight,
    });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-xl border border-border p-3">
        {highlight ? (
          <p className="rounded-lg bg-muted px-2 py-1.5 text-xs italic text-muted-foreground">“{highlight}”</p>
        ) : null}
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={3}
          placeholder={t('placeholder', { page: pendingHighlight?.pageNumber ?? currentPage })}
          aria-label={t('placeholder', { page: pendingHighlight?.pageNumber ?? currentPage })}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label={t('colorLabel')}>
            {COLORS.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={color === value}
                aria-label={t(`colors.${value}`)}
                onClick={() => setColor(value)}
                className={cn(
                  'size-5 rounded-full border',
                  value === 'yellow' && 'bg-amber-300',
                  value === 'green' && 'bg-emerald-300',
                  value === 'blue' && 'bg-sky-300',
                  value === 'pink' && 'bg-pink-300',
                  color === value ? 'ring-2 ring-primary ring-offset-1' : 'opacity-70',
                )}
              />
            ))}
          </div>
          <Button size="sm" className="gap-1.5" onClick={submit} disabled={!draft.trim() || createMutation.isPending}>
            <MessageSquarePlus className="size-4" aria-hidden="true" />
            {t('add')}
          </Button>
        </div>
      </div>

      {notesQuery.isPending ? (
        <ListSkeleton rows={3} />
      ) : notes.length === 0 ? (
        <EmptyState icon={<NotebookPen className="size-6" />} title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li key={note.id} className={cn('rounded-lg border border-border bg-card p-2.5', COLOR_CLASS[note.color])}>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToPage?.(note.pageNumber)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('pageChip', { page: note.pageNumber })}
                </button>
                <span className="text-[11px] text-muted-foreground">{formatRelative(note.createdAt)}</span>
              </div>

              {note.highlightedText ? (
                <p className="mt-1 border-l-2 border-border pl-2 text-[11px] italic text-muted-foreground">
                  “{note.highlightedText}”
                </p>
              ) : null}

              {editingId === note.id ? (
                <div className="mt-1.5 space-y-1.5">
                  <Textarea
                    value={editingContent}
                    onChange={(event) => setEditingContent(event.target.value)}
                    rows={2}
                    aria-label={t('editLabel')}
                  />
                  <div className="flex justify-end gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                      {t('cancel')}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => updateMutation.mutate({ noteId: note.id, content: editingContent.trim() })}
                      disabled={!editingContent.trim() || updateMutation.isPending}
                    >
                      {t('save')}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-sm whitespace-pre-wrap">{note.content}</p>
              )}

              {editingId === note.id ? null : (
                <div className="mt-1 flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t('edit')}
                    onClick={() => {
                      setEditingId(note.id);
                      setEditingContent(note.content);
                    }}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-destructive"
                    aria-label={t('delete')}
                    onClick={() => setPendingDelete(note)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t('deleteTitle')}
        description={t('deleteDescription')}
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
