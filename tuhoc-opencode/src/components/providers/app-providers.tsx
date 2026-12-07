'use client';

import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeProvider } from './theme-provider';
import { QueryProvider } from './query-provider';
import { OfflineProvider } from './offline-provider';
import { PwaRegister } from './pwa-register';
import { Toaster } from '@/components/ui/sonner';

/**
 * Gom toàn bộ provider phía client vào một chỗ.
 * Nhận `messages` và `locale` từ server layout để tránh lệch hydration.
 */
export function AppProviders({
  children,
  locale,
  messages,
  nonce,
}: {
  children: React.ReactNode;
  locale: string;
  messages: AbstractIntlMessages;
  nonce?: string;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Ho_Chi_Minh">
      <ThemeProvider nonce={nonce}>
        <QueryProvider>
          <TooltipProvider delayDuration={200}>
            <OfflineProvider>
              {children}
              <PwaRegister />
              <Toaster position="top-right" richColors closeButton />
            </OfflineProvider>
          </TooltipProvider>
        </QueryProvider>
      </ThemeProvider>
    </NextIntlClientProvider>
  );
}
