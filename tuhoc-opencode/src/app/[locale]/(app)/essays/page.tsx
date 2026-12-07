import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EssaysView } from '@/components/features/essays/essays-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('essays');
  return { title: t('title'), description: t('subtitle') };
}

/** Danh sách đề bài tự luận (mốc 5, mục 5). */
export default function EssaysPage() {
  return <EssaysView />;
}
