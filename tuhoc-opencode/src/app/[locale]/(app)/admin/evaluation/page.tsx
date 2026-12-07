import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminEvaluationView } from '@/components/features/admin/admin-evaluation-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.evaluation');
  return { title: t('title') };
}

export default function AdminEvaluationPage() {
  return <AdminEvaluationView />;
}
