'use client';

import { useEffect, useRef, useState } from 'react';
import { Code2, CornerDownLeft, Lightbulb, Send, Sparkles, Square, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AI_CODE_MAX_LINES, AI_INPUT_MAX_CHARS } from '@/lib/constants';
import { countCodeLines } from '@/lib/ai-questions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { AdvisorQuickSuggestion } from '@/services';
import type { AiChatMode } from '@/types';

/** Ngôn ngữ hỗ trợ tô sáng khi giải thích code (mốc 3, chế độ 3) */
export const CODE_LANGUAGES = ['c', 'cpp', 'java', 'python', 'javascript', 'typescript', 'sql', 'html', 'css'] as const;

export interface ComposerSubmit {
  content: string;
  codeBlock?: { language: string; code: string };
  /** Cho phép AI trả lời bằng kiến thức chung (tốn 1 lượt) */
  allowGeneralKnowledge?: boolean;
}

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (options: ComposerSubmit) => void;
  onStop?: () => void;
  mode: AiChatMode;
  /** Đang phát streaming ⇒ khoá gửi, hiện nút Dừng */
  streaming?: boolean;
  /** Hết lượt AI ⇒ nút gửi chuyển thành "tìm miễn phí" */
  quotaExhausted?: boolean;
  suggestions?: AdvisorQuickSuggestion[];
  onUseSuggestion?: (suggestion: AdvisorQuickSuggestion) => void;
  maxChars?: number;
  /** Nhãn phạm vi đang dùng, hiển thị ngay trên ô nhập */
  scopeLabel?: string;
  compact?: boolean;
  autoFocus?: boolean;
  className?: string;
}

/**
 * Ô soạn câu hỏi cho AI cố vấn (mốc 3, mục 1 & 7).
 *
 * Có: đếm ký tự + giới hạn độ dài, Enter để gửi / Shift+Enter xuống dòng, khoá gửi
 * khi đang phát, nút Dừng, gợi ý câu hỏi tương tự (miễn phí) và chế độ dán code.
 */
export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  mode,
  streaming = false,
  quotaExhausted = false,
  suggestions = [],
  onUseSuggestion,
  maxChars = AI_INPUT_MAX_CHARS,
  scopeLabel,
  compact = false,
  autoFocus = false,
  className,
}: ChatComposerProps) {
  const t = useTranslations('advisor.composer');
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState<string>('c');
  const [showSuggestions, setShowSuggestions] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isCodeMode = mode === 'code-explain';
  const codeLines = countCodeLines(code);
  const codeTooLong = codeLines > AI_CODE_MAX_LINES;
  const tooLong = value.length > maxChars;
  const canSend = !streaming && !tooLong && (value.trim().length > 0 || (isCodeMode && code.trim().length > 0));

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  const submit = () => {
    if (!canSend) return;
    onSubmit({
      content: value.trim() || (isCodeMode ? t('codeOnlyQuestion') : ''),
      codeBlock: isCodeMode && code.trim() ? { language, code } : undefined,
    });
    setShowSuggestions(false);
  };

  return (
    <div className={cn('space-y-2', className)}>
      {suggestions.length > 0 && showSuggestions ? (
        <div className="space-y-1.5 rounded-xl border border-info/30 bg-info/5 p-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-info">
            <Lightbulb className="size-3.5" aria-hidden="true" />
            {t('similarTitle')}
            <Badge variant="outline" className="rounded-full text-[0.6rem] font-normal">
              {t('free')}
            </Badge>
          </div>
          <ul className="space-y-1">
            {suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <button
                  type="button"
                  className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-info/10"
                  onClick={() => {
                    onUseSuggestion?.(suggestion);
                    setShowSuggestions(false);
                  }}
                >
                  {suggestion.question}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {isCodeMode ? (
        <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium">
              <Code2 className="size-3.5" aria-hidden="true" />
              {t('codeLabel')}
            </span>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="h-7 w-32 text-xs" aria-label={t('languageLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CODE_LANGUAGES.map((item) => (
                  <SelectItem key={item} value={item} className="text-xs">
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Textarea
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={t('codePlaceholder')}
            rows={compact ? 5 : 8}
            spellCheck={false}
            className="font-mono text-xs"
            aria-label={t('codeLabel')}
            aria-invalid={codeTooLong}
          />
          <p className={cn('text-[0.7rem] tabular-nums', codeTooLong ? 'text-destructive' : 'text-muted-foreground')}>
            {t('codeLines', { count: codeLines, max: AI_CODE_MAX_LINES })}
          </p>
        </div>
      ) : null}

      <div className="relative">
        <Textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setShowSuggestions(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={isCodeMode ? t('codeQuestionPlaceholder') : t('placeholder')}
          rows={compact ? 2 : 3}
          className="resize-none pb-8 pr-3 text-sm"
          aria-label={t('placeholder')}
          aria-invalid={tooLong}
        />
        <div className="pointer-events-none absolute inset-x-3 bottom-2 flex items-center justify-between text-[0.7rem]">
          <span className="pointer-events-auto flex items-center gap-2 text-muted-foreground">
            {scopeLabel ? (
              <Badge variant="secondary" className="rounded-full text-[0.6rem] font-normal">
                {scopeLabel}
              </Badge>
            ) : null}
            {quotaExhausted ? (
              <span className="flex items-center gap-1 text-warning-foreground">
                <Sparkles className="size-3" aria-hidden="true" />
                {t('freeOnly')}
              </span>
            ) : (
              <span className="hidden items-center gap-1 sm:flex">
                <CornerDownLeft className="size-3" aria-hidden="true" />
                {t('enterHint')}
              </span>
            )}
          </span>
          <span className={cn('tabular-nums', tooLong ? 'text-destructive' : 'text-muted-foreground')}>
            {value.length}/{maxChars}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.7rem] text-muted-foreground">
          {quotaExhausted ? t('exhaustedHint') : t('hint')}
        </p>
        <span className="flex items-center gap-2">
          {quotaExhausted ? (
            <Badge variant="outline" className="rounded-full text-[0.65rem] font-normal">
              <Zap className="mr-1 size-3" aria-hidden="true" />
              {t('noCredit')}
            </Badge>
          ) : null}
          {streaming ? (
            <Button size="sm" variant="outline" onClick={onStop}>
              <Square className="mr-1 size-3.5" aria-hidden="true" />
              {t('stop')}
            </Button>
          ) : (
            <Button size="sm" onClick={submit} disabled={!canSend}>
              <Send className="mr-1 size-3.5" aria-hidden="true" />
              {quotaExhausted ? t('sendFree') : t('send')}
            </Button>
          )}
        </span>
      </div>
    </div>
  );
}
