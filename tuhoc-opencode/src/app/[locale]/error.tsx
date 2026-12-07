'use client';

import { useEffect } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { getErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';

/**
 * Ranh giới lỗi ở cấp phân đoạn ngôn ngữ.
 * Bắt lỗi khi kết xuất trang/phân đoạn con và cho phép thử lại hoặc về trang chủ.
 */
export default function LocaleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('errors');
  const router = useRouter();

  useEffect(() => {
    // Ở môi trường thật, đây là nơi gửi log lên dịch vụ giám sát.
    console.error('[LocaleError]', error);
  }, [error]);

  return (
    <div className="grid min-h-screen place-items-center px-6 py-16">
      <div className="w-full max-w-md space-y-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="size-7" aria-hidden="true" />
        </span>

        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{t('boundaryTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('boundaryDescription')}</p>
          <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{getErrorMessage(error)}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button onClick={reset}>
            <RotateCcw className="size-4" aria-hidden="true" />
            {t('reload')}
          </Button>
          <Button variant="outline" onClick={() => router.replace('/')}>
            <Home className="size-4" aria-hidden="true" />
            {t('goHome')}
          </Button>
        </div>
      </div>
    </div>
  );
}
