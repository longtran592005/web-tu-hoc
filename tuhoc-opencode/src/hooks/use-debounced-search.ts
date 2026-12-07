'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useSearchParams } from 'next/navigation';

export interface UseDebouncedSearchOptions {
  /** Tên tham số trên URL (mặc định: `q`) */
  paramName?: string;
  /** Độ trễ debounce (ms, mặc định: 250) */
  delayMs?: number;
  /** Callback gọi mỗi khi giá trị debounced thay đổi (ví dụ reset page = 1) */
  onDebouncedChange?: (value: string) => void;
  /** Bật đồng bộ lên URL query (mặc định: true) */
  syncUrl?: boolean;
}

/**
 * Hook tìm kiếm chuẩn dùng chung cho toàn web:
 * - Giữ state gõ tức thì (`query`) cho `<Input>` không bị giật
 * - Trả `debouncedQuery` sau `delayMs` để gọi API / lọc danh sách
 * - Đồng bộ `paramName` lên URL query để F5 / quay lại không mất trạng thái
 */
export function useDebouncedSearch(options: UseDebouncedSearchOptions = {}) {
  const {
    paramName = 'q',
    delayMs = 250,
    onDebouncedChange,
    syncUrl = true,
  } = options;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialFromUrl = syncUrl ? (searchParams?.get(paramName) ?? '') : '';
  const [query, setQueryState] = useState(initialFromUrl);
  const [debouncedQuery, setDebouncedQuery] = useState(initialFromUrl);
  const firstRunRef = useRef(true);
  const onChangeRef = useRef(onDebouncedChange);
  onChangeRef.current = onDebouncedChange;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery((prev) => {
        if (prev !== query) {
          onChangeRef.current?.(query);
        }
        return query;
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [query, delayMs]);

  useEffect(() => {
    if (!syncUrl) return;
    if (firstRunRef.current) {
      firstRunRef.current = false;
      return;
    }
    const currentInUrl = searchParams.get(paramName) ?? '';
    const trimmed = debouncedQuery.trim();
    if (currentInUrl === trimmed) return;

    const next = new URLSearchParams(searchParams.toString());
    if (trimmed) {
      next.set(paramName, trimmed);
    } else {
      next.delete(paramName);
    }
    // Reset page param on search change if present
    if (next.has('page')) {
      next.set('page', '1');
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [debouncedQuery, paramName, pathname, router, searchParams, syncUrl]);

  const setQuery = useCallback((value: string) => {
    setQueryState(value);
  }, []);

  const clear = useCallback(() => {
    setQueryState('');
    setDebouncedQuery('');
    onChangeRef.current?.('');
  }, []);

  return { query, setQuery, debouncedQuery, clear };
}
