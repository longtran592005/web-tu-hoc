'use client';

import { useEffect, useState } from 'react';
import { BookmarkPlus, Clock, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { formatDurationShort, formatTimecode } from '@/lib/format';
import { studyService } from '@/services';
import type { VideoLibraryEntry } from '@/services';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { VideoBookmark } from '@/types';

export interface BookmarkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Điểm ghi nhớ đang sửa; bỏ trống để tạo mới */
  bookmark?: VideoBookmark | null;
  videoId: string;
  durationSeconds: number;
  /** Thời điểm hiện tại của video (giây) — điền sẵn vào ô thời gian */
  currentTime: number;
  /** Cho phép chọn video khác (dùng khi tạo từ trang Ghi nhớ) */
  videoOptions?: VideoLibraryEntry[];
  onSaved: (bookmark: VideoBookmark) => void;
  onDeleted?: () => void;
}

/**
 * Hộp thoại tạo/sửa điểm ghi nhớ (Bổ sung C).
 *
 * Ô "thời điểm" luôn chỉnh sửa được và được điền sẵn bằng thời gian hiện tại của
 * video: người học có thể sửa lại chính xác tới từng giây, và nhờ vậy luồng kiểm
 * thử tự động không phụ thuộc vào việc video có thực sự phát hay không.
 */
export function BookmarkDialog({
  open,
  onOpenChange,
  bookmark,
  videoId,
  durationSeconds,
  currentTime,
  videoOptions,
  onSaved,
  onDeleted,
}: BookmarkDialogProps) {
  const t = useTranslations('video.bookmarks');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [targetVideo, setTargetVideo] = useState(videoId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLabel(bookmark?.label ?? '');
    setNote(bookmark?.note ?? '');
    setSeconds(Math.max(0, Math.floor(bookmark?.timeSeconds ?? currentTime)));
    setTargetVideo(bookmark?.videoId ?? videoId);
    setError(null);
  }, [open, bookmark, currentTime, videoId]);

  const submit = async () => {
    if (!label.trim()) {
      setError(t('labelRequired'));
      return;
    }
    setSaving(true);
    try {
      if (bookmark) {
        const updated = await studyService.updateBookmark(bookmark.id, {
          label: label.trim(),
          note: note.trim() || undefined,
          timeSeconds: seconds,
        });
        toast.success(t('updated'));
        onSaved(updated);
      } else {
        const created = await studyService.createBookmark({
          videoId: targetVideo,
          timeSeconds: seconds,
          label: label.trim(),
          note: note.trim() || undefined,
        });
        toast.success(t('created', { time: formatTimecode(seconds) }));
        onSaved(created);
      }
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{bookmark ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {videoOptions && videoOptions.length > 1 && !bookmark ? (
            <div className="space-y-1.5">
              <Label htmlFor="bookmark-video">{t('videoLabel')}</Label>
              <Select value={targetVideo} onValueChange={setTargetVideo}>
                <SelectTrigger id="bookmark-video">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {videoOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title} · {formatDurationShort(item.durationSeconds)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bookmark-label">{t('labelField')}</Label>
              <Input
                id="bookmark-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t('labelPlaceholder')}
                maxLength={120}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bookmark-time">{t('timeField')}</Label>
              <Input
                id="bookmark-time"
                type="number"
                min={0}
                max={durationSeconds || undefined}
                step={1}
                value={seconds}
                onChange={(event) => setSeconds(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
              />
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Clock className="size-3" aria-hidden="true" />
                {formatTimecode(seconds)}
                {durationSeconds ? ` / ${formatTimecode(durationSeconds)}` : ''}
              </p>
            </div>

            <div className="flex items-end">
              <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setSeconds(Math.max(0, Math.floor(currentTime)))}>
                {t('useCurrentTime')}
              </Button>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bookmark-note">{t('noteField')}</Label>
              <Textarea
                id="bookmark-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                placeholder={t('notePlaceholder')}
              />
            </div>
          </div>

          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {bookmark && onDeleted ? (
            <Button
              type="button"
              variant="ghost"
              className="gap-1.5 text-destructive"
              onClick={async () => {
                await studyService.removeBookmark(bookmark.id);
                toast.success(t('deleted'));
                onDeleted();
                onOpenChange(false);
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {t('delete')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="button" className="gap-1.5" onClick={submit} disabled={saving}>
              <BookmarkPlus className="size-4" aria-hidden="true" />
              {bookmark ? t('save') : t('create')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
