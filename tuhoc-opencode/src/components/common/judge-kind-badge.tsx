'use client';

import { Cpu, Database, FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { JudgeKind } from '@/types';

/**
 * Nhãn **cách chấm** của một bài (mốc 5, mục 1).
 *
 * Bản demo chấm ba cách khác nhau nên giao diện phải nói rõ để người dùng không
 * hiểu nhầm là đã có sandbox thật:
 *  - `worker`: JavaScript chạy THẬT trong Web Worker bị giới hạn.
 *  - `sql`: SQL chạy THẬT bằng sql.js (WASM).
 *  - `simulated`: C/C++/Java/Python chấm MÔ PHỎNG xác định (demo).
 */

const META: Record<JudgeKind, { icon: typeof Cpu; className: string; key: string }> = {
  worker: { icon: Cpu, className: 'border-success/40 bg-success/10 text-success', key: 'worker' },
  sql: { icon: Database, className: 'border-info/40 bg-info/10 text-info', key: 'sql' },
  simulated: {
    icon: FlaskConical,
    className: 'border-warning/40 bg-warning/15 text-warning-foreground',
    key: 'simulated',
  },
};

export interface JudgeKindBadgeProps {
  kind: JudgeKind;
  /** Chỉ hiện icon (dùng ở nơi chật chỗ) */
  iconOnly?: boolean;
  className?: string;
}

export function JudgeKindBadge({ kind, iconOnly = false, className }: JudgeKindBadgeProps) {
  const t = useTranslations('code.judgeKind');
  const meta = (META as Record<string, { icon: typeof Cpu; className: string; key: string }>)[kind] ?? META.worker;
  const Icon = meta.icon;

  return (
    <Badge
      variant="outline"
      title={t(`${meta.key}Hint`)}
      className={cn('gap-1 rounded-md font-medium', meta.className, className)}
    >
      <Icon className="size-3" aria-hidden="true" />
      {iconOnly ? <span className="sr-only">{t(meta.key)}</span> : <span>{t(meta.key)}</span>}
    </Badge>
  );
}
