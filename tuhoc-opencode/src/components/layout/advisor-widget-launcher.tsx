'use client';

import { useEffect, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useAdvisorStore } from '@/stores/advisor.store';
import { Button } from '@/components/ui/button';

/**
 * Nút mở AI cố vấn — phần duy nhất của widget nằm trong bundle đầu.
 *
 * Khung chat (react-markdown, KaTeX, highlight.js, service AI) chỉ được tải khi
 * người dùng thực sự bấm nút. Trước đây `AdvisorWidget` được dynamic-import ngay
 * khi AppShell render nên mọi trang vẫn phải tải toàn bộ chunk chat + mock DB.
 */
export function AdvisorWidgetLauncher() {
  const t = useTranslations('advisor.widget');
  const pathname = usePathname();
  const { role } = useAuth();
  const widgetOpen = useAdvisorStore((state) => state.widgetOpen);
  const setWidgetOpen = useAdvisorStore((state) => state.setWidgetOpen);
  const hydrate = useAdvisorStore((state) => state.hydrate);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    hydrate();
    setMounted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!mounted || widgetOpen || pathname.startsWith('/advisor') || role === 'admin') return null;

  return (
    <Button
      size="icon"
      className="fixed bottom-20 right-4 z-40 size-12 rounded-full shadow-lg lg:bottom-6"
      aria-label={t('open')}
      data-testid="advisor-widget-trigger"
      onClick={() => setWidgetOpen(true)}
    >
      <Sparkles className="size-5" aria-hidden="true" />
    </Button>
  );
}
