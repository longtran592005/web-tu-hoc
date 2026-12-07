import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QuizSessionView } from '@/components/features/quiz/quiz-session-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('quiz.session');
  return { title: t('metaTitle') };
}

/** Trình làm bài (luyện tập hoặc thi thử) — bản nháp sống qua F5. */
export default function QuizSessionPage({ params }: { params: { attemptId: string } }) {
  return <QuizSessionView attemptId={params.attemptId} />;
}
