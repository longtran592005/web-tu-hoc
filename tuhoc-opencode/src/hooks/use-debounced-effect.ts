'use client';

import { useEffect, useRef } from 'react';

/**
 * Chạy một hiệu ứng **sau khi người dùng ngừng thao tác** `delayMs`.
 *
 * Dùng cho tự lưu bản nháp (mốc 5): bản nháp code theo (bài × ngôn ngữ) và bản
 * nháp bài tự luận đều lưu sau khi ngừng gõ, tránh ghi localStorage mỗi ký tự.
 *
 * Lần chạy đầu tiên bị bỏ qua (`skipFirst`) để không lưu ngay khi vừa nạp dữ liệu.
 */
export function useDebouncedEffect(
  effect: () => void,
  deps: unknown[],
  delayMs: number,
  options: { enabled?: boolean; skipFirst?: boolean } = {},
): void {
  const { enabled = true, skipFirst = true } = options;
  const effectRef = useRef(effect);
  const skippedRef = useRef(false);

  useEffect(() => {
    effectRef.current = effect;
  }, [effect]);

  useEffect(() => {
    if (!enabled) return;
    if (skipFirst && !skippedRef.current) {
      skippedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => effectRef.current(), delayMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, delayMs, skipFirst, ...deps]);
}
