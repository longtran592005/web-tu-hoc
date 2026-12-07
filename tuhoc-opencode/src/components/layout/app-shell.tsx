'use client';

import { useEffect, type ReactNode, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { env } from '@/lib/env';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/settings.store';
import { GlobalSearch } from './global-search';
import { MobileNav } from './mobile-nav';
import { Sidebar, MobileSidebar, SIDEBAR_WIDTH } from './sidebar';
import { Topbar } from './topbar';
import { RoadmapReturnBanner } from './roadmap-return-banner';
import { SessionExpiryListener } from './session-expiry-listener';
import { IdleWarningDialog } from '@/components/common/idle-warning-dialog';
import { useAdvisorStore } from '@/stores/advisor.store';
import { AdvisorWidgetLauncher } from './advisor-widget-launcher';

/**
 * Khung chat nổi chỉ được tải sau khi người dùng bấm nút. Chỉ riêng việc
 * dynamic-import component này ngay từ AppShell cũng đủ khiến mọi trang tải
 * toàn bộ chat + mock service; vì vậy AppShell còn kiểm tra `widgetOpen` trước
 * khi render.
 */
const AdvisorWidgetMount = dynamic(
  () => import('./advisor-widget-mount').then((module) => module.AdvisorWidgetMount),
  { ssr: false },
);

/**
 * Khung ứng dụng sau khi đăng nhập: sidebar (desktop) hoặc bottom-nav (mobile),
 * topbar và vùng nội dung. Đồng thời khôi phục cài đặt giao diện đã lưu
 * (thu gọn sidebar, cỡ chữ, giảm chuyển động).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const settings = useSettingsStore((state) => state.settings);
  const hydrate = useSettingsStore((state) => state.hydrate);
  const advisorWidgetOpen = useAdvisorStore((state) => state.widgetOpen);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Áp cỡ chữ và chế độ giảm chuyển động lên thẻ html để CSS xử lý
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.fontScale = settings.fontScale;
    root.classList.toggle('reduced-motion', settings.reducedMotion);
  }, [settings.fontScale, settings.reducedMotion]);

  return (
    <div
      className="min-h-screen lg:app-shell-grid"
      style={{ ['--sidebar-width' as string]: settings.sidebarCollapsed ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded }}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        {t('common.skipToContent')}
      </a>

      <Sidebar />

      <div className="flex min-h-screen min-w-0 flex-col">
        <Topbar />
        <Suspense fallback={null}>
          <RoadmapReturnBanner />
        </Suspense>
        <main id="main-content" className={cn('flex-1 px-3 pb-24 pt-4 sm:px-5 sm:pt-6 lg:pb-10')}>
          {children}
        </main>
        <footer className="no-print hidden border-t border-border/70 px-5 py-4 text-[11px] text-muted-foreground lg:block">
          <span>AI Learning Hub{env.useMock ? ` · ${t('roles.demoModeHint')}` : ''}</span>
        </footer>
      </div>

      <MobileSidebar />
      <MobileNav />
      <GlobalSearch />
      <SessionExpiryListener />
      {/* AI cố vấn: nút nhẹ luôn có; khung chat chỉ tải khi mở (mốc 3, mục 1) */}
      <AdvisorWidgetLauncher />
      {advisorWidgetOpen ? <AdvisorWidgetMount /> : null}
      {/* Nhắc \"Bạn còn đang học không?\" khi phát hiện không tương tác (mục 7) */}
      <IdleWarningDialog />
    </div>
  );
}
