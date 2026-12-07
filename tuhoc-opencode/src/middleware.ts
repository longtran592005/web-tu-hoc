import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { routing, type AppLocale } from '@/i18n/routing';
import { env } from '@/lib/env';

/**
 * Middleware kết hợp:
 *  1. next-intl: chuẩn hoá tiền tố ngôn ngữ (/vi, /en).
 *  2. Chặn route theo phiên đăng nhập.
 *
 * Lưu ý: ở chế độ mock (NEXT_PUBLIC_USE_MOCK=true) KHÔNG thể kiểm tra phiên ở
 * middleware vì phiên mock nằm trong sessionStorage của trình duyệt. Vì vậy
 * việc bảo vệ route được thực hiện ở client bằng <RequireAuth>. Khi chuyển sang
 * chế độ thật, backend đặt cookie httpOnly và middleware sẽ chặn tại đây.
 */

const intlMiddleware = createMiddleware(routing);

/** Tên cookie phiên do backend thật đặt (httpOnly) */
const SESSION_COOKIE = 'alh_session';

/** Các trang không cần đăng nhập (không tính tiền tố ngôn ngữ) */
const PUBLIC_ROUTES = ['/login', '/register', '/forgot-password'];

/** Nguồn API thật để CSP cho phép `fetch` (không nới rộng ngoài origin này). */
const API_ORIGIN = (() => {
  try {
    return new URL(env.apiUrl).origin;
  } catch {
    return '';
  }
})();

/**
 * CSP nghiêm ngặt theo nonce.
 *
 * - `strict-dynamic` + nonce cho phép các script Next.js tự chèn mà không cần
 *   `unsafe-inline`; script người dùng chèn từ Markdown vẫn bị chặn.
 * - `wasm-unsafe-eval` cần cho sql.js (WebAssembly); Monaco/PDF.js dùng worker
 *   cùng origin hoặc blob.
 * - `frame-src` chỉ mở YouTube để IFrame bài giảng hoạt động.
 *
 * next-themes chèn một script inline **không có nonce** để chống nháy theme.
 * Script đó là hằng số theo cấu hình (`attribute=class`, `storageKey=alh:theme`,
 * `defaultTheme=system`, `enableSystem`, `enableColorScheme`) nên được cho phép
 * bằng hash thay vì mở `'unsafe-inline'`. Nếu đổi cấu hình theme, cập nhật hash
 * (xem `docs/SECURITY_AUDIT.md`).
 */
export const THEME_INIT_SCRIPT_HASH = "'sha256-4sLjVttpz+zGl8p8I3/zPpMstbjMhCQKRgvgAtxjmbk='";
/** Hash inline script do next-themes sinh ở chế độ dev hoặc môi trường client */
export const THEME_DEV_SCRIPT_HASH = "'sha256-EA1iIa5C544ms+ol/vbM4J7YtEaX1X7G6sLbqo3FUG4='";

export function buildContentSecurityPolicy(nonce: string): string {
  const isDev = process.env.NODE_ENV !== 'production';
  const connectSources = ["'self'", 'blob:', 'data:', 'https://www.youtube.com', 'https://i.ytimg.com'];
  if (API_ORIGIN) connectSources.push(API_ORIGIN);

  return [
    "default-src 'self'",
    [
      "script-src 'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      "'wasm-unsafe-eval'",
      THEME_INIT_SCRIPT_HASH,
      THEME_DEV_SCRIPT_HASH,
      ...(isDev ? ["'unsafe-eval'"] : []),
    ].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://img.youtube.com https://i.ytimg.com https://images.unsplash.com https://ui-avatars.com https://picsum.photos https://fastly.picsum.photos",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(' ')}`,
    "media-src 'self' blob: data:",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function withSecurityHeaders(response: NextResponse, csp: string): NextResponse {
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return response;
}

export default function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildContentSecurityPolicy(nonce);

  /* Next.js đọc CSP từ request header để gắn nonce vào các script do nó sinh ra. */
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  /* Cho server layout biết tuyến hiện tại để chỉ gửi namespace i18n cần thiết. */
  requestHeaders.set('x-pathname', request.nextUrl.pathname);
  const requestWithNonce = new NextRequest(request, { headers: requestHeaders });
  const response = withSecurityHeaders(intlMiddleware(requestWithNonce), csp);

  if (env.useMock) return response;

  const { pathname } = request.nextUrl;
  const segments = pathname.split('/').filter(Boolean);
  const locale = routing.locales.includes(segments[0] as AppLocale)
    ? (segments[0] as AppLocale)
    : routing.defaultLocale;
  const route = `/${segments.slice(1).join('/')}`;

  const isPublic = PUBLIC_ROUTES.some((publicRoute) => route === publicRoute || route.startsWith(`${publicRoute}/`));
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (!isPublic && route !== '/' && !hasSession) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = `/${locale}/login`;
    loginUrl.search = `?next=${encodeURIComponent(pathname)}`;
    return withSecurityHeaders(NextResponse.redirect(loginUrl), csp);
  }

  if (isPublic && hasSession) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = `/${locale}/dashboard`;
    homeUrl.search = '';
    return withSecurityHeaders(NextResponse.redirect(homeUrl), csp);
  }

  return response;
}

export const config = {
  // Bỏ qua API, file tĩnh của Next, tệp có phần mở rộng và các thư mục nội bộ
  matcher: ['/((?!api|_next|_vercel|icons|.*\\..*).*)'],
};
