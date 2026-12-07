import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherModerationView } from '@/components/features/teacher/teacher-moderation-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.moderation');
  return { title: t('title') };
}

export default function TeacherModerationPage() {
  return <TeacherModerationView />;
}
