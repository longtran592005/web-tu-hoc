'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpenCheck, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { aiService, coursesService, documentsService } from '@/services';
import { AiActionButton } from '@/components/common/ai-action-button';
import { EmptyState } from '@/components/common/empty-state';
import { MarkdownContent } from '@/components/common/markdown-content';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

export interface DocumentSummaryPanelProps {
  documentId: string;
  courseId: string;
  chapterId?: string;
}

/**
 * Tab "Tóm tắt" của trình đọc tài liệu.
 *
 * Quy tắc tiết kiệm AI (mục 8): nếu tài liệu đã có tóm tắt chương sinh sẵn thì
 * hiển thị miễn phí; chỉ khi chưa có mới hiện nút có tia sét kèm cảnh báo
 * "Tốn 1 lượt AI" và số lượt còn lại sau khi gọi.
 */
export function DocumentSummaryPanel({ documentId, courseId, chapterId }: DocumentSummaryPanelProps) {
  const t = useTranslations('documents.summary');
  const queryClient = useQueryClient();
  const [selectedChapter, setSelectedChapter] = useState(chapterId ?? '');
  const [generated, setGenerated] = useState<{ title: string; content: string; keyPoints: string[] } | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['documents', 'viewer-summary', documentId],
    queryFn: () => documentsService.getViewerSummary(documentId),
    staleTime: QUERY_STALE_TIME.medium,
  });

  const chaptersQuery = useQuery({
    queryKey: ['courses', 'chapters', courseId],
    queryFn: () => coursesService.getChapters(courseId),
    staleTime: QUERY_STALE_TIME.medium,
  });

  const generateMutation = useMutation({
    mutationFn: (chapter: string) =>
      aiService.generateDocumentContent({ documentId, kind: 'chapter-summary', chapterId: chapter }),
    onSuccess: (result) => {
      if (result.summary) {
        setGenerated({ title: result.summary.title, content: result.summary.content, keyPoints: result.summary.keyPoints });
      }
      toast.success(
        result.billed
          ? t('generatedBilled', { remaining: result.quotaRemaining })
          : t('generatedCached', { remaining: result.quotaRemaining }),
      );
      void queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] });
      void queryClient.invalidateQueries({ queryKey: ['documents', 'viewer-summary', documentId] });
    },
    onError: () => toast.error(t('failed')),
  });

  const chapterSummaries = summaryQuery.data?.chapterSummaries ?? [];
  const chapters = chaptersQuery.data ?? [];
  const chapterList = chapters.length > 0 ? chapters : chapterSummaries.map((item) => ({ id: item.chapterId, title: item.chapterTitle, index: 0 }));

  if (summaryQuery.isPending) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {chapterSummaries.length > 0 ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <BookOpenCheck className="size-3.5" aria-hidden="true" />
            {t('preGeneratedTitle')}
          </p>
          {chapterSummaries.map((item) => (
            <Card key={item.chapterId}>
              <CardHeader className="gap-1 p-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-sm">{item.chapterTitle}</CardTitle>
                  <Badge variant="outline" className="shrink-0 gap-1 border-success/40 bg-success/10 font-normal text-success">
                    <Sparkles className="size-3" aria-hidden="true" />
                    {t('free')}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 p-3 pt-0 text-sm">
                <MarkdownContent content={item.summary} />
                {item.keyPoints.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                    {item.keyPoints.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                ) : null}
                <p className="text-[11px] text-muted-foreground">{t('readMinutes', { minutes: item.estimatedReadMinutes })}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Separator />

      <div className={cn('space-y-2', chapterSummaries.length === 0 && 'pt-1')}>
        <p className="text-sm font-medium">{t('generateTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('generateDescription')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedChapter || chapterList[0]?.id || ''} onValueChange={setSelectedChapter}>
            <SelectTrigger className="w-[220px]" aria-label={t('chapterLabel')}>
              <SelectValue placeholder={t('chapterPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {chapterList.map((chapter) => (
                <SelectItem key={chapter.id} value={chapter.id}>
                  {chapter.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <AiActionButton
            size="sm"
            hint={t('cacheHint')}
            onClick={() => generateMutation.mutate(selectedChapter || chapterList[0]?.id || '')}
            disabled={chapterList.length === 0 || generateMutation.isPending}
          >
            {generateMutation.isPending ? t('generating') : t('generate')}
          </AiActionButton>
        </div>
      </div>

      {generated ? (
        <Card className="border-primary/40">
          <CardHeader className="gap-1 p-3">
            <CardTitle className="text-sm">{generated.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0 text-sm">
            <MarkdownContent content={generated.content} />
            {generated.keyPoints.length > 0 ? (
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {generated.keyPoints.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>
      ) : chapterSummaries.length === 0 && !generateMutation.isPending ? (
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      ) : null}
    </div>
  );
}
