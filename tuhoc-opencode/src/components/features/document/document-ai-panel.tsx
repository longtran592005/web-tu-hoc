'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowUpRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import { RouteLink } from '@/components/common/route-link';

/** Khung chat AI chỉ tải khi mở tab “Hỏi AI”, không kéo Markdown vào First Load JS. */
const AdvisorChat = dynamic(
  () => import('@/components/features/advisor/advisor-chat').then((module) => module.AdvisorChat),
  { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-xl bg-muted" /> },
);
import type { AdvisorContext, AiChatMode, AiScopeConfig, ID } from '@/types';

export interface DocumentAiPanelProps {
  documentId: string;
  documentTitle: string;
  courseId?: string;
  /** Trang PDF đang xem — đưa vào ngữ cảnh để câu trả lời bám đúng trang */
  currentPage?: number;
  /** Đoạn văn bản người dùng bôi đen trong tài liệu */
  selectedText?: string;
  /** Câu hỏi điền sẵn khi bấm "Hỏi AI về đoạn này" */
  draftSeed?: string;
  onJumpToPage?: (page: number) => void;
}

/**
 * Tab "Hỏi AI" trong trình đọc tài liệu (mốc 3, mục 8).
 *
 * Mốc 2 chỉ dựng khung; mốc 3 thay bằng hội thoại AI đầy đủ, tự gắn ngữ cảnh
 * "tài liệu X, trang Y" và (nếu có) đoạn văn bản đang bôi đen. Câu trả lời dựa
 * trên tài liệu luôn kèm thẻ trích dẫn bấm được để nhảy đúng trang.
 */
export function DocumentAiPanel({
  documentId,
  documentTitle,
  courseId,
  currentPage,
  selectedText,
  draftSeed,
}: DocumentAiPanelProps) {
  const t = useTranslations('documents.ai');
  const [mode, setMode] = useState<AiChatMode>('rag');
  const [scope, setScope] = useState<AiScopeConfig>({ scope: 'document', documentId, courseId, semanticEnabled: true });
  const [draft, setDraft] = useState('');
  const [conversationId, setConversationId] = useState<ID | undefined>();

  useEffect(() => {
    setScope((current) => ({ ...current, scope: 'document', documentId, courseId }));
  }, [documentId, courseId]);

  useEffect(() => {
    if (draftSeed) setDraft(draftSeed);
  }, [draftSeed]);

  const context: AdvisorContext = useMemo(
    () => ({
      documentId,
      documentTitle,
      documentKind: 'document',
      pageNumber: currentPage,
      selectedText: selectedText?.slice(0, 1_200),
      courseId,
    }),
    [documentId, documentTitle, currentPage, selectedText, courseId],
  );

  return (
    <div className="space-y-3">
      {selectedText && selectedText.trim().length > 10 ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-2.5 text-xs">
          <p className="font-medium text-primary">{t('selectionTitle')}</p>
          <p className="mt-1 line-clamp-3 text-muted-foreground">{selectedText.trim()}</p>
        </div>
      ) : null}

      <AdvisorChat
        conversationId={conversationId}
        onConversationCreated={setConversationId}
        mode={mode}
        onModeChange={setMode}
        scope={scope}
        onScopeChange={setScope}
        context={context}
        defaultCourseId={courseId}
        draft={draft}
        onDraftChange={setDraft}
        compact
      />

      <RouteLink href={`/advisor?doc=${documentId}&kind=document&page=${currentPage ?? 1}`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <ArrowUpRight className="mr-1 size-3.5" aria-hidden="true" />
        {t('openFullPage')}
      </RouteLink>
    </div>
  );
}
