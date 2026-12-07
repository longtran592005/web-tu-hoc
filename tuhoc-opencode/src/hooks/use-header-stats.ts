'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { env } from '@/lib/env';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { http } from '@/services/http-client';
import { useAuth } from '@/hooks/use-auth';

export interface HeaderStatsData {
  showGamification: boolean;
  xp: number | null;
  level: number | null;
  levelName: string | null;
  nextLevelXp: number | null;
  xpToNextLevel: number | null;
  streak: number | null;
  todayStudyMinutes: number;
  dueFlashcardsToday: number | null;
  aiQuotaUsed: number;
  aiQuotaLimit: number;
  aiQuotaRemaining: number;
}

export const HEADER_STATS_KEY = ['me', 'header-stats'] as const;
const CHANNEL_NAME = 'alh-header-stats';

export function notifyHeaderStatsChanged(queryClient?: QueryClient): void {
  if (queryClient) {
    void queryClient.invalidateQueries({ queryKey: HEADER_STATS_KEY });
    void queryClient.invalidateQueries({ queryKey: ['gamification', 'rewards'] });
    void queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] });
    void queryClient.invalidateQueries({ queryKey: ['flashcards', 'due-summary'] });
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: 'refresh', ts: Date.now() });
      bc.close();
    }
    window.localStorage.setItem('alh:header_stats_sync', String(Date.now()));
  } catch {
    // Ignore storage/channel errors
  }
}

export function useHeaderStats() {
  const { isAuthenticated, role } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'alh:header_stats_sync') {
        void queryClient.invalidateQueries({ queryKey: HEADER_STATS_KEY });
      }
    };
    window.addEventListener('storage', onStorage);
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = () => {
          void queryClient.invalidateQueries({ queryKey: HEADER_STATS_KEY });
        };
      }
    } catch {
      // Ignore
    }
    return () => {
      window.removeEventListener('storage', onStorage);
      bc?.close();
    };
  }, [queryClient]);

  return useQuery<HeaderStatsData>({
    queryKey: [...HEADER_STATS_KEY, role ?? 'anon'],
    enabled: isAuthenticated && !env.useMock,
    staleTime: QUERY_STALE_TIME.short,
    queryFn: () => http.get<HeaderStatsData>('/me/header-stats'),
  });
}
