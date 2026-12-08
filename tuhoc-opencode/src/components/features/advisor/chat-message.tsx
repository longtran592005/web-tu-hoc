'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Compass, Copy, Flag, ListTree, RefreshCw, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { isCitationRuleViolated } from '@/lib/ai-citations';
import { formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AiCostBadge } from '@/components/common/ai-cost-badge';
import { MarkdownContent } from '@/components/common/markdown-content';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AiCitation, AiMessage } from '@/types';
import { CitationCard } from './citation-card';

export interface ChatMessageProps {
  message: AiMessage;
  /** Đang phát streaming (con trỏ nhấp nháy, aria-live) */
  streaming?: boolean;
  /** Tin nhắn AI cuối cùng ⇒ hiện nút "Tạo lại câu trả lời" */
  canRegenerate?: boolean;
  onOpenCitation?: (citation: AiCitation) => void;
  onFeedback?: (messageId: string, feedback: 'like' | 'dislike' | null) => void;
  onReport?: (message: AiMessage) => void;
  onRegenerate?: () => void;
  onFollowUp?: (question: string) => void;
  onRevealAnswer?: () => void;
  className?: string;
}

/**
 * Một bong bóng tin nhắn trong khung chat AI cố vấn.
 *
 * Tin nhắn của AI luôn kèm: nhãn nguồn minh bạch (mục 5), danh sách thẻ trích dẫn
 * (mục 4) và cảnh báo nếu câu trả lời dựa trên tài liệu mà thiếu nguồn hợp lệ.
 */
