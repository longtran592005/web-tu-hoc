'use client';

import { MessagesSquare, Send, Sparkles, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface NoContextActionsProps {
  /** Gửi câu hỏi cho giảng viên (tạo phiếu chuyển) */
  onEscalate: () => void;
  /** Đăng lên diễn đàn với nội dung điền sẵn */
  onPostToForum: () => void;
  /** Cho phép AI trả lời bằng kiến thức chung — TỐN 1 lượt */
  onAllowGeneralKnowledge: () => void;
  /** Hết lượt AI ⇒ chỉ còn hai lựa chọn miễn phí */
  quotaExhausted?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Ba lựa chọn khi AI không tìm thấy nội dung trong tài liệu (mốc 3, mục 6).
 *
 * Hai lựa chọn đầu miễn phí; lựa chọn cuối tốn 1 lượt và câu trả lời sẽ được ghi
 * rõ là "KHÔNG dựa trên tài liệu".
 */
export function NoContextActions({
  onEscalate,
  onPostToForum,
  onAllowGeneralKnowledge,
  quotaExhausted = false,
  disabled = false,
  className,
}: NoContextActionsProps) {
  const t = useTranslations('advisor.noContext');

  return (
    <div className={cn('space-y-2 rounded-xl border border-dashed border-border bg-muted/30 p-3', className)}>
      <p className="text-xs font-medium text-foreground">{t('title')}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onEscalate} disabled={disabled}>
          <Send className="size-3.5" aria-hidden="true" />
          {t('teacher')}
        </Button>
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onPostToForum} disabled={disabled}>
          <MessagesSquare className="size-3.5" aria-hidden="true" />
          {t('forum')}
        </Button>
        <Button
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={onAllowGeneralKnowledge}
          disabled={disabled || quotaExhausted}
          title={t('generalHint')}
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          {t('general')}
          <Badge variant="secondary" className="rounded-full text-[0.6rem] font-normal">
            <Zap className="mr-0.5 size-2.5" aria-hidden="true" />1
          </Badge>
        </Button>
      </div>
      {quotaExhausted ? (
        <p className="text-[0.7rem] text-warning-foreground">{t('generalOutOfQuota')}</p>
      ) : (
        <p className="text-[0.7rem] text-muted-foreground">{t('generalNote')}</p>
      )}
    </div>
  );
}
