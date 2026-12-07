'use client';

import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Sparkles, X } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useAdvisorStore } from '@/stores/advisor.store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AdvisorChat } from '@/components/features/advisor/advisor-chat';
import type { AdvisorContext, ID } from '@/types';

/**
 * Widget AI cố vấn nổi trên mọi trang (mốc 3, mục 1).
 *
 * - Bấm nút tròn để mở dạng panel; nhớ hội thoại đang dùng giữa các trang.
 * - Tự nhận ngữ cảnh trang: `documentId` đọc từ đường dẫn, phần ngữ cảnh chi tiết
 *   (trang PDF / giây video đang xem) do trình xem đẩy vào store.
 * - "Mở rộng" chuyển sang `/advisor` và mang theo ngữ cảnh + câu hỏi đang gõ.
 */
export function AdvisorWidget() {
  const t = useTranslations('advisor.widget');
  const tc = useTranslations('advisor.context');
  const pathname = usePathname();
  const router = useRouter();
  const store = useAdvisorStore();
  const { role } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    store.hydrate();
    setMounted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ngữ cảnh suy ra từ đường dẫn khi trình xem chưa đẩy ngữ cảnh chi tiết.
  const pathContext: AdvisorContext | null = (() => {
    const documentMatch = /^\/documents\/([^/?#]+)/.exec(pathname);
    if (documentMatch) return { documentId: documentMatch[1], documentKind: 'document' };
    const videoMatch = /^\/video\/([^/?#]+)/.exec(pathname);
    if (videoMatch) return { documentId: videoMatch[1], documentKind: 'video' };
    return null;
  })();

  const context = store.pageContext ?? pathContext;

  // Ẩn widget trên chính trang /advisor để không trùng hai khung chat, và với admin.
  if (!mounted || pathname.startsWith('/advisor') || role === 'admin') return null;

  const expand = () => {
    const params = new URLSearchParams();
    if (context?.documentId) {
      params.set('doc', context.documentId);
      if (context.documentTitle) params.set('title', context.documentTitle);
      if (context.documentKind) params.set('kind', context.documentKind);
      if (context.pageNumber !== undefined) params.set('page', String(context.pageNumber));
      if (context.timeSeconds !== undefined) params.set('t', String(context.timeSeconds));
    }
    if (store.draft) params.set('q', store.draft);
    const query = params.toString();
    router.push(query ? `/advisor?${query}` : '/advisor');
    store.setWidgetOpen(false);
  };

  return (
    <section
      aria-label={t('title')}
      data-testid="advisor-widget"
      className={cn(
        'fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl',
        'inset-x-3 bottom-3 top-16 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto',
        store.expanded ? 'sm:h-[36rem] sm:w-[30rem]' : 'sm:h-[32rem] sm:w-[24rem]',
      )}
    >
          <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate text-sm font-semibold">{t('title')}</span>
              {context?.documentTitle ? (
                <Badge variant="secondary" className="max-w-40 truncate rounded-full text-[0.6rem] font-normal">
                  {context.documentKind === 'video'
                    ? tc('video', { title: context.documentTitle, time: formatTimecode(context.timeSeconds ?? 0) })
                    : tc('document', { title: context.documentTitle, page: context.pageNumber ?? 1 })}
                </Badge>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" className="size-7" aria-label={t('expand')} onClick={expand}>
                <Maximize2 className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label={store.expanded ? t('collapse') : t('expand')}
                onClick={() => store.setExpanded(!store.expanded)}
              >
                {store.expanded ? (
                  <Minimize2 className="size-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                )}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label={t('close')}
                onClick={() => store.setWidgetOpen(false)}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </header>

          <div className="min-h-0 flex-1 p-3">
            <AdvisorChat
              conversationId={store.conversationId}
              onConversationCreated={(id: ID) => store.setConversation(id)}
              mode={store.mode}
              onModeChange={store.setMode}
              scope={store.scope}
              onScopeChange={store.setScope}
              context={context}
              defaultCourseId={context?.courseId}
              draft={store.draft}
              onDraftChange={store.setDraft}
              showModeScopeBar={false}
              showQuotaBanner={false}
              compact
              headerAction={
                <Badge variant="outline" className="rounded-full text-[0.6rem] font-normal">
                  {t('compactHint')}
                </Badge>
              }
            />
          </div>
    </section>
  );
}
