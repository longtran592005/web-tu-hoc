'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Eye, FileText, Loader2, Paperclip, Pencil, Send, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ESSAY } from '@/lib/constants';
import { essaysService } from '@/services';
import { useDebouncedEffect } from '@/hooks/use-debounced-effect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { MarkdownContent } from '@/components/common/markdown-content';
import { EssayPrecheckPanel } from './essay-precheck-panel';
import type { Essay, EssayAttachment, EssayPrecheckResult, EssaySubmission } from '@/types';

export interface EssayComposerProps {
  assignment: Essay;
  submissionCount: number;
  latestSubmission: EssaySubmission | null;
  onSubmitted: (submission: EssaySubmission) => void;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/**
 * Trình soạn **bài tự luận** (mốc 5, mục 5).
 *
 * - Markdown + xem trước, đếm từ, giới hạn độ dài, **tự lưu bản nháp**.
 * - Tệp đính kèm `.pdf`/`.docx` có kiểm tra loại và kích thước (mục 8 — bảo mật).
 * - Tự kiểm tra **miễn phí** ngay trong khung soạn; phản hồi AI nằm ở khung riêng và
 *   luôn nói rõ tốn 1 lượt.
 */
export function EssayComposer({ assignment, submissionCount, latestSubmission, onSubmitted }: EssayComposerProps) {
  const t = useTranslations('essays.composer');
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<EssayAttachment[]>([]);
  const [preview, setPreview] = useState(false);
  const [precheck, setPrecheck] = useState<EssayPrecheckResult | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const wordCount = useMemo(() => countWords(content), [content]);
  const overHardLimit = wordCount > ESSAY.hardWordLimit;
  const underMin = wordCount > 0 && wordCount < assignment.wordLimitMin;
  const overMax = wordCount > assignment.wordLimitMax;
  const reopened = Boolean(latestSubmission?.reopened);
  const canSubmit =
    content.trim().length > 0 &&
    !overHardLimit &&
    assignment.status === 'open' &&
    (submissionCount < assignment.maxSubmissions || reopened);

  /* -------------------------------- Nạp nháp -------------------------------- */
  useEffect(() => {
    let cancelled = false;
    void essaysService
      .getDraft(assignment.id)
      .then((draft) => {
        if (cancelled) return;
        if (draft) {
          setContent(draft.content);
          setSavedAt(draft.updatedAt);
          return essaysService.listAttachments(draft.attachmentIds);
        }
        /* Không có nháp: mở lại bản nộp gần nhất để nộp lại (nếu còn lượt) */
        if (latestSubmission && (submissionCount < assignment.maxSubmissions || latestSubmission.reopened)) {
          setContent(latestSubmission.content);
          return latestSubmission.attachments;
        }
        return [];
      })
      .then((list) => {
        if (cancelled) return;
        setAttachments(list ?? []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignment.id]);

  /* ------------------------------ Tự lưu nháp ------------------------------ */
  const attachmentIds = useMemo(() => attachments.map((item) => item.id), [attachments]);
  useDebouncedEffect(
    () => {
      if (!loaded) return;
      void essaysService
        .saveDraft({ assignmentId: assignment.id, content, attachmentIds })
        .then((draft) => setSavedAt(draft.updatedAt));
    },
    [content, attachmentIds.join(','), loaded],
    ESSAY.autosaveMs,
    { enabled: loaded },
  );

  const precheckMutation = useMutation({
    mutationFn: () => essaysService.precheck(assignment.id, content),
    onSuccess: (result) => setPrecheck(result),
    onError: () => toast.error(t('precheckFailed')),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      essaysService.submit({
        assignmentId: assignment.id,
        content,
        attachmentIds,
        /* Phản hồi AI là hành động riêng (tốn 1 lượt) ở khung bên cạnh */
        requestAiFeedback: false,
      }),
    onSuccess: (submission) => {
      toast.success(t('submitSuccess', { version: submission.version }));
      setSavedAt(null);
      onSubmitted(submission);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t('submitFailed')),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: { name: string; sizeKb: number }) => essaysService.uploadAttachment(assignment.id, file),
    onSuccess: (attachment) => {
      setAttachments((previous) => [...previous, attachment]);
      toast.success(t('attachmentAdded', { name: attachment.name }));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t('attachmentFailed')),
  });

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      const accepted: string[] = [...(ESSAY.attachmentExtensions as readonly string[])];
      Array.from(files).forEach((file) => {
        const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
        if (!accepted.includes(extension)) {
          toast.error(t('attachmentTypeError', { types: accepted.join(', ') }));
          return;
        }
        if (file.size > ESSAY.maxAttachmentMb * 1024 * 1024) {
          toast.error(t('attachmentSizeError', { mb: ESSAY.maxAttachmentMb }));
          return;
        }
        uploadMutation.mutate({ name: file.name, sizeKb: Math.max(1, Math.round(file.size / 1024)) });
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [t, uploadMutation],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={preview ? 'outline' : 'default'}
            aria-pressed={!preview}
            onClick={() => setPreview(false)}
          >
            <Pencil className="size-4" aria-hidden="true" />
            {t('write')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={preview ? 'default' : 'outline'}
            aria-pressed={preview}
            onClick={() => setPreview(true)}
          >
            <Eye className="size-4" aria-hidden="true" />
            {t('preview')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge
            variant="outline"
            className={
              overHardLimit
                ? 'border-destructive/40 bg-destructive/10 font-normal text-destructive'
                : underMin || overMax
                  ? 'border-warning/50 bg-warning/15 font-normal text-warning-foreground'
                  : 'font-normal'
            }
          >
            {t('wordCount', { count: wordCount, min: assignment.wordLimitMin, max: assignment.wordLimitMax })}
          </Badge>
          <span className="text-muted-foreground" aria-live="polite">
            {savedAt ? t('draftSaved', { time: savedAt.slice(11, 16) }) : t('draftIdle')}
          </span>
        </div>
      </div>

      {preview ? (
        <div className="min-h-64 rounded-xl border border-border bg-muted/20 p-4">
          {content.trim() ? (
            <MarkdownContent content={content} />
          ) : (
            <p className="text-sm text-muted-foreground">{t('previewEmpty')}</p>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="essay-content">{t('contentLabel')}</Label>
          <Textarea
            id="essay-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={18}
            placeholder={t('contentPlaceholder')}
            aria-describedby="essay-content-hint"
            className="font-mono text-sm"
          />
          <p id="essay-content-hint" className="text-xs text-muted-foreground">
            {overHardLimit ? t('hardLimit', { max: ESSAY.hardWordLimit }) : t('markdownHint')}
          </p>
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="essay-attachments" className="flex items-center gap-1">
            <Paperclip className="size-3.5" aria-hidden="true" />
            {t('attachments')}
          </Label>
          <span className="text-xs text-muted-foreground">
            {t('attachmentRules', { types: ESSAY.attachmentExtensions.join(', '), mb: ESSAY.maxAttachmentMb })}
          </span>
        </div>
        <Input
          id="essay-attachments"
          ref={fileInputRef}
          type="file"
          accept={ESSAY.attachmentExtensions.join(',')}
          multiple
          onChange={(event) => handleFiles(event.target.files)}
          disabled={uploadMutation.isPending}
        />
        {uploadMutation.isPending ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            {t('attachmentUploading')}
          </p>
        ) : null}
        {attachments.length > 0 ? (
          <ul className="space-y-1">
            {attachments.map((attachment) => (
              <li key={attachment.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex min-w-0 items-center gap-1">
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <a className="truncate hover:underline" href={attachment.url} target="_blank" rel="noreferrer">
                    {attachment.name}
                  </a>
                  <span className="shrink-0 text-muted-foreground">
                    {Math.round(attachment.sizeKb / 1024)} MB · {attachment.kind.toUpperCase()}
                  </span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="size-6 p-0"
                  aria-label={t('removeAttachment', { name: attachment.name })}
                  onClick={() => setAttachments((previous) => previous.filter((item) => item.id !== attachment.id))}
                >
                  <Trash2 className="size-3" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t('noAttachments')}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={precheckMutation.isPending || content.trim().length === 0}
          onClick={() => precheckMutation.mutate()}
        >
          {precheckMutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="size-4" aria-hidden="true" />}
          {t('runPrecheck')}
        </Button>
        <Button type="button" disabled={!canSubmit || submitMutation.isPending} onClick={() => setConfirmOpen(true)}>
          <Send className="size-4" aria-hidden="true" />
          {submitMutation.isPending ? t('submitting') : t('submit')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {reopened
            ? t('reopenedNote')
            : t('attemptsLeft', { left: Math.max(0, assignment.maxSubmissions - submissionCount), max: assignment.maxSubmissions })}
        </span>
      </div>

      {precheck ? (
        <div className="rounded-xl border border-border p-3">
          <EssayPrecheckPanel result={precheck} />
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('confirm.title', { version: submissionCount + 1 })}
        description={t('confirm.description', { max: assignment.maxSubmissions })}
        confirmLabel={t('confirm.action')}
        loading={submitMutation.isPending}
        onConfirm={() => {
          setConfirmOpen(false);
          submitMutation.mutate();
        }}
      />
    </div>
  );
}
