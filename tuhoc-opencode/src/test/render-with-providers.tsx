import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { TooltipProvider } from '@/components/ui/tooltip';
import vi from '@/messages/vi.json';

/**
 * Bọc component trong các provider cần thiết để kiểm thử ở môi trường jsdom:
 * `QueryClientProvider` (TanStack Query), `NextIntlClientProvider` (tiếng Việt mặc
 * định) và `TooltipProvider` của Radix.
 */
export function renderWithProviders(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  function Wrapper({ children }: { children: ReactNode }) {
    /* Mỗi lần render một client riêng để test không dùng chung cache */
    const [client] = useState(
      () =>
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
        }),
    );
    return (
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="vi" messages={vi}>
          <TooltipProvider delayDuration={0}>{children}</TooltipProvider>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...options });
}
