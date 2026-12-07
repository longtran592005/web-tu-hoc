'use client';

import { forwardRef, type MouseEventHandler, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { findNavItemByHref } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/** Các đường dẫn đã phát triển nhưng không nằm trong menu (trang xác thực…) */
const READY_PREFIXES = [
  '/dashboard',
  '/profile',
  '/settings',
  '/login',
  '/register',
  '/forgot-password',
  '/library',
  '/documents',
  '/video',
  '/stats',
  '/bookmarks',
  '/advisor',
  '/flashcards',
  '/quiz',
  '/placement',
  '/roadmap',
  '/knowledge-graph',
  '/career',
  '/code',
  '/essays',
  /* — mốc 6 — */
  '/achievements',
  '/notifications',
  '/tools/pomodoro',
  '/forum',
  '/groups',
  '/contributions',
  '/notes',
  '/calendar',
  '/search',
];

/** Kiểm tra một đường dẫn đã có trang thật hay chỉ thuộc kế hoạch */
export function isReadyRoute(href?: string): boolean {
  if (!href) return false;
  const path = href.split('?')[0] ?? href;
  if (READY_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return true;
  const found = findNavItemByHref(path);
  return found?.item.status === 'ready';
}

export interface RouteLinkProps extends Omit<React.ComponentPropsWithoutRef<typeof Link>, 'href'> {
  href: string;
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  ariaLabel?: string;
}

/**
 * Liên kết "an toàn" cho bản demo.
 *
 * Nếu đích đến đã phát triển thì render thẻ `<Link>` bình thường. Nếu đích đến
 * thuộc mốc sau, render một nút hiển thị thông báo mốc tương ứng thay vì dẫn tới
 * trang 404 — giữ cho luồng demo liền mạch và trung thực về phạm vi.
 */
export const RouteLink = forwardRef<HTMLAnchorElement | HTMLButtonElement, RouteLinkProps>(
  function RouteLink(
    { href = '', children, className, onClick, ariaLabel, prefetch = false, ...rest },
    ref,
  ) {
    const t = useTranslations();
    const safeHref = href || '';

    if (isReadyRoute(safeHref)) {
      return (
        <Link
          ref={ref as React.Ref<HTMLAnchorElement>}
          href={safeHref}
          className={className}
          onClick={onClick}
          aria-label={ariaLabel}
          prefetch={prefetch}
          {...rest}
        >
          {children}
        </Link>
      );
    }

    const path = safeHref.split('?')[0] ?? safeHref;
    const found = findNavItemByHref(path);
    const label = found ? t(found.item.labelKey) : t('common.comingSoon');
    const milestone = found?.item.milestone;

    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        type="button"
        aria-label={ariaLabel}
        onClick={(event) => {
          onClick?.(event);
          toast.info(label, {
            description: milestone ? t('common.milestone', { number: milestone }) : t('common.comingSoon'),
          });
        }}
        className={cn('cursor-pointer text-left', className)}
        {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
      >
        {children}
      </button>
    );
  },
);
RouteLink.displayName = 'RouteLink';
