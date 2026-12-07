import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EssayReviewPageClient } from './essay-review-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('essays.review');
  return { title: t('title'), description: t('subtitle') };
}

/**
 * Hàng đợi duyệt bài tự luận `/essays/review` (mốc 5, mục 5 — giảng viên).
 *
 * Đứng TRƯỚC `[assignmentId]` nên Next luôn ưu tiên đoạn tĩnh này. Trang còn kiểm
 * tra quyền `practice:essay-grade` ở phía giao diện và tầng dịch vụ.
 */
export default function EssayReviewPage() {
  return <EssayReviewPageClient />;
}
