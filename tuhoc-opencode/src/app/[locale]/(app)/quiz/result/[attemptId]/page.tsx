import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QuizResultView } from '@/components/features/quiz/quiz-result-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('quiz.result');
  return { title: t('metaTitle') };
}

/** Kết quả luyện tập/thi thử: radar theo chủ đề, xem lại từng câu, đưa câu sai đi ôn. */
export default function QuizResultPage({ params }: { params: { attemptId: string } }) {
  return <QuizResultView attemptId={params.attemptId} />;
}
