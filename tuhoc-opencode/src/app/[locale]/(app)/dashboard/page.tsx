import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DashboardPageClient } from './dashboard-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('dashboard') };
}

/** Trang tổng quan sinh viên (mục 6.1). */
export default function DashboardPage() {
  return <DashboardPageClient />;
}
