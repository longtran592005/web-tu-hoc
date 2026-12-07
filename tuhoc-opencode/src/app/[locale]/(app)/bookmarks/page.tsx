import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { BookmarksView } from '@/components/features/bookmarks/bookmarks-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('bookmarks');
  return { title: t('title') };
}

/** Trang danh sách điểm ghi nhớ theo tài khoản (Bổ sung C). */
export default function BookmarksPage() {
  return <BookmarksView />;
}
