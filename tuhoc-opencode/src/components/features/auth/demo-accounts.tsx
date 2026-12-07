'use client';

import { Loader2, LogIn } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { classFromStudentCode } from '@/lib/school';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/services/mock/data/users';
import { Icon } from '@/components/common/icon';
import { Button } from '@/components/ui/button';
import type { UserRole } from '@/types';

const ROLE_ICON: Record<UserRole, string> = {
  student: 'graduation-cap',
  teacher: 'users',
  admin: 'shield-alert',
};

const ROLE_CLASS: Record<UserRole, string> = {
  student: 'border-primary/30 bg-primary/5',
  teacher: 'border-info/30 bg-info/5',
  admin: 'border-warning/30 bg-warning/5',
};

/**
 * Danh sách tài khoản demo với nút đăng nhập nhanh (chỉ dùng ở chế độ mock).
 * Giúp người chấm thử phân quyền mà không cần gõ mật khẩu.
 */
export function DemoAccounts({
  onSelect,
  loadingRole,
  disabled,
}: {
  onSelect: (code: string, password: string, role: UserRole) => void;
  loadingRole?: UserRole | null;
  disabled?: boolean;
}) {
  const t = useTranslations();

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('auth.demo.title')}</p>
        <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          {t('auth.demo.passwordLabel')}: {DEMO_PASSWORD}
        </span>
      </div>

      <div className="grid gap-2">
        {DEMO_ACCOUNTS.map((account) => {
          const busy = loadingRole === account.role;
          return (
            <button
              key={account.code}
              type="button"
              disabled={disabled || busy}
              onClick={() => onSelect(account.code, account.password, account.role)}
              className={cn(
                'group flex items-center gap-3 rounded-xl border p-3 text-left transition-colors',
                'hover:border-primary/50 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                'disabled:cursor-not-allowed disabled:opacity-60',
                ROLE_CLASS[account.role],
              )}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background text-primary shadow-soft">
                <Icon name={ROLE_ICON[account.role]} className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{account.fullName}</span>
                  <span className="shrink-0 rounded border border-border/70 bg-background px-1.5 text-[10px] text-muted-foreground">
                    {t(`roles.${account.role}`)}
                  </span>
                </span>
                <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">
                  {account.code}
                  {account.role === 'student' ? ` · ${classFromStudentCode(account.code) ?? ''}` : ''}
                </span>
              </span>
              <span className="shrink-0 text-muted-foreground transition-colors group-hover:text-primary">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-muted-foreground">{t('auth.demo.hint', { password: DEMO_PASSWORD })}</p>
    </div>
  );
}

/** Nút đăng nhập nhanh dạng gọn, dùng ở nơi khác nếu cần */
export function DemoQuickButton({ role, onClick, loading }: { role: UserRole; onClick: () => void; loading?: boolean }) {
  const t = useTranslations();
  return (
    <Button variant="outline" size="sm" onClick={onClick} disabled={loading} className="gap-1.5">
      {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Icon name={ROLE_ICON[role]} className="size-3.5" />}
      {t(`roles.${role}`)}
    </Button>
  );
}
