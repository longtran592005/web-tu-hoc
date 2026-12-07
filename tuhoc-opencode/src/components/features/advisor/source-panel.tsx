'use client';

import { FileText, PlaySquare, Quote, ExternalLink, AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { citationIsAvailable, citationKindLabel, citationLabel, citationSnippet } from '@/lib/ai-citations';
import { formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/common/empty-state';
import type { AiCitation, ID } from '@/types';

export interface SourcePanelProps {
  citations: AiCitation[];
  activeCitationId?: ID;
  onSelectCitation?: (citation: AiCitation) => void;
  onOpenCitation: (citation: AiCitation) => void;
  className?: string;
}

/**
 * Panel nguồn bên phải (mốc 3, mục 1 & 4).
 *
 * Hiển thị đúng đoạn tài liệu/video đã dùng làm nguồn (kèm vị trí trang/giây) và
 * một nút mở nguồn ở đúng vị trí. Trích dẫn trỏ tới nguồn đã bị xoá được đánh dấu
 * rõ "Nguồn không còn khả dụng".
 */
export function SourcePanel({
  citations,
  activeCitationId,
  onSelectCitation,
  onOpenCitation,
  className,
}: SourcePanelProps) {
  const t = useTranslations('advisor.sources');
  const active = citations.find((citation) => citation.id === activeCitationId) ?? citations[0];

  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-3', className)} data-testid="advisor-source-panel">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Quote className="size-4 text-primary" aria-hidden="true" />
          {t('title')}
        </h2>
        <Badge variant="outline" className="rounded-full text-[0.65rem] font-normal tabular-nums">
          {citations.length}
        </Badge>
      </div>

      {citations.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-5" aria-hidden="true" />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          className="py-8"
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('title')}>
            {citations.map((citation, index) => {
              const available = citationIsAvailable(citation);
              return (
                <button
                  key={citation.id}
                  type="button"
                  role="tab"
                  aria-selected={active?.id === citation.id}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.68rem] transition-colors',
                    active?.id === citation.id
                      ? 'border-primary/50 bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    !available && 'line-through decoration-1',
                  )}
                  onClick={() => onSelectCitation?.(citation)}
                >
                  <span className="tabular-nums">[{index + 1}]</span>
                  <span className="max-w-32 truncate">{citationLabel(citation)}</span>
                </button>
              );
            })}
          </div>

          {active ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-border bg-card p-3">
              <div className="space-y-1">
                <p className="text-sm font-medium">{active.title}</p>
                <p className="flex flex-wrap items-center gap-2 text-[0.7rem] text-muted-foreground">
                  <span className="uppercase tracking-wide">{citationKindLabel(active)}</span>
                  {active.pageNumber !== undefined ? <span>· {t('page')} {active.pageNumber}</span> : null}
                  {active.timeSeconds !== undefined ? (
                    <span className="tabular-nums">· {formatTimecode(active.timeSeconds)}</span>
                  ) : null}
                  <span>· {t('relevance', { percent: Math.round(active.relevance * 100) })}</span>
                </p>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-muted/40 p-3">
                <p className="text-xs leading-relaxed text-foreground">{citationSnippet(active, 800)}</p>
              </div>

              {citationIsAvailable(active) ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => onOpenCitation(active)}>
                    {active.kind === 'video' ? (
                      <PlaySquare className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    )}
                    {active.kind === 'video' ? t('playAt') : t('openAt')}
                  </Button>
                </div>
              ) : (
                <p className="flex items-center gap-1.5 text-xs text-warning-foreground">
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  {t('unavailable')}
                </p>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
