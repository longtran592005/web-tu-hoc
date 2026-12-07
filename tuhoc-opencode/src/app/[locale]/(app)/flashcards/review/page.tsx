import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ReviewSessionView } from '@/components/features/flashcards/review-session-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('flashcards.session');
  return { title: t('metaTitle') };
}

/** Phiên ôn thẻ (mốc 4, mục 1): lật thẻ, 4 nút đánh giá kèm xem trước khoảng cách ôn. */
export default function ReviewSessionPage({
  searchParams,
}: {
  searchParams: { deckId?: string; mode?: string };
}) {
  return <ReviewSessionView initialDeckId={searchParams.deckId} initialMode={searchParams.mode} />;
}
