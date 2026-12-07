import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FlashcardsView } from '@/components/features/flashcards/flashcards-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('flashcards');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang Flashcard + ôn tập theo lịch SM-2 (mốc 4, mục 1). */
export default function FlashcardsPage() {
  return <FlashcardsView />;
}
