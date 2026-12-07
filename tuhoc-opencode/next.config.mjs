import createNextIntlPlugin from 'next-intl/plugin';

if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_USE_MOCK !== 'true') {
  console.warn(
    '\n\x1b[33m\x1b[1m⚠️  [CẢNH BÁO HIỆU NĂNG] Bạn đang chạy next dev (NODE_ENV=development, USE_MOCK=false).\n' +
    '   next dev rất chậm do Fast Refresh, dev sourcemap và unoptimized bundles.\n' +
    '   Hãy dùng `npm run serve:prod` để chạy bản production tối ưu cho người dùng!\x1b[0m\n'
  );
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: process.env.DOCKER_BUILD === '1' ? 'standalone' : undefined,
  eslint: {
    // Lint được chạy riêng bằng `npm run lint`
    ignoreDuringBuilds: true,
  },
  async headers() {
    return [
      {
        // Header an toàn cho mọi route. CSP có nonce được thêm ở middleware vì
        // Next.js cần nonce mới cho từng request (trang tĩnh vẫn nhận qua middleware).
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), autoplay=*, encrypted-media=*, picture-in-picture=*, fullscreen=*',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
        ],
      },
      {
        // Service worker phải luôn được kiểm tra mới và chỉ có hiệu lực trong scope '/'
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      {
        /*
         * Trang offline là tệp tĩnh trong public/, không đi qua middleware nên
         * không có nonce. Dùng CSP tĩnh: script bên ngoài cùng origin, không có
         * 'unsafe-inline' / 'unsafe-eval' cho script. Inline <style> vẫn cần
         * style-src 'unsafe-inline' (không ảnh hưởng script).
         */
        source: '/offline.html',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'img.youtube.com' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'ui-avatars.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
    ],
  },
  webpack: (config, { isServer }) => {
    // pdfjs-dist (dùng bởi react-pdf) tham chiếu module `canvas` của Node.
    // Ở môi trường browser ta thay bằng module rỗng.
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false,
    };

    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };

      /* `monaco-editor` (bản ESM) chứa `new URL('../../common/services/editorWebWorkerMain.js',
         import.meta.url)` — đường dự phòng chỉ dùng khi KHÔNG cấu hình
         `MonacoEnvironment.getWorker`. Webpack coi đó là asset nên sao chép nguyên mã ESM
         vào `static/media/…`, rồi Terser không phân tích được
         (“'import', and 'export' cannot be used outside of module code”) ⇒ `next build` lỗi.
         Ứng dụng đã tự cấu hình worker của Monaco (xem `code-editor-inner.tsx`) nên chỉ cần
         tắt việc xử lý `new URL()` cho RIÊNG các tệp của monaco-editor; worker của ứng dụng
         (`js-sandbox.worker.ts`, `lib/monaco/*.worker.ts`) không bị ảnh hưởng. */
      config.module.rules.push({
        test: /[\\/]node_modules[\\/]monaco-editor[\\/]/,
        parser: { url: false },
      });

      if (config.optimization && config.optimization.splitChunks) {
        config.optimization.splitChunks.minSize = 30000;
        config.optimization.splitChunks.maxInitialRequests = 25;
      }
    }

    return config;
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
  async rewrites() {
    if (process.env.VERCEL) {
      return [];
    }
    const backendUrl = process.env.INTERNAL_API_URL || 'http://localhost:8080';
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`,
      },
      {
        source: '/docs',
        destination: `${backendUrl}/docs`,
      },
      {
        source: '/openapi.json',
        destination: `${backendUrl}/openapi.json`,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
