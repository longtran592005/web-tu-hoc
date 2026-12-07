'use client';

import { AlertCircle, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { getErrorMessage, isAppError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { UnderDevelopment } from './under-development';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
}

/** Trạng thái lỗi có nút thử lại. Tự động hiển thị "Tính năng đang phát triển" nếu là lỗi 501/NOT_IMPLEMENTED */
export function ErrorState({ title, description, error, onRetry, className }: ErrorStateProps) {
  const t = useTranslations('errors');

  const is501 =
    (isAppError(error) && (error.code === 'NOT_IMPLEMENTED' || error.status === 501)) ||
    (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 501) ||
    (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'NOT_IMPLEMENTED');

  if (is501) {
    return <UnderDevelopment featureName={title} description={description} className={className} />;
  }

  const message = description ?? (error ? getErrorMessage(error) : t('generic'));

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive" aria-hidden="true">
        <AlertCircle className="size-6" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title ?? t('generic')}</p>
        <p className="mx-auto max-w-sm text-xs text-muted-foreground">{message}</p>
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {t('reload')}
        </Button>
      ) : null}
    </div>
  );
}
