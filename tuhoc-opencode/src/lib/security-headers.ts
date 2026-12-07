import { env } from '@/lib/env';

const API_ORIGIN = (() => {
  try {
    return new URL(env.apiUrl).origin;
  } catch {
    return '';
  }
})();

export const THEME_INIT_SCRIPT_HASH = "'sha256-4sLjVttpz+zGl8p8I3/zPpMstbjMhCQKRgvgAtxjmbk='";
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
