'use client';

import { FileText, PlaySquare, HelpCircle, Users, Link2, AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { citationHref, citationIsAvailable, citationKindLabel, citationLabel, citationSnippet } from '@/lib/ai-citations';
import { formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import type { AiCitation } from '@/types';

export interface CitationCardProps {
  citation: AiCitation;
  /** Chỉ số 1-based hiển thị trên thẻ, khớp với chip `[n]` trong câu trả lời */
  index: number;
  onOpen?: (citation: AiCitation) => void;
  className?: string;
}

const KIND_ICON = {
  document: FileText,
  video: PlaySquare,
  forum: Users,
  faq: HelpCircle,
  web: Link2,
} as const;

/**
 * Thẻ nguồn của một trích dẫn (mốc 3, mục 4).
 *
 * - Nguồn còn mở được: bấm để mở đúng trang PDF (`?page=`) hoặc đúng giây video (`?t=`).
 * - Nguồn đã bị xoá: hiển thị rõ "Nguồn không còn khả dụng" và không cho bấm.
 */
export function CitationCard({ citation, index, onOpen, className }: CitationCardProps) {
  const t = useTranslations('advisor.sources');
  const kind = citation.kind || (citation.timeSeconds !== undefined ? 'video' : 'document');
  const Icon = (KIND_ICON as Record<string, typeof FileText>)[kind] || FileText;
  const available = citationIsAvailable(citation);
  const href = citationHref(citation);

  return (
    <button
      type="button"
      disabled={!available}
      data-citation-id={citation.id}
      onClick={() => {
        if (!available) return;
        onOpen?.(citation);
      }}
      className={cn(
        'group flex w-full gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors',
        available ? 'hover:border-primary/40 hover:bg-accent/40' : 'cursor-not-allowed opacity-70',
        className,
      )}
    >
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
        {available ? <Icon className="size-4" /> : <AlertTriangle className="size-4 text-warning-foreground" />}
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="rounded-full text-[0.65rem] font-normal">
            [{index}]
          </Badge>
          <span className="text-xs font-medium text-foreground">{citationLabel(citation)}</span>
          {citation.kind === 'video' && citation.timeSeconds !== undefined ? (
            <span className="text-xs tabular-nums text-muted-foreground">{formatTimecode(citation.timeSeconds)}</span>
          ) : null}
          {citation.fromSharedCache ? (
            <Badge variant="secondary" className="rounded-full text-[0.65rem] font-normal">
              {t('sharedCache')}
            </Badge>
          ) : null}
        </span>
        <span className="block text-[0.7rem] uppercase tracking-wide text-muted-foreground">
          {citationKindLabel(citation)}
          {citation.pageNumber !== undefined ? ` · ${t('page')} ${citation.pageNumber}` : null}
        </span>
        <span className="line-clamp-3 block text-xs leading-relaxed text-muted-foreground">
          {citationSnippet(citation)}
        </span>
        {!available ? (
          <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-warning-foreground">
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            {t('unavailable')}
          </span>
        ) : (
          <span className="mt-1 block text-[0.7rem] text-primary opacity-0 transition-opacity group-hover:opacity-100">
            {t('openAt')}
          </span>
        )}
        {href ? <span className="sr-only">{href}</span> : null}
      </span>
    </button>
  );
}
