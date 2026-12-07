import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherQuestionsView } from '@/components/features/teacher/teacher-questions-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('teacherQuestions') };
}

export default function TeacherQuestionsPage() {
  return <TeacherQuestionsView />;
}
