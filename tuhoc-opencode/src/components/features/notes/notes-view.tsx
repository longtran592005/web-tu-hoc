'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, ExternalLink, NotebookPen, Pin, PinOff, PlusCircle, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { coursesService, notesService } from '@/services';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import type { CreateNotePayload, Note, NoteFilters, NoteTargetType } from '@/types';

/**
 * **Ghi chú cá nhân** (mốc 6, mục 5.2):
 *  - CRUD đầy đủ (tạo/sửa/xoá qua ConfirmDialog), ghim ghi chú quan trọng;
 *  - lọc theo loại nguồn (pdf/video/code/flashcard...), môn học, thẻ, từ khoá;
 *  - ghi chú gắn nguồn hiển thị liên kết mở đúng vị trí (trang PDF/giây video).
 */

const NOTE_COLORS: Note['color'][] = ['yellow', 'green', 'blue', 'pink', 'violet'];

const COLOR_BG: Record<Note['color'], string> = {
  yellow: 'bg-warning/20 border-warning/40',
  green: 'bg-success/10 border-success/40',
  blue: 'bg-info/10 border-info/40',
  pink: 'bg-destructive/10 border-destructive/40',
  violet: 'bg-violet/10 border-violet/40',
};

const TARGET_LABEL_KEYS: Record<NoteTargetType, string> = {
  document: 'targets.document',
  video: 'targets.video',
  quiz: 'targets.quiz',
  code: 'targets.code',
  flashcard: 'targets.flashcard',
  general: 'targets.general',
};

