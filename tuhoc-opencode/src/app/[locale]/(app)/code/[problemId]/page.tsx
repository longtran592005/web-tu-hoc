import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CodeProblemPageClient } from './code-problem-page-client';

interface PageProps {
  params: { locale: string; problemId: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const t = await getTranslations('code.workspace');
  return { title: t('metaTitle'), description: t('metaDescription') };
}

/** Trang luyện code một bài: đề bài + Monaco + chấm tự động (mốc 5, mục 3). */
export default function CodeProblemPage({ params }: PageProps) {
  return <CodeProblemPageClient problemId={params.problemId} />;
}
