'use client';

import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SIMULATED_LABEL_TEXT } from '@/types/analytics';
import { cn } from '@/lib/utils';

export interface SimulatedDataBadgeProps {
  /** Seed cố định nếu có (mặc định lấy theo seed LCG chuẩn 0x41C64E6D) */
  seed?: number | string;
  /** Chỉ hiện icon (tiết kiệm diện tích) */
  iconOnly?: boolean;
  className?: string;
}

/**
 * Nhãn đánh dấu dữ liệu mô phỏng (Mốc 7a).
 *
 * Yêu cầu: Dữ liệu nhật ký AI mô phỏng phải được đánh dấu rõ là "mô phỏng, seed cố định"
 * ở nơi lưu và ở giao diện.
 */
export function SimulatedDataBadge({ seed, iconOnly = false, className }: SimulatedDataBadgeProps) {
  const t = useTranslations('simulatedData');

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          data-testid="simulated-data-badge"
          className={cn(
            'gap-1 rounded-md border-amber-500/40 bg-amber-500/10 font-medium text-amber-800 dark:text-amber-300',
            className,
          )}
        >
          <FlaskConical className="size-3 shrink-0" aria-hidden="true" />
          {iconOnly ? (
            <span className="sr-only">{t('badge')}</span>
          ) : (
            <span className="whitespace-nowrap">{SIMULATED_LABEL_TEXT}</span>
          )}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1">
        <p className="font-medium">{t('badge')}</p>
        <p className="text-xs">{t('description')}</p>
        {seed !== undefined ? (
          <p className="font-mono text-[0.65rem] text-muted-foreground">{t('seedLabel', { seed })}</p>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}
