import type { ReactNode } from 'react';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { RequireAuth } from '@/components/common/require-auth';
import { StubNotice } from '@/components/common/stub-notice';
import { AppShell } from '@/components/layout/app-shell';
import { RouteMessagesBoundary } from '@/components/providers/route-messages-boundary';

/**
 * Layout khu vực đã đăng nhập.
 *
 * `RequireAuth` khôi phục phiên rồi chuyển hướng khi cần; `AppShell` dựng
 * sidebar/topbar/bottom-nav; `ErrorBoundary` cô lập lỗi ở từng trang để không
 * làm hỏng cả khung ứng dụng.
 */
export default function AppLayout({
  children,
  params: { locale },
}: {
  children: ReactNode;
  params: { locale: string };
}) {
  return (
    <RequireAuth>
      <AppShell>
        <ErrorBoundary>
          <StubNotice />
          <RouteMessagesBoundary locale={locale}>{children}</RouteMessagesBoundary>
        </ErrorBoundary>
      </AppShell>
    </RequireAuth>
  );
}
