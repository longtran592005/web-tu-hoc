'use client';

import dynamic from 'next/dynamic';
import { usePathname } from '@/i18n/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useAdvisorStore } from '@/stores/advisor.store';
import { AdvisorPanelSkeleton } from '@/components/common/skeletons';

/**
 * Chỉ được AppShell render khi `widgetOpen === true`, nhờ đó chunk chat không
 * nằm trong đường tải ban đầu của bất kỳ trang nào.
 */
const AdvisorWidget = dynamic(
  () => import('@/components/features/advisor/advisor-widget').then((module) => module.AdvisorWidget),
  { ssr: false, loading: AdvisorPanelSkeleton },
);

export function AdvisorWidgetMount() {
  const pathname = usePathname();
  const { role } = useAuth();
  const widgetOpen = useAdvisorStore((state) => state.widgetOpen);

  if (!widgetOpen || pathname.startsWith('/advisor') || role === 'admin') return null;
  return <AdvisorWidget />;
}
