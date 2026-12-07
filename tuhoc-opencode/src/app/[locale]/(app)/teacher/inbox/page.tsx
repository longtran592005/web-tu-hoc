import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherInboxView } from '@/components/features/teacher/teacher-inbox-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.inbox');
  return { title: t('title') };
}

export default function TeacherInboxPage() {
  return <TeacherInboxView />;
}
