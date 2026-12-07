import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SettingsView } from '@/components/features/settings/settings-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang cài đặt (mọi vai trò). */
export default function SettingsPage() {
  return <SettingsView />;
}