export function ChatMessage({
  message,
  streaming = false,
  canRegenerate = false,
  onOpenCitation,
  onFeedback,
  onReport,
  onRegenerate,
  onFollowUp,
  onRevealAnswer,
  className,
}: ChatMessageProps) {
  const t = useTranslations('advisor');
  const [copied, setCopied] = useState(false);
  const [showSources, setShowSources] = useState(false);

  const isUser = message.role === 'user';
  const citations = message.citations ?? [];
  const citationWarning = isUser ? false : isCitationRuleViolated(message.content, message.citations, message.origin);

  const copy = () => {
    void navigator.clipboard?.writeText(message.content).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    });
  };

  if (isUser) {
    return (
      <div className={cn('flex justify-end', className)}>
        <div className="max-w-[85%] space-y-2 rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
          {message.attachments?.map((attachment) =>
            attachment.kind === 'code' ? (
              <pre
                key={attachment.id}
                className="max-h-40 overflow-auto rounded-lg bg-black/25 p-2 text-[0.7rem] leading-relaxed"
              >
                <code>{attachment.code}</code>
              </pre>
            ) : null,
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex items-start gap-3', className)} data-message-id={message.id} data-origin={message.origin}>
      <div
        className="mt-1 hidden size-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary sm:flex"
        aria-hidden="true"
      >
        <Sparkles className="size-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <AiCostBadge billed={message.billed} origin={message.origin} costBadge={message.costBadge} />
          {message.originDetail ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="cursor-help text-[0.7rem] text-muted-foreground underline decoration-dotted">
                  {t('whyThisSource')}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm text-xs">{message.originDetail}</TooltipContent>
            </Tooltip>
          ) : null}
          {message.modelUsed && message.billed ? (
            <span className="text-[0.7rem] text-muted-foreground">{message.modelUsed}</span>
          ) : null}
          {message.latencyMs ? (
            <span className="text-[0.7rem] tabular-nums text-muted-foreground">{message.latencyMs} ms</span>
          ) : null}
        </div>

        <div
          aria-live={streaming ? 'polite' : undefined}
          aria-busy={streaming || undefined}
          className="rounded-2xl border border-border/60 bg-background/70 px-4 py-3.5 shadow-sm"
        >
          {message.content ? (
            <MarkdownContent
              content={message.content}
              citations={citations.length > 0 ? citations : undefined}
              onCitationClick={(citation) => onOpenCitation?.(citation)}
              citationUnavailableLabel={t('sources.unavailable')}
            />
          ) : streaming ? (
            <p className="text-sm text-muted-foreground">{t('thinking')}</p>
          ) : null}
          {streaming ? <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-text-bottom" aria-hidden="true" /> : null}

          {message.socraticHints && message.socraticHints.length > 0 ? (
            <ul className="mt-3 space-y-1.5 rounded-xl bg-accent/40 p-3 text-sm">
              {message.socraticHints.map((hint, index) => (
                <li key={index} className="flex gap-2">
                  <span className="text-primary" aria-hidden="true">
                    ?
                  </span>
                  <span>{hint}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {message.socraticHints && message.socraticHints.length > 0 && onRevealAnswer ? (
            <Button size="sm" variant="outline" className="mt-3" onClick={onRevealAnswer}>
              {t('socratic.reveal')}
            </Button>
          ) : null}

          {message.actionCards && message.actionCards.length > 0 ? (
            <div className="mt-3 space-y-2.5" data-testid="advisor-action-cards">
              {message.actionCards.map((card, index) => (
                <div
                  key={`${card.type}-${card.href}-${index}`}
                  className="flex flex-col gap-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    {card.title ? (
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Compass className="size-4 shrink-0 text-primary" />
                        <span>{card.title}</span>
                        {card.standardWeeks ? (
                          <span className="text-xs font-normal text-muted-foreground">
                            · {card.standardWeeks} tuần
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                    {card.description ? (
                      <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">{card.description}</p>
                    ) : null}
                  </div>
                  <Button
                    asChild
                    size="sm"
                    variant={card.type === 'roadmap_proposal' ? 'default' : 'outline'}
                    className="h-auto w-full justify-between whitespace-normal py-2 text-left sm:w-auto sm:self-start"
                  >
                    <Link href={card.href}>
                      <span>{card.label}</span>
                      <ArrowRight className="ml-2 size-3.5 shrink-0" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          ) : null}

          {message.quickReplies && message.quickReplies.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2" data-testid="advisor-quick-replies">
              {message.quickReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  className="rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                  onClick={() => onFollowUp?.(reply)}
                >
                  {reply}
                </button>
              ))}
            </div>
          ) : null}

          {message.followUpQuestions && message.followUpQuestions.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {message.followUpQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  onClick={() => onFollowUp?.(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {citations.length > 0 ? (
          <div className="space-y-2">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              onClick={() => setShowSources((value) => !value)}
              aria-expanded={showSources}
            >
              <ListTree className="size-3.5" aria-hidden="true" />
              {t('sources.fromAnswer', { count: citations.length })}
            </button>
            {showSources ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {citations.map((citation, index) => (
                  <CitationCard
                    key={citation.id}
                    citation={citation}
                    index={index + 1}
                    onOpen={onOpenCitation}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {citationWarning ? (
          <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('citationWarning')}
          </p>
        ) : null}

        {message.billed ? (
          <div className="flex items-center gap-1 text-[0.7rem] text-muted-foreground">
            <Badge variant="outline" className="rounded-full text-[0.65rem] font-normal">
              −1
            </Badge>
            {t('creditUsed', { tokens: message.tokensUsed ?? 0 })}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={copy}>
            {copied ? <Check className="size-3.5 text-success" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? t('actions.copied') : t('actions.copy')}
          </Button>
          {onFeedback ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                className={cn('h-7 px-2', message.feedback === 'like' && 'text-success')}
                aria-pressed={message.feedback === 'like'}
                aria-label={t('feedback.like')}
                onClick={() => onFeedback(message.id, message.feedback === 'like' ? null : 'like')}
              >
                <ThumbsUp className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className={cn('h-7 px-2', message.feedback === 'dislike' && 'text-destructive')}
                aria-pressed={message.feedback === 'dislike'}
                aria-label={t('feedback.dislike')}
                onClick={() => onFeedback(message.id, message.feedback === 'dislike' ? null : 'dislike')}
              >
                <ThumbsDown className="size-3.5" aria-hidden="true" />
              </Button>
            </>
          ) : null}
          {onReport ? (
            <Button
              size="sm"
              variant="ghost"
              className={cn('h-7 gap-1 px-2 text-xs', message.reported && 'text-destructive')}
              onClick={() => onReport(message)}
            >
              <Flag className="size-3.5" aria-hidden="true" />
              {t('feedback.report')}
            </Button>
          ) : null}
          {canRegenerate && onRegenerate ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={onRegenerate}>
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  {t('actions.regenerate')}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="text-xs">{t('actions.regenerateHint')}</TooltipContent>
            </Tooltip>
          ) : null}
          {message.citations?.[0]?.kind === 'video' && message.citations[0].timeSeconds !== undefined ? (
            <span className="ml-1 text-[0.7rem] tabular-nums text-muted-foreground">
              {t('sources.videoAt', { time: formatTimecode(message.citations[0].timeSeconds) })}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
