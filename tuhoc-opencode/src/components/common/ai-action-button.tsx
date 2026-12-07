'use client';

import { Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface AiActionButtonProps extends ButtonProps {
  /** Có tốn 1 lượt AI hay không (mặc định: có) */
  billed?: boolean;
  /** Ghi chú thêm trong tooltip (ví dụ: "Kết quả sẽ được lưu để dùng lại miễn phí") */
  hint?: string;
}

/**
 * Nút hành động AI có biểu tượng tia sét.
 *
 * Mọi nơi có thể tốn lượt AI đều phải nói rõ chi phí TRƯỚC khi người dùng bấm
 * (mục 8 — tiết kiệm AI là điểm nhấn của sản phẩm).
 */
export function AiActionButton({ billed = true, hint, children, className, variant, ...props }: AiActionButtonProps) {
  const t = useTranslations('ai.cost');

  const tooltip = billed ? [t('oneCredit'), hint ?? t('tooltip')].filter(Boolean).join(' · ') : [t('freeHint'), hint].filter(Boolean).join(' · ');

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={variant ?? (billed ? 'default' : 'outline')}
          className={cn('gap-2', className)}
          {...props}
        >
          {billed ? <Zap className="size-4" aria-hidden="true" /> : null}
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{tooltip}</TooltipContent>
    </Tooltip>
  );
}
