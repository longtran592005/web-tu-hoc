'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ComponentProps } from 'react';
import { STORAGE_KEYS } from '@/lib/constants';

/**
 * Bọc next-themes. Giao diện được điều khiển bằng class `dark` trên thẻ <html>
 * (đồng bộ với tailwind.config.ts: darkMode: ['class']).
 */
export function ThemeProvider({
  children,
  nonce,
  ...props
}: ComponentProps<typeof NextThemesProvider> & { nonce?: string }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey={STORAGE_KEYS.theme}
      nonce={nonce}
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
