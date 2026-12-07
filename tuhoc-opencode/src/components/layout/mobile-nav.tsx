'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { MOBILE_NAV_KEYS, NAV_SECTIONS } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { Icon } from '@/components/common/icon';
import { toast } from 'sonner';
import type { NavItem } from '@/types';

/** Tra cứu mục điều hướng theo khoá, dùng cho bottom navigation */
function findItem(key: string): NavItem | undefined {
  for (const section of NAV_SECTIONS) {
    const found = section.items.find((item) => item.key === key);
    if (found) return found;
  }
  return undefined;
}

/**
 * Bottom navigation cho mobile (< md). Thay thế sidebar bằng 5 mục quan trọng nhất
 * theo vai trò; mục chưa phát triển vẫn hiển thị mờ và báo thuộc mốc nào.
 */
export function MobileNav() {
  const t = useTranslations();
  const pathname = usePathname();
  const { role, isAuthenticated } = useAuth();

  if (!isAuthenticated || !role) return null;

  const items = MOBILE_NAV_KEYS[role].map(findItem).filter((item): item is NavItem => Boolean(item));

  return (
    <nav
      aria-label={t('nav.sectionsLabel')}
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-lg md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const active = pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
          const label = t(item.labelKey);
          const planned = item.status === 'planned';

          const inner = (
            <span
              className={cn(
                'flex flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors',
                planned
                  ? 'text-muted-foreground'
                  : active
                    ? 'text-primary'
                    : 'text-muted-foreground',
              )}
            >
              <Icon name={item.icon} className="size-5" />
              <span className="max-w-full truncate px-1">{label}</span>
            </span>
          );

          return (
            <li key={item.key} className="relative">
              {active && !planned ? (
                <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
              {planned ? (
                <button
                  type="button"
                  className="w-full"
                  onClick={() =>
                    toast.info(`${label} · ${item.milestone ? t('common.milestone', { number: item.milestone }) : t('common.planned')}`, {
                      description: t('common.comingSoon'),
                    })
                  }
                >
                  {inner}
                </button>
              ) : (
                <Link href={item.href} prefetch={false} aria-current={active ? 'page' : undefined} className="block">
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
