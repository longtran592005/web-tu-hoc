'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { AppError, isAppError } from '@/lib/errors';

/**
 * TanStack Query với cấu hình hợp lý cho ứng dụng học tập:
 * - `staleTime` vừa phải để giảm số lần gọi API.
 * - Không tự refetch khi đổi cửa sổ (đỡ tốn quota AI/backend).
 * - Không retry với lỗi 4xx (trừ khi là lỗi mạng).
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: QUERY_STALE_TIME.medium,
            gcTime: QUERY_STALE_TIME.static,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
              const appError = isAppError(error) ? error : (error as AppError);
              if (appError && typeof appError === 'object') {
                if ('status' in appError && typeof appError.status === 'number') {
                  // Không thử lại với lỗi client 4xx hoặc endpoint chưa cài đặt 501
                  if (appError.status >= 400 && appError.status < 500) return false;
                  if (appError.status === 501) return false;
                }
                if ('code' in appError && (appError.code === 'NOT_IMPLEMENTED' || appError.code === 'UNAUTHORIZED')) {
                  return false;
                }
              }
              return failureCount < 2;
            },
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
