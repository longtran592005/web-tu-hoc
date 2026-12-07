'use client';

import dynamic from 'next/dynamic';
import { AdvisorSkeleton } from '@/components/common/skeletons';

/** Nạp view AI cố vấn sau khi khung trang hiển thị (Mốc 8b — First Load JS). */
const AdvisorView = dynamic(
  () => import('@/components/features/advisor/advisor-view').then((module) => module.AdvisorView),
  { ssr: false, loading: AdvisorSkeleton },
);

export function AdvisorPageClient() {
  return <AdvisorView />;
}
