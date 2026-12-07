import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherAtRiskView } from '@/components/features/teacher/teacher-at-risk-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.atRisk');
  return { title: t('title') };
}

export default function TeacherAtRiskPage() {
  return <TeacherAtRiskView />;
}
