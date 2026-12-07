import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { ROLE_BADGE_TONE, ROLE_LABEL_KEY } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types';

const TONE_CLASS: Record<'primary' | 'info' | 'warning', string> = {
  primary: 'border-primary/30 bg-primary/10 text-primary',
  info: 'border-info/30 bg-info/10 text-info',
  warning: 'border-warning/30 bg-warning/15 text-warning-foreground',
};

/** Nhãn vai trò với màu tương ứng, dùng ở sidebar, header, bảng quản trị. */
export function RoleBadge({ role, className }: { role: UserRole; className?: string }) {
  const t = useTranslations();
  return (
    <Badge variant="outline" className={cn('rounded-md font-medium', TONE_CLASS[ROLE_BADGE_TONE[role]], className)}>
      {t(ROLE_LABEL_KEY[role])}
    </Badge>
  );
}
