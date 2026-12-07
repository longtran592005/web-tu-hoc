import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminAiConfigView } from '@/components/features/admin/admin-ai-config-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.aiConfig');
  return { title: t('title') };
}

export default function AdminAiConfigPage() {
  return <AdminAiConfigView />;
}
