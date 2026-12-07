import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlacementSessionView } from '@/components/features/placement/placement-session-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('placement.session');
  return { title: t('metaTitle') };
}

/** Làm bài kiểm tra đầu vào thích ứng (mốc 4, mục 3) — làm tiếp được sau khi thoát. */
export default function PlacementSessionPage({ params }: { params: { testId: string } }) {
  return <PlacementSessionView testId={params.testId} />;
}
