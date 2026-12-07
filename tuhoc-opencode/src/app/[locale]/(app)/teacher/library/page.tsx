import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherLibraryView } from '@/components/features/teacher/teacher-library-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('teacherDocuments') };
}

export default function TeacherLibraryPage() {
  return <TeacherLibraryView />;
}
