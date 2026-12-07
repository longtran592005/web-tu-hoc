'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Sparkles, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { roadmapService, type RoadmapTuneResult, type RoadmapTuneSuggestion } from '@/services';
import { AiActionButton } from '@/components/common/ai-action-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { LearningPath } from '@/types';

const IMPACT_STYLES: Record<RoadmapTuneSuggestion['impact'], string> = {
  low: 'border-muted-foreground/40 text-muted-foreground',
  medium: 'border-info/50 text-info',
  high: 'border-warning/50 text-warning-foreground',
};

/**
 * Hộp thoại **"Tinh chỉnh bằng AI"** cho lộ trình (mốc 4, mục 4).
 *
 * Đây là **nút duy nhất tốn lượt AI** trong lộ trình: bấm xong mới trừ thật 1 lượt
 * qua dịch vụ hạn mức của mốc 3. Model chỉ nhận bản tóm tắt gọn (mục tiêu + cấu trúc
 * tuần) và trả về **gợi ý so sánh**; người học tự chọn áp dụng hay không, và việc
 * áp dụng lại do **luật thuần** thực hiện nên miễn phí.
 */
export function RoadmapTuneDialog({
  path,
  open,
  onOpenChange,
  onApplied,
}: {
  path: LearningPath;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied: (path: LearningPath) => void;
}) {
  const t = useTranslations('roadmap.tune');
  const [instruction, setInstruction] = useState('');
  const [result, setResult] = useState<RoadmapTuneResult | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const tuneMutation = useMutation({
    mutationFn: () =>
      roadmapService.tune({
        pathId: path.id,
        instruction: instruction.trim() || t('defaultInstruction'),
        confirmCost: true,
      }),
    onSuccess: (value) => {
      setResult(value);
      setSelected(Object.fromEntries(value.suggestions.map((suggestion) => [suggestion.id, true])));
      if (value.billed) {
        toast.success(t('billedToast', { remaining: value.quotaRemaining }));
      } else {
        toast.warning(t('notBilledToast'));
      }
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : t('failed');
      toast.error(message);
    },
  });

  const applyMutation = useMutation({
    mutationFn: (suggestionIds: string[]) =>
      roadmapService.applySuggestions({ pathId: path.id, suggestionIds }),
    onSuccess: (updated) => {
      toast.success(t('applied'));
      onApplied(updated);
      onOpenChange(false);
      setResult(null);
    },
    onError: () => toast.error(t('applyFailed')),
  });

  const selectedIds = Object.entries(selected)
    .filter(([, value]) => value)
    .map(([id]) => id);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setResult(null);
        }
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-violet-500" aria-hidden="true" />
            {t('title')}
          </DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="roadmap-tune-instruction">{t('instructionLabel')}</Label>
            <Textarea
              id="roadmap-tune-instruction"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              placeholder={t('instructionPlaceholder')}
              rows={3}
            />
            <p className="text-[11px] text-muted-foreground">{t('instructionHint')}</p>
          </div>

          <div className="space-y-2 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">{t('summaryTitle')}</p>
            <p>{t('summaryGoal', { goal: path.goalLabel })}</p>
            <p>{t('summaryStructure', { weeks: path.milestones.length, items: path.totalItems })}</p>
            <p>{t('summaryWeekly', { hours: Math.round(path.weeklyMinutes / 60) })}</p>
            <p className="text-[11px]">{t('summaryPrivacy')}</p>
          </div>

          <AiActionButton
            className="w-full"
            disabled={tuneMutation.isPending}
            hint={t('tooltipHint')}
            onClick={() => tuneMutation.mutate()}
          >
            {tuneMutation.isPending ? t('tuning') : t('run')}
          </AiActionButton>

          {result ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-info/40 bg-info/10 p-3 text-xs text-info">
                <p className="font-medium">{t('noteTitle')}</p>
                <p>{result.note}</p>
                <p className="mt-1 flex items-center gap-1.5">
                  <Zap className="size-3" aria-hidden="true" />
                  {result.billed
                    ? t('quotaAfter', { remaining: result.quotaRemaining })
                    : t('quotaUnchanged', { remaining: result.quotaRemaining })}
                </p>
              </div>

              <p className="text-sm font-medium">{t('suggestionsTitle', { count: result.suggestions.length })}</p>
              <ul className="space-y-2">
                {result.suggestions.map((suggestion) => {
                  const checked = selected[suggestion.id] ?? false;
                  return (
                    <li key={suggestion.id}>
                      <button
                        type="button"
                        onClick={() => setSelected((previous) => ({ ...previous, [suggestion.id]: !checked }))}
                        aria-pressed={checked}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                          checked ? 'border-primary/50 bg-primary/5' : 'hover:bg-accent/40',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border',
                            checked && 'border-primary bg-primary text-primary-foreground',
                          )}
                          aria-hidden="true"
                        >
                          {checked ? <Check className="size-3.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium">{suggestion.title}</span>
                            <Badge
                              variant="outline"
                              className={cn('font-normal text-[11px]', IMPACT_STYLES[suggestion.impact])}
                            >
                              {t(`impact.${suggestion.impact}`)}
                            </Badge>
                          </span>
                          <span className="block text-xs text-muted-foreground">{suggestion.description}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('close')}
          </Button>
          {result ? (
            <Button
              className="gap-1.5"
              disabled={selectedIds.length === 0 || applyMutation.isPending}
              onClick={() => applyMutation.mutate(selectedIds)}
            >
              {t('apply', { count: selectedIds.length })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
