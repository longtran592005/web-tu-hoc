'use client';

import { FileText, FileType2, Link2, MonitorPlay, Presentation, Youtube, Video, Files } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ResourceType } from '@/types';

/** Icon theo loại học liệu (dùng chung cho thẻ thư viện, thống kê, ghi nhớ) */
export const RESOURCE_ICON: Record<ResourceType, typeof FileText> = {
  pdf: FileText,
  slide: Presentation,
  docx: FileType2,
  pptx: Files,
  video: Video,
  youtube: Youtube,
  article: Link2,
  link: MonitorPlay,
};

/** Khoá i18n trong namespace `library.types` */
export const RESOURCE_KEY: Record<ResourceType, string> = {
  pdf: 'pdf',
  slide: 'slide',
  docx: 'docx',
  pptx: 'pptx',
  video: 'video',
  youtube: 'youtube',
  article: 'article',
  link: 'link',
};

export interface ResourceTypeBadgeProps {
  resourceType: ResourceType;
  className?: string;
  /** Chỉ hiện icon */
  iconOnly?: boolean;
}

/** Huy hiệu loại học liệu (PDF/Slide/Video/YouTube/Bài viết…) */
export function ResourceTypeBadge({ resourceType, className, iconOnly = false }: ResourceTypeBadgeProps) {
  const t = useTranslations('library.types');
  const Icon = RESOURCE_ICON[resourceType] ?? FileText;
  if (iconOnly) {
    return <Icon className={cn('size-4 text-muted-foreground', className)} aria-hidden="true" />;
  }
  return (
    <Badge variant="secondary" className={cn('gap-1 font-normal', className)}>
      <Icon className="size-3" aria-hidden="true" />
      {t(RESOURCE_KEY[resourceType])}
    </Badge>
  );
}
