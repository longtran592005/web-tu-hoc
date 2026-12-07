'use client';

import { useTranslations } from 'next-intl';
import { Clock } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { UnderDevelopment } from '@/components/common/under-development';
import { Badge } from '@/components/ui/badge';

export function AdminAiCostView() {
  const t = useTranslations('admin.ai');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');

  // FIX-2 mục 5: admin/ai/cost-analytics hiện "Sắp ra mắt" mà không gọi API chưa sẵn sàng
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.admin')}
        />
        <Badge variant="outline" className="h-6 gap-1 bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300">
          <Clock className="size-3" />
          {tCommon('comingSoon')}
        </Badge>
      </div>
      <UnderDevelopment featureName={t('title')} />
    </div>
  );
}
