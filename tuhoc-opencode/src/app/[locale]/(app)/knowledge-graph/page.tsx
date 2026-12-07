import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { KnowledgeGraphView } from '@/components/features/knowledge-graph/knowledge-graph-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('knowledgeGraph');
  return { title: t('title'), description: t('subtitle') };
}

/** Sơ đồ kiến thức, mức thành thạo và lỗ hổng kiến thức (mốc 4, mục 5). */
export default function KnowledgeGraphRoute() {
  return <KnowledgeGraphView />;
}
