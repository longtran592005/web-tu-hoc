import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminCoursesView } from '@/components/features/admin/admin-courses-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.courses');
  return { title: t('title') };
}

export default function AdminCoursesPage() {
  return <AdminCoursesView />;
}
