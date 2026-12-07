import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EssayDetailView } from '@/components/features/essays/essay-detail-view';

interface PageProps {
  params: { locale: string; assignmentId: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const t = await getTranslations('essays.detail');
  return { title: t('metaTitle'), description: t('metaDescription') };
}

/** Trang một đề tự luận: soạn bài, tự kiểm tra, phản hồi AI, điểm chính thức (mốc 5, mục 5). */
export default function EssayDetailPage({ params }: PageProps) {
  return <EssayDetailView assignmentId={params.assignmentId} />;
}
