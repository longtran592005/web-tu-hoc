'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Code2,
  GripVertical,
  Image as ImageIcon,
  Info,
  Plus,
  Save,
  Send,
  Table2,
  Trash2,
  Type,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  LECTURE_NOTE_BLOCK_TYPES,
  LECTURE_NOTE_CALLOUT_TONES,
  LECTURE_NOTE_LANGUAGE_OPTIONS,
  createLectureNoteBlock,
  lectureNoteBlockLabel,
  moveLectureNoteBlock,
  removeLectureNoteBlock,
  sanitizeLectureNoteBlocks,
  updateLectureNoteBlock,
} from '@/lib/lecture-notes';
import { cn } from '@/lib/utils';
import { documentsService } from '@/services';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { LectureNotesReader } from './lecture-notes-reader';
import type { LectureNoteBlock, LectureNoteBlockType, LectureNoteCalloutTone, LectureNoteLanguage } from '@/types';

const BLOCK_ICON: Record<LectureNoteBlockType, typeof Type> = {
  markdown: Type,
  code: Code2,
  image: ImageIcon,
  table: Table2,
  callout: Info,
};

export interface LectureNotesEditorProps {
  documentId: string;
  initialBlocks: LectureNoteBlock[];
  /** Mốc thời gian hiện tại của video để gắn nhanh vào block mới */
  currentTime?: number;
  mode: 'video' | 'document';
  onSeek?: (seconds: number) => void;
  onCancel: () => void;
  onSaved: () => void;
}

/**
 * Trình soạn "Nội dung bài giảng" (Bổ sung B) dành cho giảng viên/quản trị.
 *
 * - Sửa tại chỗ, kéo-thả sắp xếp block (dnd-kit);
 * - Tự động lưu nháp sau 2 giây ngừng gõ (server là nguồn sự thật duy nhất);
 * - "Xuất bản" tạo phiên bản mới trong lịch sử phiên bản.
 */
