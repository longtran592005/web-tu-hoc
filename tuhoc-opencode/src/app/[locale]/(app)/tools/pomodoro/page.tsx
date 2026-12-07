import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PomodoroView } from '@/components/features/pomodoro/pomodoro-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pomodoro');
  return { title: t('metaTitle') };
}

/** Trang công cụ Pomodoro (mốc 6, mục 6). */
export default function PomodoroPage() {
  return <PomodoroView />;
}
