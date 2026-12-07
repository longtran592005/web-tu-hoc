'use client';

import dynamic from 'next/dynamic';
import { PageLoading } from '@/components/common/skeletons';

/** Thư viện có bộ lọc/ảo hoá/upload nặng — nạp sau khung trang. */
const LibraryView = dynamic(
  () => import('@/components/features/library/library-view').then((module) => module.LibraryView),
  { ssr: false, loading: PageLoading },
);

export function LibraryPageClient() {
  return <LibraryView />;
}
