import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DocumentPageClient } from './document-page-client';

interface DocumentPageProps {
  params: { id: string };
  searchParams: { page?: string };
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('documents.meta');
  return { title: t('viewerTitle') };
}

/** Trình đọc tài liệu PDF/Slide/Word (mục 2). */
export default function DocumentPage({ params, searchParams }: DocumentPageProps) {
  const page = Number(searchParams.page);
  return <DocumentPageClient documentId={params.id} initialPage={Number.isFinite(page) && page > 0 ? page : undefined} />;
}
