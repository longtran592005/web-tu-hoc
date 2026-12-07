import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { StatsView } from '@/components/features/stats/stats-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('stats');
  return { title: t('title') };
}

/** Trang thống kê thời gian học (mục 2.5). */
export default function StatsPage() {
  return <StatsView />;
}
