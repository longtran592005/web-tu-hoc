import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  trend?: { value: string; positive?: boolean };
  accent?: 'primary' | 'success' | 'warning' | 'info' | 'violet';
  className?: string;
  /** Cho cả thẻ thành liên kết dẫn tới trang chi tiết (mốc 6): /achievements… */
  href?: string;
}

const ACCENT_BG: Record<NonNullable<StatCardProps['accent']>, string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-warning-foreground',
  info: 'bg-info/10 text-info',
  violet: 'bg-violet/10 text-violet',
};

/** Thẻ hiển thị một chỉ số với icon, giá trị, xu hướng. */
export function StatCard({ label, value, hint, icon, trend, accent = 'primary', className, href }: StatCardProps) {
  const card = (
    <Card className={cn('transition-shadow hover:shadow-soft', href && 'hover:border-primary/40', className)}>
      <CardContent className="flex items-start justify-between gap-3 p-5">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tracking-tight">{value}</p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {trend ? (
              <span className={cn('font-medium', trend.positive ? 'text-success' : 'text-destructive')}>{trend.value}</span>
            ) : null}
            {hint ? <span>{hint}</span> : null}
          </div>
        </div>
        {icon ? <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', ACCENT_BG[accent])}>{icon}</span> : null}
      </CardContent>
    </Card>
  );

  if (!href) return card;
  return (
    <Link href={href} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
      {card}
    </Link>
  );
}
