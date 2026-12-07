import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherDashboardView } from '@/components/features/teacher/teacher-dashboard-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.dashboard');
  return { title: t('title') };
}

export default function TeacherPage() {
  return <TeacherDashboardView />;
}
