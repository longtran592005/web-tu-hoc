'use client';

import dynamic from 'next/dynamic';
import { CodeSkeleton } from '@/components/common/skeletons';

const CodeWorkspaceView = dynamic(
  () => import('@/components/features/code/code-workspace-view').then((module) => module.CodeWorkspaceView),
  { ssr: false, loading: CodeSkeleton },
);

export function CodeProblemPageClient({ problemId }: { problemId: string }) {
  return <CodeWorkspaceView problemId={problemId} />;
}
