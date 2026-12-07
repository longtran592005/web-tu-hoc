import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlaygroundView } from '@/components/features/code/playground-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('code.playground');
  return { title: t('title'), description: t('subtitle') };
}

/**
 * Sân chơi code `/code/playground` (mốc 5).
 *
 * Đứng TRƯỚC `[problemId]` trong cùng thư mục nên Next luôn ưu tiên đoạn tĩnh này,
 * người học không bao giờ bị hiểu nhầm mã bài là "playground".
 */
export default function CodePlaygroundPage() {
  return <PlaygroundView />;
}
