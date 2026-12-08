'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessagesSquare, Quote } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { coursesService, aiService } from '@/services';
import { cn } from '@/lib/utils';
import { useOpenCitation } from '@/hooks/use-open-citation';
import { useAdvisorStore } from '@/stores/advisor.store';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import type { AdvisorContext, AiChatMode, AiCitation, AiScopeConfig, ID } from '@/types';
import { AdvisorChat } from './advisor-chat';
import { ConversationList } from './conversation-list';
import { SourcePanel } from './source-panel';
import { type CourseOption } from './mode-scope-bar';

/**
 * Trang `/advisor` (mốc 3, mục 1): 3 cột gồm danh sách hội thoại, khung chat và
 * panel nguồn trích dẫn. Trên màn hình nhỏ, hai cột hai bên chuyển thành ngăn kéo.
 */
export function AdvisorView() {
  const t = useTranslations('advisor');
  const queryClient = useQueryClient();
  const store = useAdvisorStore();

  const [search, setSearch] = useState('');
  const [citations, setCitations] = useState<AiCitation[]>([]);
  const [activeCitationId, setActiveCitationId] = useState<ID | undefined>();
  const [pageContext, setPageContext] = useState<AdvisorContext | null>(null);

  useEffect(() => {
    store.hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Widget "Mở rộng" truyền ngữ cảnh trang qua query string.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const conversationParam = params.get('conv');
    if (conversationParam) store.setConversation(conversationParam);
    const questionParam = params.get('q');
    if (questionParam) store.setDraft(questionParam);
    const documentId = params.get('doc');
    if (!documentId) return;
    const page = params.get('page');
    const time = params.get('t');
    const title = params.get('title');
    const kind = params.get('kind');
    setPageContext({
      documentId,
      documentTitle: title ?? undefined,
      documentKind: kind === 'video' ? 'video' : 'document',
      pageNumber: page ? Number(page) : undefined,
      timeSeconds: time ? Number(time) : undefined,
    });
    if (!store.conversationId) {
      store.setScope({ scope: 'document', documentId, semanticEnabled: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const conversationsQuery = useQuery({
    queryKey: ['ai', 'conversations', search],
    queryFn: () => aiService.listConversations(search ? { search } : undefined),
    staleTime: QUERY_STALE_TIME.short,
  });

  const coursesQuery = useQuery({
    queryKey: ['courses', 'enrolled'],
    queryFn: () => coursesService.getEnrolled(),
    staleTime: QUERY_STALE_TIME.static,
  });

  const courses: CourseOption[] = useMemo(
    () => (coursesQuery.data ?? []).map((course) => ({ id: course.id, name: course.name })),
    [coursesQuery.data],
  );

  const conversations = conversationsQuery.data ?? [];

  const activeConversation = conversations.find((conversation) => conversation.id === store.conversationId);

  // Tự chọn hội thoại gần nhất khi mở trang mà chưa có lựa chọn.
  useEffect(() => {
    if (store.conversationId || conversations.length === 0) return;
    store.setConversation(conversations[0]!.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, store.conversationId]);

  const invalidateList = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: () =>
      aiService.createConversation({
        mode: store.mode,
        scope: store.scope,
        courseId: pageContext?.courseId ?? undefined,
        documentId: pageContext?.documentId,
        documentTitle: pageContext?.documentTitle,
      }),
    onSuccess: (conversation) => {
      store.setConversation(conversation.id);
      invalidateList();
    },
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, title }: { id: ID; title: string }) => aiService.renameConversation(id, title),
    onSuccess: invalidateList,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: ID) => aiService.deleteConversation(id),
    onSuccess: (_result, id) => {
      if (store.conversationId === id) store.setConversation(undefined);
      invalidateList();
    },
  });

  const pinMutation = useMutation({
    mutationFn: (id: ID) => aiService.togglePinConversation(id),
    onSuccess: invalidateList,
  });

  const mode = store.mode;
  const scope = store.scope;

  const handleModeChange = (next: AiChatMode) => store.setMode(next);
  const handleScopeChange = (next: AiScopeConfig) => store.setScope(next);

  const onCitationsChange = useCallback((next: AiCitation[]) => {
    setCitations(next);
    setActiveCitationId(next[0]?.id);
  }, []);

  const openCitationHook = useOpenCitation();

  const openCitation = useCallback(
    (citation: AiCitation) => {
      setActiveCitationId(citation.id);
      openCitationHook(citation);
    },
    [openCitationHook],
  );

  const conversationList = (
    <ConversationList
      conversations={conversations}
      activeId={store.conversationId}
      isLoading={conversationsQuery.isLoading}
      search={search}
      onSearchChange={setSearch}
      onSelect={store.setConversation}
      onCreate={() => createMutation.mutate()}
      onRename={(id, title) => renameMutation.mutate({ id, title })}
      onDelete={(id) => deleteMutation.mutate(id)}
      onTogglePin={(id) => pinMutation.mutate(id)}
    />
  );

  const sourcePanel = (
    <SourcePanel
      citations={citations}
      activeCitationId={activeCitationId}
      onSelectCitation={(citation) => setActiveCitationId(citation.id)}
      onOpenCitation={openCitation}
    />
  );

  return (
    <div
      className="flex h-[calc(100dvh-5.5rem)] min-h-[540px] flex-col gap-3 overflow-hidden"
      data-testid="advisor-view"
    >
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        eyebrow={t('eyebrow', { course: activeConversation?.courseName ?? t('eyebrowGeneral') })}
        actions={
          <div className="flex items-center gap-2 xl:hidden">
            <Drawer>
              <DrawerTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5">
                  <MessagesSquare className="size-4" aria-hidden="true" />
                  {t('history.title')}
                </Button>
              </DrawerTrigger>
              <DrawerContent className="max-h-[85vh]">
                <DrawerHeader>
                  <DrawerTitle className="text-base">{t('history.title')}</DrawerTitle>
                </DrawerHeader>
                <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4">{conversationList}</div>
              </DrawerContent>
            </Drawer>
            <Drawer>
              <DrawerTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5">
                  <Quote className="size-4" aria-hidden="true" />
                  {t('sources.title')}
                </Button>
              </DrawerTrigger>
              <DrawerContent className="max-h-[85vh]">
                <DrawerHeader>
                  <DrawerTitle className="text-base">{t('sources.title')}</DrawerTitle>
                </DrawerHeader>
                <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4">{sourcePanel}</div>
              </DrawerContent>
            </Drawer>
          </div>
        }
      />

      <div className="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_19rem]">
        <aside className="hidden min-h-0 overflow-hidden rounded-2xl border border-border bg-card/80 p-3 lg:flex lg:flex-col">
          {conversationList}
        </aside>

        <section className={cn('flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card p-3 sm:p-4')}>
          <AdvisorChat
            conversationId={store.conversationId}
            onConversationCreated={(id) => {
              store.setConversation(id);
              invalidateList();
            }}
            mode={mode}
            onModeChange={handleModeChange}
            scope={scope}
            onScopeChange={handleScopeChange}
            context={pageContext}
            courses={courses}
            defaultCourseId={activeConversation?.courseId ?? pageContext?.courseId ?? courses[0]?.id}
            draft={store.draft}
            onDraftChange={store.setDraft}
            onCitationsChange={onCitationsChange}
          />
        </section>

        <aside className="hidden min-h-0 rounded-2xl border border-border bg-card p-3 xl:flex xl:flex-col">
          {sourcePanel}
        </aside>
      </div>
    </div>
  );
}
