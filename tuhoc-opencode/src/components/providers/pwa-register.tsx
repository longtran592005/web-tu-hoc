'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

/**
 * Đăng ký service worker cho PWA.
 * Chỉ hoạt động trên production và khi trình duyệt hỗ trợ.
 */
export function PwaRegister() {
  const t = useTranslations('pwa');

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return;

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        registration.addEventListener('updatefound', () => {
          toast.info(t('updateAvailable'));
        });
      } catch {
        // Bỏ qua: PWA là tính năng tăng cường, không ảnh hưởng chức năng chính
      }
    };

    void register();
  }, [t]);

  return null;
}
