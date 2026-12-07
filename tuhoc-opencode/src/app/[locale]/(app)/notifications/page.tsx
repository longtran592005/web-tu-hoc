import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NotificationsView } from '@/components/features/notifications/notifications-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return { title: t('title') };
}

/** Trang thông báo đầy đủ (mốc 6, mục 8). */
export default function NotificationsPage() {
  return <NotificationsView />;
}