export function LectureNotesEditor({
  documentId,
  initialBlocks,
  currentTime,
  mode,
  onSeek,
  onCancel,
  onSaved,
}: LectureNotesEditorProps) {
  const t = useTranslations('lectureNotes.editor');
  const [blocks, setBlocks] = useState<LectureNoteBlock[]>(initialBlocks);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const dirtyRef = useRef(false);
  const blocksRef = useRef(blocks);
  const changeVersionRef = useRef(0);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /**
   * Tự động lưu nháp sau 2 giây ngừng thao tác. Server là nguồn sự thật duy nhất:
   * không đọc/ghi localStorage và không dựng lại nội dung từ trình duyệt.
   */
  useEffect(() => {
    if (!dirtyRef.current) return;
    const version = changeVersionRef.current;
    const timer = window.setTimeout(async () => {
      const payload = sanitizeLectureNoteBlocks(blocks);
      setSavingDraft(true);
      try {
        await documentsService.saveLectureNotes(documentId, { blocks: payload, note: t('autoSaveNote') });
        /* Chỉ đánh dấu “đã lưu” nếu không có thay đổi mới trong lúc chờ mạng. */
        if (changeVersionRef.current === version) {
          dirtyRef.current = false;
          setDraftSavedAt(new Date().toISOString());
        }
      } catch {
        dirtyRef.current = true;
        toast.error(t('draftFailed'));
      } finally {
        setSavingDraft(false);
      }
    }, 2_000);
    return () => window.clearTimeout(timer);
  }, [blocks, documentId, t]);

  /**
   * F5 / đóng tab / chuyển trang: gửi nốt bản nháp đang chờ bằng `keepalive`.
   * `fetch` thường bị huỷ khi trang bị đóng; `keepalive` cho phép trình duyệt
   * hoàn tất yêu cầu ngắn (giới hạn ~64 KB của trình duyệt).
   */
  useEffect(() => {
    const flush = () => {
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      const payload = sanitizeLectureNoteBlocks(blocksRef.current);
      void documentsService
        .saveLectureNotes(documentId, { blocks: payload, note: t('autoSaveNote') }, { keepalive: true })
        .then(() => {
          setDraftSavedAt(new Date().toISOString());
        })
        .catch(() => {
          dirtyRef.current = true;
        });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flush();
    };
  }, [documentId, t]);

  const update = (patch: Partial<LectureNoteBlock> | Record<string, unknown>, id: string) => {
    dirtyRef.current = true;
    changeVersionRef.current += 1;
    setBlocks((previous) => updateLectureNoteBlock(previous, id, patch as never));
  };

  const addBlock = (type: LectureNoteBlockType) => {
    dirtyRef.current = true;
    const block = createLectureNoteBlock(type);
    if (type === 'code' && mode === 'video' && typeof currentTime === 'number') {
      block.videoTimestamp = Math.floor(currentTime);
    }
    setBlocks((previous) => [...previous, block]);
  };

  const removeBlock = (id: string) => {
    dirtyRef.current = true;
    setBlocks((previous) => removeLectureNoteBlock(previous, id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = blocks.findIndex((block) => block.id === active.id);
    const to = blocks.findIndex((block) => block.id === over.id);
    if (from < 0 || to < 0) return;
    dirtyRef.current = true;
    setBlocks((previous) => moveLectureNoteBlock(previous, from, to));
  };

  const publish = async () => {
    setPublishing(true);
    try {
      const payload = sanitizeLectureNoteBlocks(blocks);
      await documentsService.publishLectureNotes(documentId, { blocks: payload, note: t('publishNote') });
      toast.success(t('published'));
      onSaved();
    } catch {
      toast.error(t('publishFailed'));
    } finally {
      setPublishing(false);
    }
  };

  const previewBlocks = useMemo(() => sanitizeLectureNoteBlocks(blocks), [blocks]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1 font-normal">
            {t('editingBadge')}
          </Badge>
          {savingDraft ? (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Save className="size-3.5 animate-pulse" aria-hidden="true" />
              {t('savingDraft')}
            </span>
          ) : draftSavedAt ? (
            <span className="text-xs text-muted-foreground">
              {t('draftSavedAt', { time: new Date(draftSavedAt).toLocaleTimeString('vi-VN') })}
            </span>
          ) : null}
          <span className="text-xs text-muted-foreground">{t('blockCount', { count: blocks.length })}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowPreview((previous) => !previous)}>
            {showPreview ? t('hidePreview') : t('showPreview')}
          </Button>
          <Button variant="outline" size="sm" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button size="sm" className="gap-1.5" onClick={publish} disabled={publishing}>
            <Send className="size-4" aria-hidden="true" />
            {publishing ? t('publishing') : t('publish')}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {LECTURE_NOTE_BLOCK_TYPES.map((type) => {
          const Icon = BLOCK_ICON[type];
          return (
            <Button key={type} variant="outline" size="sm" className="gap-1.5" onClick={() => addBlock(type)}>
              <Plus className="size-3.5" aria-hidden="true" />
              <Icon className="size-3.5" aria-hidden="true" />
              {t(`add.${type}`)}
            </Button>
          );
        })}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-3">
            {blocks.map((block) => (
              <SortableBlock
                key={block.id}
                id={block.id}
                type={block.type}
                label={lectureNoteBlockLabel(block)}
                onRemove={() => removeBlock(block.id)}
              >
                <BlockForm block={block} onChange={update} mode={mode} currentTime={currentTime} />
              </SortableBlock>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {blocks.length === 0 ? <p className="text-sm text-muted-foreground">{t('emptyHint')}</p> : null}

      {showPreview ? (
        <div className="space-y-2 rounded-xl border border-dashed border-border p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('previewTitle')}</p>
          <LectureNotesReader blocks={previewBlocks} onSeek={onSeek} />
        </div>
      ) : null}
    </div>
  );
}

/** Vỏ bọc kéo-thả cho mỗi block */
function SortableBlock({
  id,
  type,
  label,
  onRemove,
  children,
}: {
  id: string;
  type: LectureNoteBlockType;
  label: string;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('lectureNotes.editor');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const Icon = BLOCK_ICON[type];

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('rounded-xl border border-border bg-card p-3', isDragging && 'opacity-70 shadow-lg')}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab rounded-md p-1 text-muted-foreground hover:bg-accent"
          aria-label={t('dragHandle')}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">{label}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 text-destructive" aria-label={t('removeBlock')} onClick={onRemove}>
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('removeBlock')}</TooltipContent>
        </Tooltip>
      </div>
      {children}
    </div>
  );
}

/** Biểu mẫu theo loại block */
function BlockForm({
  block,
  onChange,
  mode,
  currentTime,
}: {
  block: LectureNoteBlock;
  onChange: (patch: Record<string, unknown>, id: string) => void;
  mode: 'video' | 'document';
  currentTime?: number;
}) {
  const t = useTranslations('lectureNotes.editor');
  const tCallout = useTranslations('lectureNotes.callout');

  const timestampField = (value: number | null | undefined) => (
    <div className="flex items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor={`ts-${block.id}`} className="text-xs">
          {t('fields.timestamp')}
        </Label>
        <Input
          id={`ts-${block.id}`}
          type="number"
          min={0}
          value={value ?? ''}
          placeholder="0"
          className="h-9 w-28"
          onChange={(event) =>
            onChange({ videoTimestamp: event.target.value === '' ? null : Math.max(0, Number(event.target.value)) }, block.id)
          }
        />
      </div>
      {mode === 'video' && typeof currentTime === 'number' ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange({ videoTimestamp: Math.floor(currentTime) }, block.id)}
        >
          {t('useCurrentTime')}
        </Button>
      ) : null}
    </div>
  );

  if (block.type === 'markdown') {
    return (
      <div className="space-y-2">
        <Textarea
          value={block.markdown}
          onChange={(event) => onChange({ markdown: event.target.value }, block.id)}
          rows={4}
          placeholder={t('placeholders.markdown')}
          aria-label={t('placeholders.markdown')}
        />
        {timestampField(block.videoTimestamp)}
      </div>
    );
  }

  if (block.type === 'code') {
    return (
      <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label className="text-xs">{t('fields.language')}</Label>
            <Select value={block.language} onValueChange={(value) => onChange({ language: value as LectureNoteLanguage }, block.id)}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LECTURE_NOTE_LANGUAGE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`file-${block.id}`} className="text-xs">
              {t('fields.fileName')}
            </Label>
            <Input
              id={`file-${block.id}`}
              value={block.fileName ?? ''}
              placeholder="linked_list.c"
              className="h-9"
              onChange={(event) => onChange({ fileName: event.target.value }, block.id)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`hl-${block.id}`} className="text-xs">
              {t('fields.highlightLines')}
            </Label>
            <Input
              id={`hl-${block.id}`}
              value={(block.highlightLines ?? []).join(', ')}
              placeholder="5, 9-11"
              className="h-9"
              onChange={(event) =>
                onChange({ highlightLines: parseHighlightLines(event.target.value) }, block.id)
              }
            />
          </div>
        </div>
        <Textarea
          value={block.code}
          onChange={(event) => onChange({ code: event.target.value }, block.id)}
          rows={8}
          spellCheck={false}
          className="font-mono text-xs"
          placeholder={t('placeholders.code')}
          aria-label={t('placeholders.code')}
        />
        <div className="flex flex-wrap items-end justify-between gap-3">
          {timestampField(block.videoTimestamp)}
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <Switch checked={block.runnable ?? false} onCheckedChange={(value) => onChange({ runnable: value }, block.id)} />
            {t('fields.runnable')}
          </label>
        </div>
      </div>
    );
  }

  if (block.type === 'image') {
    return (
      <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`url-${block.id}`} className="text-xs">
              {t('fields.imageUrl')}
            </Label>
            <Input
              id={`url-${block.id}`}
              value={block.url}
              placeholder="https://..."
              className="h-9"
              onChange={(event) => onChange({ url: event.target.value }, block.id)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`cap-${block.id}`} className="text-xs">
              {t('fields.caption')}
            </Label>
            <Input
              id={`cap-${block.id}`}
              value={block.caption ?? ''}
              className="h-9"
              onChange={(event) => onChange({ caption: event.target.value }, block.id)}
            />
          </div>
        </div>
        {timestampField(block.videoTimestamp)}
      </div>
    );
  }

  if (block.type === 'table') {
    return (
      <div className="space-y-2">
        <div className="space-y-1">
          <Label htmlFor={`tcap-${block.id}`} className="text-xs">
            {t('fields.caption')}
          </Label>
          <Input
            id={`tcap-${block.id}`}
            value={block.caption ?? ''}
            className="h-9"
            onChange={(event) => onChange({ caption: event.target.value }, block.id)}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {block.headers.map((header, index) => (
                  <th key={index} className="border border-border p-1">
                    <Input
                      value={header}
                      aria-label={t('fields.tableHeader', { index: index + 1 })}
                      className="h-8 min-w-24"
                      onChange={(event) =>
                        onChange(
                          { headers: block.headers.map((item, position) => (position === index ? event.target.value : item)) },
                          block.id,
                        )
                      }
                    />
                  </th>
                ))}
                <th className="border border-border p-1">
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={t('fields.addColumn')}
                      onClick={() =>
                        onChange(
                          {
                            headers: [...block.headers, t('fields.newColumn')],
                            rows: block.rows.map((row) => [...row, '']),
                          },
                          block.id,
                        )
                      }
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      aria-label={t('fields.removeColumn')}
                      disabled={block.headers.length <= 1}
                      onClick={() =>
                        onChange(
                          {
                            headers: block.headers.slice(0, -1),
                            rows: block.rows.map((row) => row.slice(0, -1)),
                          },
                          block.id,
                        )
                      }
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="border border-border p-1">
                      <Input
                        value={cell}
                        aria-label={t('fields.tableCell', { row: rowIndex + 1, column: cellIndex + 1 })}
                        className="h-8 min-w-24"
                        onChange={(event) =>
                          onChange(
                            {
                              rows: block.rows.map((item, position) =>
                                position === rowIndex
                                  ? item.map((value, column) => (column === cellIndex ? event.target.value : value))
                                  : item,
                              ),
                            },
                            block.id,
                          )
                        }
                      />
                    </td>
                  ))}
                  <td className="border border-border p-1 text-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      aria-label={t('fields.removeRow')}
                      onClick={() => onChange({ rows: block.rows.filter((_, position) => position !== rowIndex) }, block.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() =>
            onChange({ rows: [...block.rows, block.headers.map(() => '')] }, block.id)
          }
        >
          <Plus className="size-3.5" aria-hidden="true" />
          {t('fields.addRow')}
        </Button>
        {timestampField(block.videoTimestamp)}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">{t('fields.calloutTone')}</Label>
          <Select value={block.tone} onValueChange={(value) => onChange({ tone: value as LectureNoteCalloutTone }, block.id)}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LECTURE_NOTE_CALLOUT_TONES.map((tone) => (
                <SelectItem key={tone} value={tone}>
                  {tCallout(tone)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`ct-${block.id}`} className="text-xs">
            {t('fields.calloutTitle')}
          </Label>
          <Input
            id={`ct-${block.id}`}
            value={block.title ?? ''}
            className="h-9"
            onChange={(event) => onChange({ title: event.target.value }, block.id)}
          />
        </div>
      </div>
      <Textarea
        value={block.markdown}
        onChange={(event) => onChange({ markdown: event.target.value }, block.id)}
        rows={3}
        placeholder={t('placeholders.callout')}
        aria-label={t('placeholders.callout')}
      />
      {timestampField(block.videoTimestamp)}
    </div>
  );
}

/** "5, 9-11" → [5, 9, 10, 11] */
function parseHighlightLines(value: string): number[] {
  return value
    .split(',')
    .flatMap((part) => {
      const trimmed = part.trim();
      if (!trimmed) return [];
      const range = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const start = Number(range[1]);
        const end = Number(range[2]);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];
        return Array.from({ length: Math.min(end - start + 1, 60) }, (_, index) => start + index);
      }
      const single = Number(trimmed);
      return Number.isFinite(single) && single > 0 ? [single] : [];
    })
    .slice(0, 60);
}
