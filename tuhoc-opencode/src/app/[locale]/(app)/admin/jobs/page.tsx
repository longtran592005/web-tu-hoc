import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminJobsView } from '@/components/features/admin/admin-jobs-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.jobs');
  return { title: t('title') };
}

export default function AdminJobsPage() {
  return <AdminJobsView />;
}
