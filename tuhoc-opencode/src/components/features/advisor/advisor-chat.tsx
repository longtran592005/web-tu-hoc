'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Code2, Sparkles, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { isCitationRuleViolated } from '@/lib/ai-citations';
import { cn } from '@/lib/utils';
import { useAiChat } from '@/hooks/use-ai-chat';
import { useAiQuota } from '@/hooks/use-ai-quota';
import { useOpenCitation } from '@/hooks/use-open-citation';
import { useQuickSuggestions } from '@/hooks/use-similar-questions';
import { useSettingsStore } from '@/stores/settings.store';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { EmptyState } from '@/components/common/empty-state';
import { ListSkeleton } from '@/components/common/skeletons';
import type { AdvisorQuickSuggestion } from '@/services';
import type { AdvisorContext, AiChatMode, AiCitation, AiMessage, AiScopeConfig, ID, ReportReason } from '@/types';
import { ChatComposer, type ComposerSubmit } from './chat-composer';
import { ChatMessage } from './chat-message';
import { EscalateDialog } from './escalate-dialog';
import { ModeScopeBar, type CourseOption } from './mode-scope-bar';
import { NoContextActions } from './no-context-actions';
import { QuotaBanner } from './quota-banner';
import { ReportDialog } from './report-dialog';

export interface AdvisorChatProps {
  conversationId?: ID;
  onConversationCreated?: (conversationId: ID) => void;
  mode: AiChatMode;
  onModeChange: (mode: AiChatMode) => void;
  scope: AiScopeConfig;
  onScopeChange: (scope: AiScopeConfig) => void;
  context?: AdvisorContext | null;
  courses?: CourseOption[];
  /** Môn dùng khi chuyển câu hỏi cho giảng viên */
  defaultCourseId?: ID;
  draft: string;
  onDraftChange: (value: string) => void;
  onCitationsChange?: (citations: AiCitation[]) => void;
  showModeScopeBar?: boolean;
  showQuotaBanner?: boolean;
  compact?: boolean;
  headerAction?: React.ReactNode;
  className?: string;
}

/** Câu hỏi gợi ý sẵn theo ngữ cảnh trang (miễn phí, không gọi model) */
function starterKeys(context?: AdvisorContext | null): string[] {
  if (context?.documentId) {
    return context.documentKind === 'video'
      ? ['starters.videoSummary', 'starters.videoTimestamp', 'starters.videoQuiz']
      : ['starters.documentSummary', 'starters.documentKeyPoints', 'starters.documentExample'];
  }
  return ['starters.generalOne', 'starters.generalTwo', 'starters.generalThree'];
}

/**
 * Khung chat AI cố vấn (mốc 3).
 *
 * Dùng chung cho trang `/advisor`, widget nổi và panel "Hỏi AI" trong trình xem
 * PDF/video. Nhận ngữ cảnh trang để câu trả lời bám đúng tài liệu và vị trí đang xem.
 */
