'use client';

import dynamic from 'next/dynamic';
import { PageLoading } from '@/components/common/skeletons';

const QuizView = dynamic(
  () => import('@/components/features/quiz/quiz-view').then((module) => module.QuizView),
  { ssr: false, loading: PageLoading },
);

export function QuizPageClient() {
  return <QuizView />;
}
