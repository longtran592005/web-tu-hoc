import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RoadmapPageClient } from './roadmap-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('roadmap');
  return { title: t('title'), description: t('subtitle') };
}

/** Lộ trình học cá nhân hoá theo lĩnh vực chuẩn (CURRICULUM-1) và theo mục tiêu. */
export default function RoadmapPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-xl bg-muted animate-pulse" />}>
      <RoadmapPageClient />
    </Suspense>
  );
}
