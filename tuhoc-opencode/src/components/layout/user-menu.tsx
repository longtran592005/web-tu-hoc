'use client';

import { useState } from 'react';
import { ChevronDown, LogOut, Settings, UserRound, UserCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { env } from '@/lib/env';
import { ROLE_LANDING_ROUTE } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RoleBadge } from '@/components/common/role-badge';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import type { UserRole } from '@/types';

/** Lấy chữ cái đầu của tên để làm avatar dự phòng */
function initials(fullName?: string): string {
  if (!fullName) return '?';
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1]?.[0] ?? '' : '';
  return `${first}${last}`.toUpperCase();
}

const ROLES: UserRole[] = ['student', 'teacher', 'admin'];

/**
 * Menu người dùng trên topbar: thông tin phiên, liên kết trang cá nhân/cài đặt,
 * chuyển nhanh vai trò (chỉ ở chế độ mock) và đăng xuất.
 */
export function UserMenu() {
  const t = useTranslations();
  const router = useRouter();
  const { user, logout, switchRole } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return null;

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
      toast.success(t('auth.logout'));
      router.replace('/login');
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  };

  const handleSwitch = async (role: string) => {
    const target = role as UserRole;
    if (target === user.role) return;
    try {
      await switchRole(target);
      toast.success(t('roles.switchSuccess', { role: t(`roles.${target}`) }));
      router.replace(ROLE_LANDING_ROUTE[target]);
    } catch {
      toast.error(t('errors.generic'));
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-9 gap-2 px-1.5 sm:px-2"
            aria-label={`${initials(user.fullName)} ${user.fullName}`}
          >
            <Avatar className="size-7" aria-hidden="true">
              {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
              <AvatarFallback className="bg-primary/10 text-[11px] font-semibold text-primary">
                {initials(user.fullName)}
              </AvatarFallback>
            </Avatar>{' '}
            <span className="hidden max-w-[9rem] truncate text-sm font-medium sm:inline">{user.fullName}</span>
            <ChevronDown className="hidden size-3.5 text-muted-foreground sm:inline" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="font-normal">
            <div className="flex items-center gap-3 py-1">
              <Avatar className="size-9">
                {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                  {initials(user.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <div className="pt-1.5">
              <RoleBadge role={user.role} />
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/profile" prefetch={false} className="cursor-pointer">
              <UserRound className="mr-2 size-4" aria-hidden="true" />
              {t('nav.profile')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/settings" prefetch={false} className="cursor-pointer">
              <Settings className="mr-2 size-4" aria-hidden="true" />
              {t('nav.settings')}
            </Link>
          </DropdownMenuItem>

          {env.useMock ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <UserCog className="size-3.5" aria-hidden="true" />
                {t('roles.switchRoleTitle')}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup value={user.role} onValueChange={handleSwitch}>
                {ROLES.map((role) => (
                  <DropdownMenuRadioItem key={role} value={role} className="cursor-pointer">
                    {t(`roles.${role}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </>
          ) : null}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            className={cn('cursor-pointer text-destructive focus:text-destructive')}
            onSelect={(event) => {
              event.preventDefault();
              setConfirmOpen(true);
            }}
          >
            <LogOut className="mr-2 size-4" aria-hidden="true" />
            {t('auth.logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('auth.logout')}
        description={t('auth.logoutConfirm')}
        confirmLabel={t('auth.logout')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={busy}
        onConfirm={handleLogout}
      />
    </>
  );
}
