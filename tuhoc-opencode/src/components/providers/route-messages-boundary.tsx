'use client';

import { useEffect, useState } from 'react';
import { NextIntlClientProvider, useMessages, type AbstractIntlMessages } from 'next-intl';
import { usePathname } from 'next/navigation';
import { PageLoading } from '@/components/common/skeletons';
import { ROUTE_NAMESPACES, routeKeyFromPathname } from '@/i18n/route-messages';

/**
 * Nạp bổ sung messages theo tuyến khi điều hướng phía client.
 *
 * App Router không render lại layout `[locale]` khi chuyển giữa các trang con,
 * nên messages của tuyến đầu tiên sẽ bị giữ nguyên. Trước 8c điều này làm các
 * trang sau hiện key thô (ví dụ `stats.sessions`). Thay vì gửi toàn bộ vi/en
 * xuống client, component này tải đúng tệp namespace của tuyến mới từ
 * `/messages/<locale>/<route>.json`, ghép với messages lõi đang có và chỉ render
 * nội dung trang sau khi đủ bản dịch.
 *
 * Chỉ nội dung trang bị thay bằng skeleton; sidebar/topbar của AppShell vẫn giữ
 * nguyên nên không có hiện tượng nháy toàn màn hình.
 */
const routeMessagesCache = new Map<string, AbstractIntlMessages>();
const fullMessagesCache = new Map<string, AbstractIntlMessages>();
let fullPreloadScheduled = false;

function preloadFullMessages(locale: string) {
  if (fullMessagesCache.has(locale) || fullPreloadScheduled) return;
  fullPreloadScheduled = true;
  fetch(`/messages/${encodeURIComponent(locale)}/full.json`)
    .then((response) => (response.ok ? response.json() : null))
    .then((full: AbstractIntlMessages | null) => {
      if (!full) return;
      fullMessagesCache.set(locale, full);
      for (const [rKey, namespaces] of Object.entries(ROUTE_NAMESPACES)) {
        const key = `${locale}:${rKey}`;
        if (!routeMessagesCache.has(key)) {
          const subset: AbstractIntlMessages = {};
          for (const ns of namespaces) {
            if (full[ns] !== undefined) subset[ns] = full[ns];
          }
          routeMessagesCache.set(key, subset);
        }
      }
    })
    .catch(() => {
      // Bỏ qua lỗi nạp trước ngầm
    });
}

export function RouteMessagesBoundary({
  locale,
  children,
}: {
  locale: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const parentMessages = useMessages();
  const routeKey = routeKeyFromPathname(pathname);
  const routeNamespaces = ROUTE_NAMESPACES[routeKey];
  const cacheKey = `${locale}:${routeKey}`;
  const [, rerender] = useState(0);

  useEffect(() => {
    // Kích hoạt nạp trước toàn bộ namespace khi trình duyệt nhàn rỗi
    if (typeof window !== 'undefined') {
      const timer = setTimeout(() => preloadFullMessages(locale), 150);
      return () => clearTimeout(timer);
    }
  }, [locale]);

  const parentHasRouteMessages =
    !routeNamespaces || routeNamespaces.every((namespace) => parentMessages[namespace] !== undefined);
  const routeMessages = routeMessagesCache.get(cacheKey);

  useEffect(() => {
    if (!routeNamespaces || parentHasRouteMessages || routeMessages !== undefined) return;

    let cancelled = false;
    fetch(`/messages/${encodeURIComponent(locale)}/${encodeURIComponent(routeKey)}.json`)
      .then((response) => (response.ok ? response.json() : null))
      .then((loaded: AbstractIntlMessages | null) => {
        if (cancelled) return;
        // Nếu không tải được (404/mạng), lưu object rỗng để không bị kẹt ở PageLoading
        routeMessagesCache.set(cacheKey, loaded ?? {});
        rerender((value) => value + 1);
      })
      .catch(() => {
        if (cancelled) return;
        routeMessagesCache.set(cacheKey, {});
        rerender((value) => value + 1);
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, locale, parentHasRouteMessages, routeKey, routeMessages, routeNamespaces]);

  if (!routeNamespaces || parentHasRouteMessages) return <>{children}</>;
  if (routeMessages === undefined) return <PageLoading />;

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ ...parentMessages, ...routeMessages }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  );
}
