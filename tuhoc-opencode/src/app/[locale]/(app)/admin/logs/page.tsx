import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminLogsView } from '@/components/features/admin/admin-logs-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.logs');
  return { title: t('title') };
}

export default function AdminLogsPage() {
  return <AdminLogsView />;
}
