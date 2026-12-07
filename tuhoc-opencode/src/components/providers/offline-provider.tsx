'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { WifiOff, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { offlineQueue } from '@/lib/storage';
import { studyService } from '@/services/study.service';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import type { StudyHeartbeatPayload } from '@/types';

/**
 * Theo dõi trạng thái mạng, hiển thị banner ngoại tuyến và tự động đồng bộ
 * hàng đợi heartbeat học tập khi có mạng trở lại.
 */
export function OfflineProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('offline');
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);

  useEffect(() => {
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    setQueued(offlineQueue.size());

    const handleOnline = () => {
      setOnline(true);
      toast.success(t('backOnline'));
      void syncQueue();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    async function syncQueue() {
      const items = offlineQueue.all();
      if (items.length === 0) return;
      try {
        const payloads = items.map((item) => item.payload as StudyHeartbeatPayload);
        const { synced } = await studyService.syncOfflineHeartbeats(payloads);
        offlineQueue.replaceAll(items.slice(synced));
        setQueued(offlineQueue.size());
        if (synced > 0) toast.success(t('syncSuccess', { count: synced }));
      } catch {
        // sẽ thử lại khi có sự kiện online tiếp theo
      }
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {children}
      {!online ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-16 z-[60] mx-auto flex w-[calc(100%-2rem)] max-w-md items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning-foreground shadow-elevated backdrop-blur md:bottom-4"
        >
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-medium">{t('banner')}</p>
            <p className="text-xs opacity-80">{t('message')}</p>
          </div>
          {queued > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const items = offlineQueue.all();
                void studyService.syncOfflineHeartbeats(items.map((item) => item.payload as StudyHeartbeatPayload)).then(({ synced }) => {
                  offlineQueue.replaceAll(items.slice(synced));
                  setQueued(offlineQueue.size());
                });
              }}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {t('queuedItems', { count: queued })}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** Biểu tượng dùng lại ở nơi khác (giữ import gọn) */
export { CheckCircle2 };
