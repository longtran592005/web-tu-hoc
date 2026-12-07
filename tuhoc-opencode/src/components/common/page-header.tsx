import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  /** Nhãn nhỏ phía trên tiêu đề (ví dụ tên môn hoặc vai trò) */
  eyebrow?: string;
  /** Biểu tượng hiển thị bên cạnh tiêu đề */
  icon?: ReactNode;
}

/** Tiêu đề trang dùng chung cho mọi màn hình trong khu vực ứng dụng. */
export function PageHeader({ title, description, actions, className, eyebrow, icon }: PageHeaderProps) {
  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="space-y-1">
        {eyebrow ? <p className="text-xs font-medium uppercase tracking-wide text-primary">{eyebrow}</p> : null}
        <div className="flex items-center gap-2">
          {icon ? <span className="text-primary">{icon}</span> : null}
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        </div>
        {description ? <p className="max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
