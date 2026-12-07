'use client';

import dynamic from 'next/dynamic';
import { PageLoading } from '@/components/common/skeletons';

const AdminAiCostView = dynamic(
  () => import('@/components/features/admin/admin-ai-cost-view').then((module) => module.AdminAiCostView),
  { ssr: false, loading: PageLoading },
);

export function AdminAiPageClient() {
  return <AdminAiCostView />;
}
