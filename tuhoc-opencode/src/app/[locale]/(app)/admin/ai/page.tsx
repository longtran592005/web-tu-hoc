import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminAiPageClient } from './admin-ai-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.ai');
  return { title: t('title') };
}

export default function AdminAiPage() {
  return <AdminAiPageClient />;
}
