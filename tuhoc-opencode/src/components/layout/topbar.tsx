'use client';

import { Menu, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useIsMobile } from '@/hooks/use-media-query';
import { useUiStore } from '@/stores/ui.store';
import { useAuth } from '@/hooks/use-auth';
import { Logo } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { DueCardsChip } from './due-cards-chip';
import { LocaleSwitcher } from './locale-switcher';
import { NotificationMenu } from './notification-menu';
import { PomodoroWidget } from './pomodoro-widget';
import { QuotaChip } from './quota-chip';
import { SessionClock } from './session-clock';
import { ThemeSwitcher } from './theme-switcher';
import { UserMenu } from './user-menu';
import { XpStreakChip } from './xp-streak-chip';

/**
 * Thanh trên cùng: điều hướng mobile, ô tìm kiếm nhanh, đồng hồ phiên học,
 * chip quota AI, XP/streak, đổi ngôn ngữ/giao diện, thông báo và menu người dùng.
 */
export function Topbar() {
  const t = useTranslations('command');
  const tNav = useTranslations('nav');
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  const { role } = useAuth();
  const isStudent = role === 'student';
  const isMobile = useIsMobile();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur-lg sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label={tNav('menu')}
        onClick={() => setMobileNavOpen(true)}
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      <Link href="/dashboard" prefetch={false} className="lg:hidden" aria-label="AI Learning Hub">
        <Logo showText={!isMobile} />
      </Link>

      <div className="flex flex-1 items-center justify-end gap-2 sm:justify-between">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden h-9 w-full max-w-md items-center gap-2 rounded-xl border border-input bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('placeholder')}</span>
          <kbd className="ml-auto hidden shrink-0 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
            Ctrl K
          </kbd>
        </button>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="sm:hidden"
            aria-label={t('title')}
            onClick={() => setCommandOpen(true)}
          >
            <Search className="size-4" aria-hidden="true" />
          </Button>

          <SessionClock />
          <PomodoroWidget />
          {isStudent ? (
            <div className="hidden md:flex md:items-center md:gap-1.5">
              <DueCardsChip />
              <XpStreakChip />
            </div>
          ) : null}
          <QuotaChip />

          <Separator orientation="vertical" className="mx-0.5 hidden h-6 sm:block" />
          <div className="hidden sm:flex sm:items-center">
            <LocaleSwitcher />
            <ThemeSwitcher />
          </div>
          <NotificationMenu />
          <Separator orientation="vertical" className="mx-0.5 hidden h-6 sm:block" />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
