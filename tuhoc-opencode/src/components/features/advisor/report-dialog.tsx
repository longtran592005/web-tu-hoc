'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import type { ReportReason } from '@/types';

export interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (reason: ReportReason, comment?: string) => void | Promise<void>;
}

const REASONS: ReportReason[] = ['wrong-answer', 'unsafe', 'irrelevant', 'outdated', 'other'];

const REASON_LABEL_KEY: Record<ReportReason, string> = {
  'wrong-answer': 'feedback.reasons.wrongAnswer',
  unsafe: 'feedback.reasons.unsafe',
  irrelevant: 'feedback.reasons.irrelevant',
  outdated: 'feedback.reasons.outdated',
  other: 'feedback.reasons.other',
};

/** Hộp thoại "Báo câu trả lời sai" (mốc 3, mục 1) — kèm lý do và ghi chú. */
export function ReportDialog({ open, onOpenChange, onSubmit }: ReportDialogProps) {
  const t = useTranslations('advisor');
  const [reason, setReason] = useState<ReportReason>('wrong-answer');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      await onSubmit(reason, comment.trim() || undefined);
      setComment('');
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{t('feedback.reportTitle')}</DialogTitle>
          <DialogDescription className="text-xs">{t('feedback.reportDescription')}</DialogDescription>
        </DialogHeader>

        <RadioGroup value={reason} onValueChange={(value) => setReason(value as ReportReason)} className="gap-2">
          {REASONS.map((item) => (
            <div key={item} className="flex items-center gap-2">
              <RadioGroupItem value={item} id={`report-${item}`} />
              <Label htmlFor={`report-${item}`} className="text-sm font-normal">
                {t(REASON_LABEL_KEY[item])}
              </Label>
            </div>
          ))}
        </RadioGroup>

        <Textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          placeholder={t('feedback.notePlaceholder')}
          rows={3}
          className="text-sm"
          aria-label={t('feedback.notePlaceholder')}
        />

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={loading}>
            {t('history.cancel')}
          </Button>
          <Button size="sm" onClick={() => void submit()} disabled={loading}>
            {t('feedback.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
