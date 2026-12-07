/* eslint-disable no-undef */
/**
 * Service worker của AI Learning Hub (PWA).
 *
 * Nguyên tắc an toàn:
 * - Chỉ xử lý request GET cùng nguồn.
 * - Bỏ qua mọi request tới /api/* và các payload RSC của Next.js để tránh
 *   phục vụ dữ liệu cũ gây sai lệch trạng thái ứng dụng.
 * - Điều hướng (navigate): ưu tiên mạng, khi mất mạng thì dùng bản đã lưu,
 *   cuối cùng hiển thị trang ngoại tuyến.
 * - Tài nguyên tĩnh của Next.js (/ _next/static) và biểu tượng: cache-first.
 */

const VERSION = 'alh-v2';
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = '/offline.html';

/**
 * Chỉ cache điều hướng của các trang công khai. Mọi trang sau đăng nhập
 * (dashboard, profile, ghi chú, AI…) đi thẳng ra mạng và KHÔNG bao giờ được
 * ghi vào Cache Storage — tránh lưu dữ liệu cá nhân trên thiết bị dùng chung.
 */
const PUBLIC_NAV_PATHS = new Set([
  '/vi',
  '/en',
  '/vi/login',
  '/en/login',
  '/vi/register',
  '/en/register',
  '/vi/forgot-password',
  '/en/forgot-password',
]);

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-maskable.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) cache.put(request, response.clone());
  return response;
}

async function offlineFallback() {
  const offline = await caches.match(OFFLINE_URL);
  if (offline) return offline;
  return new Response('Bạn đang ngoại tuyến.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

async function handleNavigate(request) {
  const pathname = new URL(request.url).pathname;
  const isPublic = PUBLIC_NAV_PATHS.has(pathname);

  // Trang riêng tư: network-only, không đọc/ghi page cache.
  if (!isPublic) {
    try {
      return await fetch(request);
    } catch {
      return offlineFallback();
    }
  }

  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return offlineFallback();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  // Payload RSC của App Router: luôn đi thẳng ra mạng.
  if (request.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request));
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  }
});

/** Cho phép trang gửi thông báo đẩy thủ công (dùng ở mốc sau). */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/vi'));
});
