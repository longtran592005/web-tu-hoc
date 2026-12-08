'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { normalizeQuestion, questionCacheKey } from '@/lib/ai-questions';
import { aiService } from '@/services';
import type {
  AdvisorContext,
  AiActionCard,
  AiAnswerOrigin,
  AiCitation,
  AiChatMode,
  AiConversationDetail,
  AiCostBadgeMeta,
  AiMessage,
  AiScopeConfig,
  ID,
  ReportReason,
  SendAiMessagePayload,
} from '@/types';

/** Câu trả lời đang được phát (optimistic) trong lúc chờ refetch */
export interface LiveAnswer {
  content: string;
  status: AiMessage['status'];
  origin?: AiAnswerOrigin;
  billed: boolean;
  citations: AiCitation[];
  followUpQuestions: string[];
  actionCards?: AiActionCard[];
  quickReplies?: string[];
  costBadge?: AiCostBadgeMeta;
  error?: string;
}

export interface UseAiChatOptions {
  conversationId?: ID;
  mode: AiChatMode;
  scope: AiScopeConfig;
  /** Ngữ cảnh trang (tài liệu/video đang xem) */
  context?: AdvisorContext | null;
  /** Bật/tắt streaming (tắt khi người dùng giảm chuyển động) */
  stream?: boolean;
  /** Được gọi khi mock tự tạo hội thoại mới để lưu lại id */
  onConversationCreated?: (conversationId: ID) => void;
}

export interface SendOptions {
  content: string;
  codeBlock?: { language: string; code: string };
  /** Cho phép AI dùng kiến thức chung khi thiếu ngữ cảnh (tốn 1 lượt) */
  allowGeneralKnowledge?: boolean;
  /** Ghi đè ngữ cảnh trang cho riêng lượt hỏi này */
  context?: AdvisorContext | null;
  /** Bỏ qua kiểm tra trùng lặp (dùng cho "Tạo lại câu trả lời") */
  force?: boolean;
}

export interface EscalateInput {
  question: string;
  courseId: ID;
  documentId?: ID;
  pageNumber?: number;
  timeSeconds?: number;
  aiAttempt?: string;
}

export interface UseAiChatResult {
  conversation?: AiConversationDetail;
  messages: AiMessage[];
  live: LiveAnswer | null;
  isStreaming: boolean;
  isLoading: boolean;
  /** Câu hỏi người dùng vừa gửi (hiển thị ngay, chưa có trong db) */
  pendingQuestion: string | null;
  send: (options: SendOptions) => Promise<void>;
  stop: () => void;
  /** Gửi lại câu hỏi cuối — TỐN 1 lượt */
  regenerate: () => Promise<void>;
  setFeedback: (messageId: ID, feedback: 'like' | 'dislike' | null) => Promise<void>;
  report: (messageId: ID, reason: ReportReason, comment?: string) => Promise<void>;
  escalate: (input: EscalateInput) => Promise<void>;
}

/**
 * Bộ máy hội thoại AI (mốc 3).
 *
 * Chịu trách nhiệm: gửi câu hỏi, phát streaming vào một "câu trả lời sống", dừng
 * giữa dòng, tạo lại câu trả lời, phản hồi/báo sai và chuyển giảng viên. Sau mỗi
 * lượt xong, quota và danh sách hội thoại được làm mới nên chip quota đổi ngay.
 */
