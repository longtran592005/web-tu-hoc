import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QuizPageClient } from './quiz-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('quiz');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang luyện tập và thi thử trắc nghiệm (mốc 4, mục 2). */
export default function QuizPage() {
  return <QuizPageClient />;
}
