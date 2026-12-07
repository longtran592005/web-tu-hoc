'use client';

import { useMemo } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { NAV_SECTIONS } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useSettingsStore } from '@/stores/settings.store';
import { useUiStore } from '@/stores/ui.store';
import { Icon } from '@/components/common/icon';
import { Logo } from '@/components/common/logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import type { NavItem, NavSection } from '@/types';

/** CUR-15B B1: Không còn module nào gắn nhãn "Sắp ra mắt" trong sidebar */
export const UNIMPLEMENTED_REAL_MODULES = new Set<string>();

/** Chiều rộng sidebar khi thu gọn / mở rộng (khớp biến --sidebar-width) */
export const SIDEBAR_WIDTH = { expanded: '16rem', collapsed: '4.75rem' } as const;

interface NavListProps {
  /** Ẩn chữ, chỉ hiển thị icon (sidebar thu gọn) */
  iconOnly?: boolean;
  /** Gọi khi người dùng bấm một liên kết (đóng drawer mobile) */
  onNavigate?: () => void;
  className?: string;
}

/** Tìm section chứa một item (để biết nhóm nào đang mở) */
function sectionOf(key: string): string | undefined {
  return NAV_SECTIONS.find((section) => section.items.some((item) => item.key === key))?.key;
}

/** Liên kết điều hướng đã sẵn sàng */
function NavLink({
  item,
  iconOnly,
  active,
  onNavigate,
}: {
  item: NavItem;
  iconOnly?: boolean;
  active: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();

  const content = (
    <Link
      href={item.href}
      prefetch={false}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        iconOnly && 'justify-center px-0',
        active
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
      )}
    >
      <Icon name={item.icon} className="size-[18px] shrink-0" />
      {iconOnly ? null : <span className="truncate">{t(item.labelKey)}</span>}
      {iconOnly || !item.badgeKey ? null : (
        <Badge variant="secondary" className="ml-auto shrink-0 rounded-md px-1.5 py-0 text-[10px] font-medium">
          {t(item.badgeKey)}
        </Badge>
      )}
    </Link>
  );

  if (!iconOnly) return content;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{content}</TooltipTrigger>
      <TooltipContent side="right">{t(item.labelKey)}</TooltipContent>
    </Tooltip>
  );
}

/** Mục thuộc mốc sau: hiển thị mờ, bấm vào thông báo thay vì điều hướng */
function PlannedNavItem({
  item,
  iconOnly,
  onNavigate,
}: {
  item: NavItem;
  iconOnly?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const label = t(item.labelKey);
  const milestoneLabel = t('common.comingSoon');

  return (
    <button
      type="button"
      aria-disabled="true"
      onClick={() => {
        toast.info(`${label} · ${milestoneLabel}`, { description: t('common.comingSoon') });
        onNavigate?.();
      }}
      className={cn(
        'flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground',
        'transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        iconOnly && 'justify-center px-0',
      )}
    >
      <Icon name={item.icon} className="size-[18px] shrink-0" />
      {iconOnly ? null : (
        <>
          <span className="truncate">{label}</span>
          <Badge variant="outline" className="ml-auto shrink-0 rounded-md px-1.5 py-0 text-[10px] font-normal text-muted-foreground">
            {t('common.comingSoon')}
          </Badge>
        </>
      )}
    </button>
  );
}

/**
 * Danh sách điều hướng dùng chung cho sidebar desktop và drawer mobile.
 * Mục chưa phát triển vẫn hiển thị (kèm nhãn mốc) để bản demo trung thực về phạm vi.
 */
export function NavList({ iconOnly, onNavigate, className }: NavListProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const { role } = useAuth();

  const sections = useMemo<NavSection[]>(() => {
    if (!role) return [];
    return NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => item.roles.includes(role)),
    })).filter((section) => section.items.length > 0);
  }, [role]);

  const isActive = (item: NavItem) =>
    Boolean(pathname) && (pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`)));

  return (
    <nav aria-label={t('nav.sectionsLabel')} className={cn('flex flex-col gap-5 px-3 py-4', className)}>
      {sections.map((section) => (
        <div key={section.key} className="space-y-1">
          {iconOnly ? (
            <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
          ) : (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t(section.labelKey)}
            </p>
          )}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const isPlanned = item.status !== 'ready' || (!env.useMock && UNIMPLEMENTED_REAL_MODULES.has(item.key));
              return (
                <li key={item.key}>
                  {!isPlanned ? (
                    <NavLink item={item} iconOnly={iconOnly} active={isActive(item)} onNavigate={onNavigate} />
                  ) : (
                    <PlannedNavItem item={item} iconOnly={iconOnly} onNavigate={onNavigate} />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Sidebar cố định cho màn hình lớn (một cột của app-shell-grid) */
export function Sidebar() {
  const t = useTranslations('nav');
  const collapsed = useSettingsStore((state) => state.settings.sidebarCollapsed);
  const updateSettings = useSettingsStore((state) => state.update);

  return (
    <aside
      data-collapsed={collapsed}
      className="sticky top-0 hidden h-screen w-[--sidebar-width] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex"
    >
      <div className={cn('flex h-16 items-center border-b border-sidebar-border px-4', collapsed && 'justify-center px-2')}>
        <Link href="/dashboard" prefetch={false} aria-label={collapsed ? t('dashboard') : undefined} className="min-w-0">
          <Logo showText={!collapsed} />
        </Link>
      </div>

      <ScrollArea className="flex-1">
        <NavList iconOnly={collapsed} />
      </ScrollArea>

      <div className="border-t border-sidebar-border p-3">
        <Button
          variant="ghost"
          size={collapsed ? 'icon' : 'sm'}
          className={cn('w-full justify-center text-muted-foreground', !collapsed && 'justify-start gap-2')}
          onClick={() => updateSettings({ sidebarCollapsed: !collapsed })}
          aria-label={collapsed ? t('expand') : t('collapse')}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {collapsed ? null : <span>{t('collapse')}</span>}
        </Button>
      </div>
    </aside>
  );
}

/** Drawer điều hướng cho mobile, mở từ nút menu trên topbar */
export function MobileSidebar() {
  const t = useTranslations('nav');
  const open = useUiStore((state) => state.mobileNavOpen);
  const setOpen = useUiStore((state) => state.setMobileNavOpen);
  const { role } = useAuth();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="left" className="w-[17rem] p-0">
        <SheetHeader className="border-b border-sidebar-border px-4 py-3 text-left">
          <SheetTitle className="flex items-center">
            <Logo />
          </SheetTitle>
        </SheetHeader>
        <ScrollArea className="h-[calc(100vh-3.75rem)]">
          <NavList onNavigate={() => setOpen(false)} />
        </ScrollArea>
        {role ? (
          <div className="border-t border-sidebar-border p-3 text-[11px] text-muted-foreground">
            {t('menu')} · {role}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export { sectionOf };
