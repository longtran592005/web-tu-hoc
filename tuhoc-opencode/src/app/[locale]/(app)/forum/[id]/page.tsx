import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QuestionDetailView } from '@/components/features/forum/question-detail-view';

interface Props {
  params: { id: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('forum');
  return { title: `${t('detailMetaTitle')} #${params.id}` };
}

/** Trang chi tiết câu hỏi diễn đàn (mốc 6, mục 3). */
export default function ForumQuestionPage({ params }: Props) {
  /* Next 14: `params` là object đồng bộ */
  return <QuestionDetailView questionId={params.id} />;
}
