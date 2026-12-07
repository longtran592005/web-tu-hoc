'use client';

import { useEffect } from 'react';
import { BrainCircuit } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { ROLE_LANDING_ROUTE } from '@/lib/navigation';
import { useAuth } from '@/hooks/use-auth';

/**
 * Trang gốc của mỗi ngôn ngữ (/vi, /en).
 *
 * Trang này chỉ đóng vai trò "cửa vào": sau khi phiên được khôi phục, người dùng
 * đã đăng nhập sẽ được đưa tới khu vực theo vai trò, ngược lại về trang đăng nhập.
 */
export default function LocaleHomePage() {
  const t = useTranslations('landing');
  const router = useRouter();
  const { user, status, initialized } = useAuth();

  useEffect(() => {
    if (!initialized || status === 'loading' || status === 'idle') return;
    router.replace(user ? ROLE_LANDING_ROUTE[user.role] : '/login');
  }, [initialized, status, user, router]);

  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-violet text-primary-foreground shadow-soft">
          <BrainCircuit className="size-7" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-lg font-semibold tracking-tight">AI Learning Hub</p>
          <p className="text-sm text-muted-foreground" role="status">
            {t('redirecting')}
          </p>
        </div>
        <span className="size-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />
      </div>
    </div>
  );
}
