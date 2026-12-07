import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AchievementsView } from '@/components/features/gamification/achievements-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('gamification');
  return { title: t('title') };
}

/** Trang thành tích & XP (mốc 6, mục 1). */
export default function AchievementsPage() {
  return <AchievementsView />;
}
