import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdvisorPageClient } from './advisor-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('advisor');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang AI cố vấn học tập (mốc 3): chat có trích dẫn nguồn và tiết kiệm quota. */
export default function AdvisorPage() {
  return <AdvisorPageClient />;
}
