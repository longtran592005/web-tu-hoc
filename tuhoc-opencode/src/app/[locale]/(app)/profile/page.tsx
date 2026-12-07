import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ProfileView } from '@/components/features/profile/profile-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('profile');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang cá nhân (mọi vai trò). */
export default function ProfilePage() {
  return <ProfileView />;
}
