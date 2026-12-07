import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CareerView } from '@/components/features/career/career-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('career');
  return { title: t('title'), description: t('subtitle') };
}

/** Cố vấn nghề nghiệp: khảo sát ngắn, mức phù hợp từng hướng và lộ trình gợi ý (mốc 4, mục 6). */
export default function CareerPage() {
  return <CareerView />;
}
