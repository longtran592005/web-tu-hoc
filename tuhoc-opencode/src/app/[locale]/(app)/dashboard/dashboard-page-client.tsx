'use client';

import dynamic from 'next/dynamic';
import { DashboardSkeleton } from '@/components/common/skeletons';

/** Dashboard nạp sau khung trang; biểu đồ/Recharts tiếp tục nạp sau dữ liệu. */
const DashboardView = dynamic(
  () => import('@/components/features/dashboard/dashboard-view').then((module) => module.DashboardView),
  { ssr: false, loading: DashboardSkeleton },
);

export function DashboardPageClient() {
  return <DashboardView />;
}
