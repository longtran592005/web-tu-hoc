'use client';

import { Construction } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export interface UnderDevelopmentProps {
  featureName?: string;
  description?: string;
  className?: string;
}

/** Khối "Tính năng đang phát triển" thân thiện khi gặp endpoint 501 / chưa hỗ trợ */
export function UnderDevelopment({ featureName, description, className }: UnderDevelopmentProps) {
  const t = useTranslations('common');

  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
        <Construction className="size-6" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">
          {featureName ? `${featureName} · ${t('underDevelopmentTitle')}` : t('underDevelopmentTitle')}
        </p>
        <p className="mx-auto max-w-sm text-xs text-muted-foreground">
          {description ?? (featureName ? t('underDevelopmentFeatureDesc', { feature: featureName }) : t('underDevelopmentDesc'))}
        </p>
      </div>
    </div>
  );
}
