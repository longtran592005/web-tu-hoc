import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CodeView } from '@/components/features/code/code-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('code');
  return { title: t('title'), description: t('subtitle') };
}

/** Danh sách bài luyện code có bộ lọc (mốc 5, mục 2). */
export default function CodePage() {
  return <CodeView />;
}
