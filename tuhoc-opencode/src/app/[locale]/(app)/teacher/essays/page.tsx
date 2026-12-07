import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeacherEssaysView } from '@/components/features/teacher/teacher-essays-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('essays') };
}

export default function TeacherEssaysPage() {
  return <TeacherEssaysView />;
}
