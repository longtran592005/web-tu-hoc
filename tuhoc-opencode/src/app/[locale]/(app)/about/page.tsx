import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AboutView } from '@/components/features/about/about-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('about');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang Giới thiệu trường Đại học Thái Bình (/about). */
export default function AboutPage() {
  return <AboutView />;
}

