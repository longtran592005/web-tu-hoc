'use client';

import dynamic from 'next/dynamic';
import { PageLoading } from '@/components/common/skeletons';

const DocumentViewer = dynamic(
  () => import('@/components/features/document/document-viewer').then((module) => module.DocumentViewer),
  { ssr: false, loading: PageLoading },
);

export function DocumentPageClient({ documentId, initialPage }: { documentId: string; initialPage?: number }) {
  return <DocumentViewer documentId={documentId} initialPage={initialPage} />;
}
