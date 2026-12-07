import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NotesView } from '@/components/features/notes/notes-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notes');
  return { title: t('metaTitle') };
}

/** Ghi chú cá nhân (mốc 6, mục 5.2). */
export default function NotesPage() {
  return <NotesView />;
}