export function AdvisorChat({
  conversationId,
  onConversationCreated,
  mode,
  onModeChange,
  scope,
  onScopeChange,
  context,
  courses = [],
  defaultCourseId,
  draft,
  onDraftChange,
  onCitationsChange,
  showModeScopeBar = true,
  showQuotaBanner = true,
  compact = false,
  headerAction,
  className,
}: AdvisorChatProps) {
  const t = useTranslations('advisor');
  const tn = useTranslations('advisor.noContext');
  const { quota, secondsToReset } = useAiQuota();
  const settingsAi = useSettingsStore((state) => state.settings.ai);
  const reducedMotion = useSettingsStore((state) => state.settings.reducedMotion);
  const openCitation = useOpenCitation();
  const router = useRouter();
  const listRef = useRef<HTMLDivElement>(null);

  const [reportTarget, setReportTarget] = useState<AiMessage | null>(null);
  const [escalateOpen, setEscalateOpen] = useState(false);

  const chat = useAiChat({
    conversationId,
    mode,
    scope,
    context,
    stream: settingsAi.streamResponses && !reducedMotion,
    onConversationCreated,
  });

  const suggestions = useQuickSuggestions(draft, {
    mode,
    scope,
    courseId: context?.courseId ?? scope.courseId,
    enabled: !chat.isStreaming && settingsAi.suggestBeforeSend,
  });

  const liveMessage: AiMessage | null = chat.live
    ? {
        id: '__live__',
        conversationId: conversationId ?? '',
        role: 'assistant',
        content: chat.live.content,
        createdAt: new Date().toISOString(),
        status: chat.live.status,
        origin: chat.live.origin,
        billed: chat.live.billed,
        citations: chat.live.citations.length > 0 ? chat.live.citations : undefined,
        followUpQuestions: chat.live.followUpQuestions.length > 0 ? chat.live.followUpQuestions : undefined,
        actionCards: chat.live.actionCards,
        quickReplies: chat.live.quickReplies,
        costBadge: chat.live.costBadge,
        feedback: null,
      }
    : null;

  const lastAssistant = useMemo(
    () => [...chat.messages].reverse().find((message) => message.role === 'assistant'),
    [chat.messages],
  );

  const latestCitations = useMemo(() => lastAssistant?.citations ?? [], [lastAssistant]);

  useEffect(() => {
    if (onCitationsChange) onCitationsChange(latestCitations);
  }, [latestCitations, onCitationsChange]);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [chat.messages.length, chat.live?.content, chat.pendingQuestion]);

  const quotaExhausted = quota?.exhausted ?? false;
  const noContext =
    !chat.isStreaming && lastAssistant?.origin === 'no-context' && Boolean(lastAssistant.content);
  const citationBroken =
    !chat.isStreaming && Boolean(lastAssistant) && isCitationRuleViolated(lastAssistant!.content, lastAssistant!.citations, lastAssistant!.origin);
  /* Mốc 5 (mục 6): câu trả lời trích dẫn tài liệu thì kèm gợi ý bài luyện code (miễn phí) */
  const practiceLinks = chat.isStreaming ? [] : lastAssistant?.practiceLinks ?? [];

  const submit = (options: ComposerSubmit) => {
    onDraftChange('');
    void chat.send({
      content: options.content,
      codeBlock: options.codeBlock,
      allowGeneralKnowledge: options.allowGeneralKnowledge,
    });
  };

  const useSuggestion = (suggestion: AdvisorQuickSuggestion) => {
    onDraftChange(suggestion.question);
  };

  const allowGeneralKnowledge = () => {
    const lastUser = [...chat.messages].reverse().find((message) => message.role === 'user');
    if (!lastUser) return;
    void chat.send({ content: lastUser.content, allowGeneralKnowledge: true, force: true });
  };

  const escalate = async (note?: string) => {
    const lastUser = [...chat.messages].reverse().find((message) => message.role === 'user');
    const courseId = defaultCourseId ?? context?.courseId ?? courses[0]?.id;
    if (!courseId || !lastUser) return;
    await chat.escalate({
      question: note ? `${lastUser.content}\n\n${note}` : lastUser.content,
      courseId,
      documentId: context?.documentId,
      pageNumber: context?.pageNumber,
      timeSeconds: context?.timeSeconds,
      aiAttempt: lastAssistant?.content?.slice(0, 400),
    });
    setEscalateOpen(false);
  };

  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-3', className)}>
      {showModeScopeBar ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <ModeScopeBar
            mode={mode}
            onModeChange={onModeChange}
            scope={scope}
            onScopeChange={onScopeChange}
            context={context}
            courses={courses}
          />
          <div className="flex items-center gap-2">
            {showQuotaBanner ? (
              <QuotaBanner quota={quota} secondsToReset={secondsToReset} compact={compact} />
            ) : null}
            {headerAction}
          </div>
        </div>
      ) : null}

      {quotaExhausted ? (
        <Alert className="border-destructive/40 bg-destructive/10">
          <Zap className="size-4" aria-hidden="true" />
          <AlertTitle className="text-sm">{t('quota.exhaustedTitle')}</AlertTitle>
          <AlertDescription className="text-xs">
            {t('quota.exhaustedBody', { hours: Math.max(1, Math.round(secondsToReset / 3_600)) })}
          </AlertDescription>
        </Alert>
      ) : null}

      <div
        ref={listRef}
        className="min-h-0 flex-1 overflow-y-auto px-1 pr-2"
        role="log"
        aria-live="polite"
        aria-label={t('conversationLabel')}
      >
        <div className="mx-auto w-full max-w-3xl space-y-5 pb-4">
        {chat.isLoading ? (
          <ListSkeleton rows={4} />
        ) : chat.messages.length === 0 && !chat.live && !chat.pendingQuestion ? (
          <EmptyState
            icon={<Sparkles className="size-5" aria-hidden="true" />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            className="py-10"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {starterKeys(context).map((key) => (
                  <Button key={key} size="sm" variant="outline" className="h-8 text-xs" onClick={() => onDraftChange(t(key))}>
                    {t(key)}
                  </Button>
                ))}
              </div>
            }
          />
        ) : null}

        {chat.messages.map((message) => (
          <ChatMessage
            key={message.id}
            message={message}
            canRegenerate={message.role === 'assistant' && message.id === lastAssistant?.id}
            onOpenCitation={openCitation}
            onFeedback={chat.setFeedback}
            onReport={(target) => setReportTarget(target)}
            onRegenerate={() => void chat.regenerate()}
            onFollowUp={(question) => void chat.send({ content: question })}
            onRevealAnswer={message.role === 'assistant' ? () => void chat.send({ content: t('socratic.revealPrompt'), force: true }) : undefined}
          />
        ))}

        {chat.pendingQuestion ? (
          <ChatMessage
            message={{
              id: '__pending__',
              conversationId: conversationId ?? '',
              role: 'user',
              content: chat.pendingQuestion,
              createdAt: new Date().toISOString(),
              status: 'done',
              billed: false,
            }}
          />
        ) : null}

        {liveMessage ? <ChatMessage message={liveMessage} streaming /> : null}

        {citationBroken ? (
          <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('citationWarning')}
          </p>
        ) : null}

        {practiceLinks.length > 0 ? (
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
            <p className="flex items-center gap-1 font-medium">
              <Code2 className="size-3.5 text-primary" aria-hidden="true" />
              {t('practice.title')}
            </p>
            <p className="mt-0.5 text-muted-foreground">{t('practice.description')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {practiceLinks.map((link) => (
                <Button
                  key={link.problemId}
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 text-xs"
                  onClick={() => router.push(`/code/${link.problemId}`)}
                >
                  {link.title}
                  <span className="text-muted-foreground">· {link.courseShortName}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {noContext ? (
          <NoContextActions
            onEscalate={() => setEscalateOpen(true)}
            onPostToForum={() => {
              /* (mục 3) Đăng lên diễn đàn với câu hỏi điền sẵn: lấy nội dung câu
                 hỏi cuối của người dùng (hoặc bản nháp đang gõ) làm prefill */
              const lastUserQuestion = [...chat.messages].reverse().find((message) => message.role === 'user')?.content ?? '';
              const prefill = (lastUserQuestion || draft).trim();
              void import('sonner').then(({ toast }) => toast.info(tn('forumPrefilled')));
              router.push(prefill ? `/forum?prefill=${encodeURIComponent(prefill)}` : '/forum');
            }}
            onAllowGeneralKnowledge={allowGeneralKnowledge}
            quotaExhausted={quotaExhausted}
            disabled={chat.isStreaming}
          />
        ) : null}
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl shrink-0 border-t border-border/60 pt-3">
        <ChatComposer
        value={draft}
        onChange={onDraftChange}
        onSubmit={submit}
        onStop={chat.stop}
        mode={mode}
        streaming={chat.isStreaming}
        quotaExhausted={quotaExhausted}
        suggestions={suggestions}
        onUseSuggestion={useSuggestion}
        compact={compact}
        maxChars={settingsAi.inputLimit}
        scopeLabel={t(`scopes.${scope.scope === 'school-only' ? 'schoolOnly' : scope.scope === 'personal-only' ? 'personalOnly' : scope.scope}`)}
        />
      </div>

      <ReportDialog
        open={Boolean(reportTarget)}
        onOpenChange={(open) => !open && setReportTarget(null)}
        onSubmit={(reason: ReportReason, comment) => chat.report(reportTarget?.id ?? '', reason, comment)}
      />

      <EscalateDialog
        open={escalateOpen}
        onOpenChange={setEscalateOpen}
        question={[...chat.messages].reverse().find((message) => message.role === 'user')?.content ?? ''}
        onSubmit={escalate}
      />
    </div>
  );
}
