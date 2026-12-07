import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlacementView } from '@/components/features/placement/placement-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('placement');
  return { title: t('title'), description: t('subtitle') };
}

/** Danh sách bài kiểm tra đầu vào theo môn + kết quả đã lưu (mốc 4, mục 3). */
export default function PlacementPage() {
  return <PlacementView />;
}
