import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ForumView } from '@/components/features/forum/forum-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('forum');
  return { title: t('metaTitle') };
}

/** Sàn hỏi-đáp toàn khoá (mốc 6, mục 3). */
export default function ForumPage() {
  return <ForumView />;
}
