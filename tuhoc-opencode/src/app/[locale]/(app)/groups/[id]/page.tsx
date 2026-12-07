import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { GroupDetailView } from '@/components/features/groups/group-detail-view';

interface Props {
  params: { id: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('groups');
  return { title: `${t('detailMetaTitle')} #${params.id}` };
}

/** Trang chi tiết nhóm học tập (mốc 6, mục 4). */
export default function GroupDetailPage({ params }: Props) {
  return <GroupDetailView groupId={params.id} />;
}
