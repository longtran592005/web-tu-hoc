'use client';

import dynamic from 'next/dynamic';
import { VideoSkeleton } from '@/components/common/skeletons';

const LearningVideoPlayer = dynamic(
  () => import('@/components/features/video/learning-video-player').then((module) => module.LearningVideoPlayer),
  { ssr: false, loading: VideoSkeleton },
);

export function VideoPageClient({ documentId, initialTime }: { documentId: string; initialTime?: number }) {
  return <LearningVideoPlayer documentId={documentId} initialTime={initialTime} />;
}
