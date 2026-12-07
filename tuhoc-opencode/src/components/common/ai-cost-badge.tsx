'use client';

import { Zap, Database, FileText, HelpCircle, ShieldAlert, SearchX, Sparkles, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AI_ORIGIN_META } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AiAnswerOrigin } from '@/types';

export interface AiCostBadgeProps {
  /** Câu trả lời này có trừ lượt AI không */
  billed: boolean;
  origin?: AiAnswerOrigin;
  /** Chỉ hiện icon + màu, không hiện chữ */
  iconOnly?: boolean;
  className?: string;
}

const ORIGIN_ICON: Record<AiAnswerOrigin, typeof Zap> = {
  faq: HelpCircle,
  cache: Database,
  forum: Users,
  'document-small-model': FileText,
  'strong-model': Sparkles,
  'no-context': SearchX,
  refused: ShieldAlert,
  'document-retrieval': SearchX,
};

const ORIGIN_CLASS: Record<AiAnswerOrigin, string> = {
  faq: 'border-success/30 bg-success/10 text-success',
  cache: 'border-info/30 bg-info/10 text-info',
  forum: 'border-info/30 bg-info/10 text-info',
  'document-small-model': 'border-primary/30 bg-primary/10 text-primary',
  'strong-model': 'border-warning/40 bg-warning/15 text-warning-foreground',
  'no-context': 'border-border bg-muted text-muted-foreground',
  refused: 'border-destructive/30 bg-destructive/10 text-destructive',
  'document-retrieval': 'border-border bg-muted text-muted-foreground',
};

/**
 * Nhãn minh bạch chi phí AI.
 *
 * Luôn trả lời hai câu hỏi của người học: "câu này tốn lượt không?" và
 * "nó đến từ đâu?". Với câu miễn phí (FAQ/cache/diễn đàn) hiển thị màu xanh.
 */
export function AiCostBadge({ billed, origin, iconOnly = false, className }: AiCostBadgeProps) {
  const t = useTranslations();

  const meta = origin ? AI_ORIGIN_META[origin] : null;
  const OriginIcon = origin ? ORIGIN_ICON[origin] : billed ? Zap : Database;
  const toneClass = origin
    ? ORIGIN_CLASS[origin]
    : billed
      ? 'border-warning/40 bg-warning/15 text-warning-foreground'
      : 'border-success/30 bg-success/10 text-success';

  const costLabel = billed ? t('ai.cost.oneCredit') : t('ai.cost.free');
  const originLabel = meta ? t(meta.labelKey) : costLabel;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className={cn('gap-1 rounded-md font-medium', toneClass, className)}>
          <OriginIcon className="size-3" aria-hidden="true" />
          {iconOnly ? null : <span>{originLabel}</span>}
          {iconOnly ? null : billed ? <span aria-hidden="true">·</span> : null}
          {iconOnly || !billed ? null : <span>{t('ai.cost.oneCredit')}</span>}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1">
        <p className="font-medium">{originLabel}</p>
        {meta ? <p className="text-xs">{t(meta.descriptionKey)}</p> : null}
        <p className="text-xs">
          {billed ? t('ai.cost.oneCredit') : t('ai.cost.freeHint')} · {t('ai.cost.tooltip')}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
