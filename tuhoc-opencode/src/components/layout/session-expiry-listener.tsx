'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { SESSION_EXPIRED_EVENT } from '@/lib/constants';
import { useAuthStore } from '@/stores/auth.store';
import { toast } from 'sonner';

/**
 * Xử lý phiên backend hết hạn (HTTP 401).
 *
 * `http-client` phát sự kiện thay vì tự chuyển trang để tránh phụ thuộc vòng.
 * Listener xoá sạch phiên cục bộ (mock session/state) rồi đưa người dùng về
 * trang đăng nhập kèm thông báo — không giữ dữ liệu cá nhân của tài khoản cũ.
 */
export function SessionExpiryListener() {
  const t = useTranslations('auth');
  const router = useRouter();
  const clearSession = useAuthStore((state) => state.clearSession);

  useEffect(() => {
    let handled = false;
    const handleExpired = () => {
      if (handled) return;
      handled = true;
      clearSession();
      toast.error(t('sessionExpired'));
      router.replace('/login');
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, [clearSession, router, t]);

  return null;
}
