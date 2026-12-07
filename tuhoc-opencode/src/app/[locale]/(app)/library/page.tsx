import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LibraryPageClient } from './library-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('library');
  return { title: t('title') };
}

/** Trang Thư viện học liệu (mục 2 mốc 2). */
export default function LibraryPage() {
  return <LibraryPageClient />;
}