export function NotesView() {
  const t = useTranslations('notes');
  const queryClient = useQueryClient();

  const [courseId, setCourseId] = useState<NoteFilters['courseId']>('all');
  const [targetType, setTargetType] = useState<NoteFilters['targetType']>('all');
  const { query: search, setQuery: setSearch, debouncedQuery: debouncedSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });
  const [editTarget, setEditTarget] = useState<Note | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const courses = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const list = useQuery({
    queryKey: ['notes', 'list', courseId, targetType, debouncedSearch],
    queryFn: () =>
      notesService.list({
        courseId,
        targetType,
        search: debouncedSearch || undefined,
        sortBy: 'recent',
      }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['notes'] });

  const togglePin = useMutation({
    mutationFn: (note: Note) => notesService.update(note.id, { pinned: !note.pinned }),
    onSuccess: (note) => {
      invalidate();
      toast.success(note.pinned ? t('pinned') : t('unpinned'), { description: note.title });
    },
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : t('actionFailed')),
  });

  const remove = useMutation({
    mutationFn: (noteId: string) => notesService.remove(noteId),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidate();
      toast.success(t('deleted'));
    },
    onError: (error: unknown) => {
      setDeleteTarget(null);
      toast.error(error instanceof Error ? error.message : t('actionFailed'));
    },
  });

  const notes = list.data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button className="gap-2" onClick={() => setCreateOpen(true)}>
            <PlusCircle className="size-4" aria-hidden="true" />
            {t('createCta')}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Select value={targetType ?? 'all'} onValueChange={(value) => setTargetType(value as NoteFilters['targetType'])}>
          <SelectTrigger className="w-44" aria-label={t('targetType')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allTargets')}</SelectItem>
            {(Object.keys(TARGET_LABEL_KEYS) as NoteTargetType[]).map((type) => (
              <SelectItem key={type} value={type}>{t(TARGET_LABEL_KEYS[type])}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={courseId ?? 'all'} onValueChange={setCourseId}>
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

        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-56"
          aria-label={t('searchPlaceholder')}
        />
      </div>

      {list.isLoading ? (
        <ListSkeleton rows={4} />
      ) : notes.length === 0 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('empty.title')} description={t('empty.description')} icon={<NotebookPen className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {notes.map((note) => (
            <Card key={note.id} className={cn('flex flex-col', COLOR_BG[note.color], note.pinned && 'ring-1 ring-primary/40')}>
              <CardContent className="flex flex-1 flex-col gap-2.5 py-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-normal">{t(TARGET_LABEL_KEYS[note.targetType])}</Badge>
                      {note.courseName ? <Badge variant="secondary" className="font-normal">{note.courseName}</Badge> : null}
                      {note.positionLabel ? (
                        <span className="text-[10px] text-muted-foreground">{note.positionLabel}</span>
                      ) : null}
                    </div>
                    <p className="pt-1 font-medium leading-snug">{note.title}</p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 shrink-0"
                    disabled={togglePin.isPending}
                    aria-label={note.pinned ? t('unpin') : t('pin')}
                    onClick={() => togglePin.mutate(note)}
                  >
                    {note.pinned ? <PinOff className="size-3.5" aria-hidden="true" /> : <Pin className="size-3.5" aria-hidden="true" />}
                  </Button>
                </div>

                <p className="line-clamp-4 whitespace-pre-line text-xs text-muted-foreground">{note.content}</p>

                {note.highlightedText ? (
                  <blockquote className="border-warning/50 border-l-2 pl-2 text-xs italic text-foreground/80">
                    “{note.highlightedText}”
                  </blockquote>
                ) : null}

                {note.targetId ? (
                  <Link
                    href={note.targetType === 'video' ? `/video/${note.targetId}${note.position ? `?t=${note.position}` : ''}` : `/documents/${note.targetId}`}
                    className="inline-flex items-center gap-1 self-start rounded-md border border-border px-2 py-0.5 text-[11px] text-primary underline-offset-2 hover:underline"
                  >
                    <ExternalLinkIcon />
                    {note.targetTitle ?? t('openSource')}
                  </Link>
                ) : null}

                <div className="flex flex-wrap gap-1.5">
                  {note.tags.map((tag) => (
                    <span key={tag} className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                  <span>{formatRelative(note.updatedAt)}</span>
                  <div className="flex items-center gap-1">
                    <EditLink note={note} onEdit={() => setEditTarget(note)} />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={t('delete')}
                      onClick={() => setDeleteTarget(note)}
                    >
                      <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Sửa ghi chú — key theo id để trạng thái form nạp lại đúng nội dung */}
      {editTarget ? (
        <EditNoteDialog
          key={editTarget.id}
          open={editTarget !== null}
          note={editTarget}
          onOpenChange={(open) => {
            if (!open) setEditTarget(null);
          }}
          onSaved={() => {
            setEditTarget(null);
            invalidate();
            toast.success(t('saved'));
          }}
        />
      ) : null}

      <CreateNoteDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        courses={(courses.data ?? []).map((course) => ({ id: course.id, name: course.name }))}
        defaultType={targetType && targetType !== 'all' ? targetType : 'general'}
        defaultCourseId={typeof courseId === 'string' && courseId !== 'all' ? courseId : undefined}
        onCreated={() => {
          setCreateOpen(false);
          invalidate();
          toast.success(t('created'));
        }}
      />

      {/* Xoá ghi chú — qua ConfirmDialog thật */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('deleteConfirm.title')}
        description={t('deleteConfirm.description', { title: deleteTarget?.title ?? '' })}
        confirmLabel={t('deleteConfirm.confirm')}
        cancelLabel={t('deleteConfirm.cancel')}
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}

function EditLink({ note, onEdit }: { note: Note; onEdit: () => void }) {
  void note;
  return (
    <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-[11px]" onClick={onEdit}>
      <NotebookPen className="size-3" aria-hidden="true" />
    </Button>
  );
}

function ExternalLinkIcon() {
  return <ExternalLink className="size-3" aria-hidden="true" />;
}

/** Dùng chung form tạo/sửa */
function NoteFormFields({
  title,
  setTitle,
  content,
  setContent,
  courseId,
  setCourseId,
  courses,
  tags,
  setTags,
  color,
  setColor,
  type,
}: {
  title: string;
  setTitle: (value: string) => void;
  content: string;
  setContent: (value: string) => void;
  courseId: string;
  setCourseId: (value: string) => void;
  courses: Array<{ id: string; name: string }>;
  tags: string;
  setTags: (value: string) => void;
  color: Note['color'];
  setColor: (value: Note['color']) => void;
  type: Note['targetType'];
}) {
  const t = useTranslations('notes.form');
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="note-title">{t('titleLabel')}</Label>
        <Input id="note-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder={t('titlePlaceholder')} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="note-content">{t('contentLabel')}</Label>
        <Textarea id="note-content" value={content} onChange={(event) => setContent(event.target.value)} rows={5} maxLength={8000} placeholder={t('contentPlaceholder')} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="note-course">{t('courseLabel')}</Label>
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger id="note-course"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t('noCourse')}</SelectItem>
              {courses.map((course) => (
                <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>{t('colorLabel')}</Label>
          <div className="flex items-center gap-1.5 pt-1" role="radiogroup" aria-label={t('colorLabel')}>
            {NOTE_COLORS.map((item) => (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={color === item}
                className={cn('size-6 rounded-full border-2 outline-none focus-visible:ring-2 focus-visible:ring-ring', COLOR_BG[item], color === item && 'ring-2 ring-ring')}
                onClick={() => setColor(item)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="note-tags">{t('tagsLabel')}</Label>
        <Input id="note-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder={t('tagsPlaceholder')} />
      </div>
      <p className="text-xs text-muted-foreground">{t('typeHint', { type })}</p>
    </div>
  );
}

function CreateNoteDialog({
  open,
  onOpenChange,
  courses,
  defaultType,
  defaultCourseId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: Array<{ id: string; name: string }>;
  defaultType: NoteTargetType;
  defaultCourseId?: string;
  onCreated: () => void;
}) {
  const t = useTranslations('notes.create');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [courseId, setCourseId] = useState(defaultCourseId ?? 'none');
  const [tags, setTags] = useState('');
  const [color, setColor] = useState<Note['color']>('yellow');

  const create = useMutation({
    mutationFn: () =>
      notesService.create({
        title: title.trim(),
        content: content.trim(),
        targetType: defaultType,
        courseId: courseId === 'none' ? undefined : courseId,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 6),
        color,
      }),
    onSuccess: () => {
      onOpenChange(false);
      onCreated();
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : t('failed'));
    },
  });

  const canSubmit = title.trim().length >= 3 && content.trim().length >= 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <NoteFormFields
          title={title}
          setTitle={setTitle}
          content={content}
          setContent={setContent}
          courseId={courseId}
          setCourseId={setCourseId}
          courses={courses}
          tags={tags}
          setTags={setTags}
          color={color}
          setColor={setColor}
          type={defaultType}
        />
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

function EditNoteDialog({
  open,
  note,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  note: Note | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations('notes.edit');
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [courseId, setCourseId] = useState(note?.courseId ?? 'none');
  const [tags, setTags] = useState((note?.tags ?? []).join(', '));
  const [color, setColor] = useState<Note['color']>(note?.color ?? 'yellow');

  const courses = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
    enabled: open,
  });

  const update = useMutation({
    mutationFn: () =>
      notesService.update(note!.id, {
        title: title.trim(),
        content: content.trim(),
        courseId: courseId === 'none' ? undefined : courseId,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 6),
        color,
      }),
    onSuccess: () => {
      onOpenChange(false);
      onSaved();
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : t('failed'));
    },
  });

  const canSubmit = title.trim().length >= 3 && content.trim().length >= 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <NoteFormFields
          title={title}
          setTitle={setTitle}
          content={content}
          setContent={setContent}
          courseId={courseId}
          setCourseId={setCourseId}
          courses={(courses.data ?? []).map((course) => ({ id: course.id, name: course.name }))}
          tags={tags}
          setTags={setTags}
          color={color}
          setColor={setColor}
          type={note?.targetType ?? 'general'}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button disabled={!canSubmit || update.isPending} onClick={() => update.mutate()}>
            {update.isPending ? t('submitting') : t('submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
