'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { aiService, documentsService } from '@/services';
import { AiActionButton } from '@/components/common/ai-action-button';
import { EmptyState } from '@/components/common/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface DocumentFlashcardPanelProps {
  documentId: string;
  currentPage: number;
  pageCount?: number;
}

interface FlashcardDraft {
  id: string;
  front: string;
  back: string;
  flip: boolean;
}

/**
 * Tab "Flashcard" của trình đọc tài liệu.
 *
 * Ưu tiên dùng nội dung đã sinh sẵn (`getViewerSummary().pageSummaries`): khi có,
 * việc tạo flashcard KHÔNG tốn lượt AI. Nếu chưa có, nút sinh sẽ báo rõ "Tốn 1 lượt AI".
 */
export function DocumentFlashcardPanel({ documentId, currentPage, pageCount }: DocumentFlashcardPanelProps) {
  const t = useTranslations('documents.flashcards');
  const queryClient = useQueryClient();
  const [page, setPage] = useState(currentPage);
  const [cards, setCards] = useState<FlashcardDraft[]>([]);
  const [fromCache, setFromCache] = useState<boolean | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['documents', 'viewer-summary', documentId],
    queryFn: () => documentsService.getViewerSummary(documentId),
    staleTime: QUERY_STALE_TIME.medium,
  });

  const hasPreGenerated = (summaryQuery.data?.pageSummaries ?? []).some((item) => item.pageNumber === page);

  const generateMutation = useMutation({
    mutationFn: (pageNumber: number) => aiService.generateDocumentContent({ documentId, kind: 'page-flashcards', pageNumber }),
    onSuccess: (result) => {
      setCards((result.flashcards ?? []).map((card) => ({ ...card, flip: false })));
      setFromCache(!result.billed);
      toast.success(
        result.billed ? t('generatedBilled', { remaining: result.quotaRemaining }) : t('generatedCached', { remaining: result.quotaRemaining }),
      );
      void queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] });
      void queryClient.invalidateQueries({ queryKey: ['documents', 'viewer-summary', documentId] });
    },
    onError: () => toast.error(t('failed')),
  });

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-xl border border-border p-3">
        <p className="text-sm font-medium">{t('title')}</p>
        <p className="text-xs text-muted-foreground">{t('description')}</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="flashcard-page" className="text-xs">
              {t('pageLabel')}
            </Label>
            <Input
              id="flashcard-page"
              type="number"
              min={1}
              max={pageCount ?? 9999}
              value={page}
              onChange={(event) => setPage(Math.max(1, Number(event.target.value) || 1))}
              className="h-9 w-24"
            />
          </div>
          <AiActionButton
            size="sm"
            billed={!hasPreGenerated}
            hint={hasPreGenerated ? t('cacheHint') : undefined}
            onClick={() => generateMutation.mutate(page)}
            disabled={generateMutation.isPending}
          >
            {generateMutation.isPending ? t('generating') : t('generate')}
          </AiActionButton>
          {hasPreGenerated ? (
            <Badge variant="outline" className="border-success/40 bg-success/10 font-normal text-success">
              {t('preGenerated')}
            </Badge>
          ) : null}
        </div>
      </div>

      {cards.length === 0 ? (
        <EmptyState icon={<Layers className="size-6" />} title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <div className="space-y-2">
          {fromCache === false ? null : (
            <p className="text-[11px] text-muted-foreground">{t('fromCache')}</p>
          )}
          {cards.map((card) => (
            <Card key={card.id}>
              <CardContent className="p-3">
                <button
                  type="button"
                  className="w-full text-left"
                  aria-expanded={card.flip}
                  onClick={() => setCards((previous) => previous.map((item) => (item.id === card.id ? { ...item, flip: !item.flip } : item)))}
                >
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t('question')}</p>
                  <p className="text-sm font-medium">{card.front}</p>
                  {card.flip ? (
                    <>
                      <p className="mt-2 text-[11px] uppercase tracking-wide text-muted-foreground">{t('answer')}</p>
                      <p className="text-sm">{card.back}</p>
                    </>
                  ) : (
                    <span className="mt-1 inline-block text-xs text-primary">{t('tapToFlip')}</span>
                  )}
                </button>
              </CardContent>
            </Card>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => toast.info(t('m3Hint'))}
          >
            {t('saveToLibrary')}
          </Button>
        </div>
      )}
    </div>
  );
}
