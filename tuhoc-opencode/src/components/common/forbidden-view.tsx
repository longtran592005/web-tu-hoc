'use client';

import { Home, LogOut, Settings, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { ROLE_LANDING_ROUTE } from '@/lib/navigation';
import { useAuth } from '@/hooks/use-auth';
import { RoleBadge } from '@/components/common/role-badge';
import { Button, buttonVariants } from '@/components/ui/button';

/**
 * Nội dung trang "không có quyền truy cập".
 *
 * Hiển thị vai trò hiện tại và cho phép quay về trang phù hợp với vai trò đó,
 * giúp người chấm hiểu vì sao bị chặn khi thử đổi vai trò.
 */
export function ForbiddenView() {
  const t = useTranslations();
  const router = useRouter();
  const { user, logout } = useAuth();
  const homeHref = user ? ROLE_LANDING_ROUTE[user.role] : '/login';

  return (
    <div className="grid min-h-screen place-items-center px-6 py-16">
      <div className="w-full max-w-md space-y-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="size-7" aria-hidden="true" />
        </span>

        <div className="space-y-2">
          <p className="text-sm font-medium text-destructive">403</p>
          <h1 className="text-2xl font-semibold tracking-tight">{t('forbidden.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('forbidden.description')}</p>
        </div>

        {user ? (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <span>{user.fullName}</span>
            <RoleBadge role={user.role} />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button onClick={() => router.replace(homeHref)}>
            <Home className="size-4" aria-hidden="true" />
            {t('forbidden.backHome')}
          </Button>
          <Link href="/settings" className={buttonVariants({ variant: 'outline' })}>
            <Settings className="size-4" aria-hidden="true" />
            {t('nav.settings')}
          </Link>
          {user ? (
            <Button variant="ghost" onClick={() => void logout()}>
              <LogOut className="size-4" aria-hidden="true" />
              {t('auth.logout')}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
