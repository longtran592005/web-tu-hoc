'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { quotaLevel, quotaUsedRatio, secondsUntilReset } from '@/lib/ai-quota';
import { aiService } from '@/services';
import type { QuotaState } from '@/types';

export interface UseAiQuotaResult {
  quota?: QuotaState;
  isLoading: boolean;
  /** Mức còn lại để đổi màu chip */
  level: ReturnType<typeof quotaLevel>;
  /** 0-1, dùng cho thanh tiến trình */
  usedRatio: number;
  /** Giây còn lại tới lần làm mới (đồng hồ đếm ngược, cập nhật mỗi giây) */
  secondsToReset: number;
  /** Buộc đọc lại quota ngay (sau mỗi lượt tốn quota) */
  refresh: () => void;
}

/**
 * Quota AI của người dùng (mốc 3, mục 7).
 *
 * Quota được tính theo ngày giờ Việt Nam; `secondsToReset` đếm ngược tới 00:00 giờ
 * Việt Nam và tự làm mới chip khi qua ngày mới. Mọi hành động tốn lượt đều gọi
 * `refresh()` để chip và thanh tiến trình đổi ngay.
 */
export function useAiQuota(enabled = true): UseAiQuotaResult {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'quota-state'],
    queryFn: () => aiService.getQuotaState(),
    staleTime: QUERY_STALE_TIME.short,
    enabled,
  });

  const [secondsToReset, setSecondsToReset] = useState(() => (data ? secondsUntilReset(data) : 0));

  useEffect(() => {
    if (!data) return;
    const tick = () => setSecondsToReset(secondsUntilReset(data));
    tick();
    const timer = window.setInterval(tick, 1_000);
    return () => window.clearInterval(timer);
  }, [data]);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['ai', 'quota-state'] });
    void queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] });
  }, [queryClient]);

  return {
    quota: data,
    isLoading,
    level: data ? quotaLevel(data) : 'ok',
    usedRatio: data ? quotaUsedRatio(data) : 0,
    secondsToReset,
    refresh,
  };
}
