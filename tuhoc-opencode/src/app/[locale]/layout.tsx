import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { env } from '@/lib/env';
import { routing, type AppLocale } from '@/i18n/routing';
import { messagesForPath } from '@/i18n/route-messages';
import { AppProviders } from '@/components/providers/app-providers';
import '../globals.css';

type LocaleLayoutProps = {
  children: ReactNode;
  params: { locale: string };
};

/**
 * CSP dùng nonce sinh theo từng request. HTML dựng tĩnh ở build sẽ giữ nonce
 * cũ và bị trình duyệt chặn khi phục vụ với nonce mới, nên toàn bộ cây locale
 * phải render động. Đổi lại, nonce không bao giờ bị “đóng băng” trong HTML.
 */
export const dynamic = 'force-dynamic';

/** Vẫn khai báo locale hợp lệ để next-intl/Next kiểm tra tham số. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params: { locale } }: LocaleLayoutProps): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'common' });

  return {
    metadataBase: new URL(env.appUrl),
    title: {
      default: `${env.appName} · ${t('tagline')}`,
      template: `%s · ${env.appName}`,
    },
    description: t('tagline'),
    applicationName: env.appName,
    manifest: '/manifest.webmanifest',
    appleWebApp: {
      title: env.appName,
      statusBarStyle: 'default',
    },
    other: {
      'mobile-web-app-capable': 'yes',
    },
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/icons/icon.svg', type: 'image/svg+xml' },
      ],
      apple: [{ url: '/icons/icon-maskable.svg', type: 'image/svg+xml' }],
    },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f8fc' },
    { media: '(prefers-color-scheme: dark)', color: '#0a1122' },
  ],
};

/**
 * Layout gốc theo ngôn ngữ: dựng <html>/<body>, nạp thông điệp i18n cho yêu cầu
 * hiện tại và bọc toàn bộ cây ứng dụng trong AppProviders.
 *
 * `src/app/layout.tsx` chỉ là lớp chuyển tiếp nên mọi thẻ cấp tài liệu nằm ở đây.
 */
export default async function LocaleLayout({ children, params: { locale } }: LocaleLayoutProps) {
  if (!routing.locales.includes(locale as AppLocale)) {
    notFound();
  }

  // Bật chế độ kết xuất tĩnh cho layout/phân đoạn con (next-intl ≥ 3.22).
  setRequestLocale(locale);

  /*
   * Chỉ gửi namespace của tuyến hiện tại + namespace lõi của app shell.
   * Trước 8c, toàn bộ vi.json/en.json (~178–210 kB thô) được serialize vào RSC
   * payload của mọi trang, làm tăng thời gian parse/hydrate.
   */
  const pathname = headers().get('x-pathname');
  const nonce = headers().get('x-nonce') ?? undefined;
  const messages = messagesForPath(await getMessages(), pathname);

  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        className="min-h-screen bg-background font-sans text-foreground antialiased"
        suppressHydrationWarning
      >
        <AppProviders locale={locale} messages={messages} nonce={nonce}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
