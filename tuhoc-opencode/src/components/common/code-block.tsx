'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import hljs from 'highlight.js/lib/core';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import { Check, Copy, ExternalLink, Play, Timer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { HIGHLIGHT_LANGUAGE } from '@/lib/lecture-notes';
import { saveCodeDraft } from '@/lib/code-draft';
import { formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { LectureNoteLanguage } from '@/types';

hljs.registerLanguage('c', c);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('java', java);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('sql', sql);

export interface CodeBlockProps {
  code: string;
  language: LectureNoteLanguage;
  fileName?: string;
  highlightLines?: number[];
  /** Cho phép chuyển sang trình luyện code */
  runnable?: boolean;
  /** Mốc thời gian gắn với block (giây) */
  videoTimestamp?: number | null;
  onSeek?: (seconds: number) => void;
  /** Tài liệu chứa block (để trình luyện code biết nguồn) */
  sourceDocumentId?: string;
  sourceDocumentTitle?: string;
  className?: string;
  /** Ẩn thanh công cụ (dùng khi soạn thảo) */
  compact?: boolean;
}

/**
 * Khung code cho "Nội dung bài giảng" và cho Markdown.
 *
 * Có: tô sáng cú pháp (highlight.js, chạy theo từng dòng để làm nổi bật dòng chỉ
 * định), nút Copy, nhãn tên file, mốc thời gian bấm để nhảy video, và nút
 * "Mở trong trình luyện code" (chuyển code sang Monaco ở mốc 5).
 */
export function CodeBlock({
  code,
  language,
  fileName,
  highlightLines = [],
  runnable = false,
  videoTimestamp,
  onSeek,
  sourceDocumentId,
  sourceDocumentTitle,
  className,
  compact = false,
}: CodeBlockProps) {
  const t = useTranslations('lectureNotes.code');
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1_600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const highlightedLines = useMemo(() => {
    const hljsLanguage = HIGHLIGHT_LANGUAGE[language] ?? 'javascript';
    return code.split('\n').map((line, index) => {
      let html = '';
      try {
        html = hljs.highlight(line, { language: hljsLanguage, ignoreIllegals: true }).value;
      } catch {
        html = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }
      return { number: index + 1, html, isHighlighted: highlightLines.includes(index + 1) };
    });
  }, [code, language, highlightLines]);

  const handleOpenInPractice = () => {
    saveCodeDraft({
      code,
      language,
      fileName,
      sourceDocumentId,
      sourceDocumentTitle,
    });
    // Mốc 5: mở thẳng trình luyện code tự do; code được đọc lại từ cầu nối sessionStorage
    router.push(`/code/playground?lang=${language}`);
  };

  return (
    <figure className={cn('overflow-hidden rounded-xl border border-border bg-muted/30', className)}>
      <figcaption className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/50 px-3 py-2 text-xs">
        <span className="rounded bg-background px-1.5 py-0.5 font-mono font-medium uppercase tracking-wide text-muted-foreground">
          {language}
        </span>
        {fileName ? <span className="truncate font-mono text-foreground">{fileName}</span> : null}

        {typeof videoTimestamp === 'number' && videoTimestamp !== null && onSeek ? (
          <button
            type="button"
            onClick={() => onSeek(videoTimestamp)}
            className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary transition-colors hover:bg-primary/20"
          >
            <Timer className="size-3" aria-hidden="true" />
            {formatTimecode(videoTimestamp)}
          </button>
        ) : null}

        {compact ? null : (
          <div className="ml-auto flex items-center gap-1">
            {runnable ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleOpenInPractice}
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Play className="size-3" aria-hidden="true" />
                    {t('openInPractice')}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">{t('openInPracticeHint')}</TooltipContent>
              </Tooltip>
            ) : null}

            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(code).then(() => setCopied(true))}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
              aria-label={t('copy')}
            >
              {copied ? <Check className="size-3 text-success" aria-hidden="true" /> : <Copy className="size-3" aria-hidden="true" />}
              {copied ? t('copied') : t('copy')}
            </button>
          </div>
        )}
      </figcaption>

      <div className="max-h-[28rem] overflow-auto">
        <pre className="min-w-full py-2 text-[12.5px] leading-6">
          <code className="block font-mono">
            {highlightedLines.map((line) => (
              <span
                key={line.number}
                className={cn(
                  'flex min-w-full',
                  line.isHighlighted && 'bg-warning/15 ring-1 ring-inset ring-warning/30',
                )}
              >
                <span
                  aria-hidden="true"
                  className="w-9 shrink-0 select-none pr-3 text-right text-muted-foreground"
                >
                  {line.number}
                </span>
                <span className="flex-1 whitespace-pre pr-3" dangerouslySetInnerHTML={{ __html: line.html || ' ' }} />
              </span>
            ))}
          </code>
        </pre>
      </div>
    </figure>
  );
}
