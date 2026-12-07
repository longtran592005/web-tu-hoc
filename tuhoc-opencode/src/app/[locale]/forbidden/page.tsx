import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ForbiddenView } from '@/components/common/forbidden-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('forbidden');
  return { title: t('title') };
}

/** Trang 403: người dùng đã đăng nhập nhưng thiếu quyền cho khu vực này. */
export default function ForbiddenPage() {
  return <ForbiddenView />;
}
