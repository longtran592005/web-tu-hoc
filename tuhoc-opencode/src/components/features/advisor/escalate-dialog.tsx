'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

export interface EscalateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Câu hỏi gửi cho giảng viên (mặc định lấy câu hỏi vừa hỏi AI) */
  question: string;
  onSubmit: (note?: string) => void | Promise<void>;
  loading?: boolean;
}

/**
 * "Gửi câu hỏi cho giảng viên" (mốc 3, mục 6) — tạo phiếu chuyển để giảng viên
 * trả lời; phiếu này xuất hiện trong hộp thư giảng viên ở mốc 7.
 */
export function EscalateDialog({ open, onOpenChange, question, onSubmit, loading = false }: EscalateDialogProps) {
  const t = useTranslations('advisor');
  const [note, setNote] = useState('');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{t('escalate.title')}</DialogTitle>
          <DialogDescription className="text-xs">{t('escalate.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-1 rounded-xl border border-border bg-muted/40 p-3">
          <p className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">{t('escalate.questionLabel')}</p>
          <p className="text-sm">{question}</p>
        </div>

        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t('escalate.notePlaceholder')}
          rows={3}
          className="text-sm"
          aria-label={t('escalate.notePlaceholder')}
        />

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={loading}>
            {t('history.cancel')}
          </Button>
          <Button size="sm" onClick={() => void onSubmit(note.trim() || undefined)} disabled={loading}>
            {t('escalate.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
