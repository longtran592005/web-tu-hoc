import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DeckDetailView } from '@/components/features/flashcards/deck-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('flashcards.deck');
  return { title: t('metaTitle') };
}

/** Chi tiết một bộ thẻ: danh sách thẻ (ảo hoá), thêm/sửa/xoá, nhập/xuất CSV. */
export default function DeckDetailPage({ params }: { params: { deckId: string } }) {
  return <DeckDetailView deckId={params.deckId} />;
}
