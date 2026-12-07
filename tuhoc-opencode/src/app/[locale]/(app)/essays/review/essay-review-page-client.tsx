'use client';

import dynamic from 'next/dynamic';
import { PageLoading } from '@/components/common/skeletons';

const EssayReviewView = dynamic(
  () => import('@/components/features/essays/essay-review-view').then((module) => module.EssayReviewView),
  { ssr: false, loading: PageLoading },
);

export function EssayReviewPageClient() {
  return <EssayReviewView />;
}
