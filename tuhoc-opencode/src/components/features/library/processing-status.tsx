'use client';

import { CheckCircle2, Cpu, FileSearch, Loader2, ListOrdered, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { ProcessingStage, ProcessingState } from '@/types';

export const STAGE_ICON: Record<ProcessingStage, typeof Cpu> = {
  queued: ListOrdered,
  extracting: FileSearch,
  embedding: Cpu,
  ready: CheckCircle2,
  failed: TriangleAlert,
};

export const STAGE_CLASS: Record<ProcessingStage, string> = {
  queued: 'border-border bg-muted text-muted-foreground',
  extracting: 'border-info/40 bg-info/10 text-info',
  embedding: 'border-primary/40 bg-primary/10 text-primary',
  ready: 'border-success/40 bg-success/10 text-success',
  failed: 'border-destructive/40 bg-destructive/10 text-destructive',
};

/** Huy hiệu trạng thái xử lý AI của tài liệu (Đang xếp hàng → Sẵn sàng) */
export function ProcessingBadge({
  stage = 'ready',
  className,
  world = 'library.processing',
}: {
  stage?: ProcessingStage;
  className?: string;
  /** Khoá i18n gốc chứa nhãn trạng thái (`library.processing` hoặc `addDocument.processing`) */
  world?: string;
}) {
  const safeStage = stage && stage in STAGE_ICON ? stage : 'ready';
  const t = useTranslations(world);
  const Icon = STAGE_ICON[safeStage] ?? Cpu;
  return (
    <Badge variant="outline" className={cn('gap-1 font-normal', STAGE_CLASS[safeStage], className)}>
      {safeStage === 'ready' ? (
        <Icon className="size-3" aria-hidden="true" />
      ) : (
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
      )}
      {t(safeStage)}
    </Badge>
  );
}

/** Thanh tiến trình xử lý, hiển thị trong hộp thoại thêm tài liệu */
export function ProcessingProgress({ processing }: { processing: ProcessingState }) {
  const t = useTranslations('library.processing');
  const safeStage = processing?.stage && processing.stage in STAGE_ICON ? processing.stage : 'ready';
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <span className={cn('inline-flex size-6 items-center justify-center rounded-full border', STAGE_CLASS[safeStage])}>
            {safeStage === 'ready' ? (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            )}
          </span>
          {t(safeStage)}
        </span>
        <span className="tabular-nums text-muted-foreground">{processing.progress}%</span>
      </div>
      <Progress value={processing.progress} className="h-2" />
      {processing.message ? <p className="text-xs text-muted-foreground">{processing.message}</p> : null}
    </div>
  );
}
