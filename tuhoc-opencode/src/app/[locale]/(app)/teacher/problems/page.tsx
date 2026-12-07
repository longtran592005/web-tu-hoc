import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherProblemsView } from '@/components/features/teacher/teacher-problems-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('teacherCode') };
}

export default function TeacherProblemsPage() {
  return <TeacherProblemsView />;
}
