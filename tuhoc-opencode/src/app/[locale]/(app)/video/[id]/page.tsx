import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { VideoPageClient } from './video-page-client';

interface VideoPageProps {
  params: { id: string };
  /** `?t=<giây>`: mở đúng mốc thời gian (dùng cho điểm ghi nhớ, ghi chú, gợi ý AI) */
  searchParams: { t?: string };
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('video.meta');
  return { title: t('title') };
}

/** Trình phát video hợp nhất YouTube/Video tệp (mục 2.3). */
export default function VideoPage({ params, searchParams }: VideoPageProps) {
  const seconds = Number(searchParams.t);
  return (
    <VideoPageClient documentId={params.id} initialTime={Number.isFinite(seconds) && seconds > 0 ? seconds : undefined} />
  );
}