export function useAiChat({
  conversationId,
  mode,
  scope,
  context,
  stream = true,
  onConversationCreated,
}: UseAiChatOptions): UseAiChatResult {
  const t = useTranslations('advisor');
  const queryClient = useQueryClient();
  const [live, setLive] = useState<LiveAnswer | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [extrasByMsgId, setExtrasByMsgId] = useState<
    Record<string, Pick<AiMessage, 'actionCards' | 'quickReplies' | 'costBadge' | 'origin' | 'originDetail' | 'billed'>>
  >({});
  const handleRef = useRef<{ abort: () => void } | null>(null);
  const createdRef = useRef(onConversationCreated);
  createdRef.current = onConversationCreated;

  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'conversation', conversationId],
    queryFn: () => aiService.getConversation(conversationId as ID),
    enabled: Boolean(conversationId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const messages = useMemo(
    () =>
      (data?.messages ?? []).map((msg) => {
        const extras = extrasByMsgId[msg.id];
        return extras ? { ...msg, ...extras } : msg;
      }),
    [data, extrasByMsgId],
  );

  const invalidate = useCallback(
    async (targetConversationId?: ID) => {
      await Promise.all([
        targetConversationId
          ? queryClient.invalidateQueries({ queryKey: ['ai', 'conversation', targetConversationId] })
          : Promise.resolve(),
        queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] }),
        queryClient.invalidateQueries({ queryKey: ['ai', 'quota-state'] }),
        queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] }),
        queryClient.invalidateQueries({ queryKey: ['ai', 'saving-tip'] }),
      ]);
    },
    [queryClient],
  );

  const send = useCallback(
    async (options: SendOptions) => {
      if (handleRef.current) {
        toast.info(t('composer.busy'));
        return;
      }
      const content = options.content.trim();
      if (!content) return;

      const effectiveContext = options.context === undefined ? context : options.context;

      // Chặn gửi trùng: câu hỏi giống hệt câu vừa hỏi thì đưa người dùng về câu trả lời cũ.
      const lastUser = [...messages].reverse().find((message) => message.role === 'user');
      if (!options.force && lastUser && normalizeQuestion(lastUser.content) === normalizeQuestion(content)) {
        toast.info(t('composer.duplicate'));
        return;
      }

      const payload: SendAiMessagePayload = {
        conversationId,
        content,
        mode,
        scope,
        contextDocumentId: effectiveContext?.documentId,
        contextPage: effectiveContext?.pageNumber,
        contextTimeSeconds: effectiveContext?.timeSeconds,
        contextSelectedText: effectiveContext?.selectedText,
        codeBlock: options.codeBlock,
        clientCacheKey: questionCacheKey({
          question: content,
          mode,
          scope: scope.scope,
          courseId: effectiveContext?.courseId,
          documentId: effectiveContext?.documentId,
        }),
        allowGeneralKnowledge: options.allowGeneralKnowledge,
        stream,
      };

      setPendingQuestion(content);
      setLive({
        content: '',
        status: 'streaming',
        billed: false,
        citations: [],
        followUpQuestions: [],
      });

      let activeConversationId = conversationId;

      handleRef.current = aiService.streamMessage(payload, {
        onMeta: (event) => {
          activeConversationId = event.conversationId;
          if (!conversationId) createdRef.current?.(event.conversationId);
          setLive((prev) => (prev ? { ...prev, origin: event.origin, billed: event.billed } : prev));
        },
        onToken: (token) => {
          setLive((prev) => (prev ? { ...prev, content: prev.content + token } : prev));
        },
        onCitation: (citation) => {
          setLive((prev) => (prev ? { ...prev, citations: [...prev.citations, citation] } : prev));
        },
        onFollowUp: (questions) => {
          setLive((prev) => (prev ? { ...prev, followUpQuestions: questions } : prev));
        },
        onDone: (doneMessage) => {
          handleRef.current = null;
          if (doneMessage?.id) {
            setExtrasByMsgId((prev) => ({
              ...prev,
              [doneMessage.id]: {
                actionCards: doneMessage.actionCards,
                quickReplies: doneMessage.quickReplies,
                costBadge: doneMessage.costBadge,
                origin: doneMessage.origin,
                originDetail: doneMessage.originDetail,
                billed: doneMessage.billed,
              },
            }));
          }
          void invalidate(activeConversationId).then(() => {
            setLive(null);
            setPendingQuestion(null);
          });
        },
        onError: (error) => {
          handleRef.current = null;
          setLive(null);
          setPendingQuestion(null);
          toast.error(error.message || t('composer.failed'));
        },
      });
    },
    [context, conversationId, invalidate, messages, mode, scope, stream, t],
  );

  const stop = useCallback(() => {
    handleRef.current?.abort();
    handleRef.current = null;
    void invalidate(conversationId).then(() => {
      setLive(null);
      setPendingQuestion(null);
    });
  }, [conversationId, invalidate]);

  const regenerate = useCallback(async () => {
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    if (!lastUser) return;
    await send({ content: lastUser.content, force: true });
  }, [messages, send]);

  const setFeedback = useCallback(
    async (messageId: ID, feedback: 'like' | 'dislike' | null) => {
      await aiService.sendFeedback({ messageId, feedback });
      await invalidate(conversationId);
    },
    [conversationId, invalidate],
  );

  const report = useCallback(
    async (messageId: ID, reason: ReportReason, comment?: string) => {
      await aiService.reportAnswer({ messageId, reason, comment });
      toast.success(t('feedback.reported'));
      await invalidate(conversationId);
    },
    [conversationId, invalidate, t],
  );

  const escalate = useCallback(
    async (input: EscalateInput) => {
      await aiService.escalateToTeacher({
        question: input.question,
        conversationId,
        courseId: input.courseId,
        documentId: input.documentId,
        pageNumber: input.pageNumber,
        timeSeconds: input.timeSeconds,
        aiAttempt: input.aiAttempt,
      });
      toast.success(t('escalate.sent'));
    },
    [conversationId, t],
  );

  return {
    conversation: data,
    messages,
    live,
    isStreaming: live !== null,
    isLoading,
    pendingQuestion,
    send,
    stop,
    regenerate,
    setFeedback,
    report,
    escalate,
  };
}
