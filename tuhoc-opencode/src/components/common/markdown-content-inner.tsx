'use client';

import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import type { PluggableList } from 'unified';
import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github.css';
import { Check, Copy } from 'lucide-react';
import { citationIsAvailable, citationLabel, linkifyCitations } from '@/lib/ai-citations';
import { cn } from '@/lib/utils';
import type { AiCitation } from '@/types';

/**
 * Hiển thị Markdown an toàn (mục 8: sanitize Markdown).
 *
 * Cách bảo vệ:
 * 1. KHÔNG bật `rehype-raw`, nên HTML thô trong nội dung không bao giờ được render.
 * 2. `rehype-sanitize` chạy TRƯỚC KaTeX/highlight với schema được nới đúng mức để
 *    giữ các lớp `math-inline`/`language-*`, còn lại dùng schema mặc định của
 *    GitHub (chặn script, iframe, sự kiện inline…).
 * 3. `urlTransform` mặc định của react-markdown loại bỏ `javascript:` và các
 *    giao thức nguy hiểm trong link.
 */

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    'math',
    'semantics',
    'mrow',
    'mi',
    'mo',
    'mn',
    'msup',
    'msub',
    'msubsup',
    'mfrac',
    'msqrt',
    'mroot',
    'mtext',
    'mspace',
    'mover',
    'munder',
    'mtable',
    'mtr',
    'mtd',
    'annotation',
  ],
  attributes: {
    ...defaultSchema.attributes,
    span: [['className', 'math', 'math-inline', 'math-display']],
    div: [['className', 'math', 'math-inline', 'math-display']],
    code: [['className', 'language-*', 'math-inline', 'math-display']],
  },
};

function CopyButton({ text, className }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1_600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-md border border-border bg-background/80 text-muted-foreground transition-colors hover:text-foreground',
        className,
      )}
      aria-label="Sao chép nội dung"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => setCopied(true));
      }}
    >
      {copied ? <Check className="size-3.5 text-success" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
    </button>
  );
}

const components: Components = {
  a({ href, children, ...props }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" {...props}>
        {children}
      </a>
    );
  },
  pre({ children, ...props }) {
    const raw = extractText(children);
    return (
      <div className="group relative my-3">
        <pre
          {...props}
          className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs leading-relaxed text-slate-100 [&>code]:!bg-transparent [&>code]:!text-slate-100"
        >
          {children}
        </pre>
        <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100">
          <CopyButton text={raw} />
        </div>
      </div>
    );
  },
  table({ children, ...props }) {
    return (
      <div className="my-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm" {...props}>
          {children}
        </table>
      </div>
    );
  },
  th({ children, ...props }) {
    return (
      <th className="border border-border bg-muted/50 px-3 py-2 text-left font-semibold" {...props}>
        {children}
      </th>
    );
  },
  td({ children, ...props }) {
    return (
      <td className="border border-border px-3 py-2 align-top" {...props}>
        {children}
      </td>
    );
  },
  blockquote({ children, ...props }) {
    return (
      <blockquote className="my-3 border-l-4 border-primary/40 bg-primary/5 px-4 py-2 italic" {...props}>
        {children}
      </blockquote>
    );
  },
};

/** Lấy toàn bộ văn bản bên trong một cây React (để sao chép code) */
function extractText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (typeof node === 'object' && 'props' in node) {
    return extractText((node as { props?: { children?: React.ReactNode } }).props?.children);
  }
  return '';
}

/** Nhận diện href neo của chip trích dẫn: `#cite-3` → 3 */
function parseCiteHref(href?: string): number | null {
  if (!href) return null;
  const match = /^#cite-(\d{1,2})$/.exec(href);
  if (!match) return null;
  const index = Number(match[1]);
  return Number.isFinite(index) && index > 0 ? index : null;
}

export interface CitationRenderOptions {
  citations?: AiCitation[];
  onCitationClick?: (citation: AiCitation, index: number) => void;
  /** Nhãn i18n khi nguồn không còn khả dụng */
  unavailableLabel?: string;
}

/**
 * Tạo bộ `components` cho ReactMarkdown. Khi có `citations`, mọi `[n]` trong văn
 * bản trở thành chip bấm được để mở đúng trang PDF / đúng giây video (mốc 3, mục 4).
 * Chip có cả màu và icon/chữ nên không phụ thuộc riêng vào màu sắc (a11y).
 */
function createComponents(options: CitationRenderOptions = {}): Components {
  const { citations, onCitationClick, unavailableLabel } = options;

  return {
    ...components,
    a({ href, children, ...props }) {
      const citeIndex = parseCiteHref(href);
      if (citeIndex !== null) {
        const citation = citations?.[citeIndex - 1];
        const available = citation ? citationIsAvailable(citation) : false;
        const label = citation && available ? citationLabel(citation) : (unavailableLabel ?? 'Nguồn không còn khả dụng');
        return (
          <button
            type="button"
            data-cite-index={citeIndex}
            title={label}
            aria-label={`[${citeIndex}] ${label}`}
            aria-disabled={!available}
            className={cn(
              'mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1 align-super text-[0.65rem] font-semibold tabular-nums transition-colors',
              available
                ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/20'
                : 'cursor-not-allowed border-border bg-muted text-muted-foreground',
            )}
            onClick={() => {
              if (!citation || !available) return;
              onCitationClick?.(citation, citeIndex);
            }}
          >
            {citeIndex}
          </button>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" {...props}>
          {children}
        </a>
      );
    },
  };
}

export interface MarkdownContentProps {
  content: string;
  className?: string;
  /** Danh sách trích dẫn để `[n]` trở thành chip bấm được (mốc 3) */
  citations?: AiCitation[];
  onCitationClick?: (citation: AiCitation, index: number) => void;
  /** Nhãn hiển thị khi nguồn trích dẫn không còn tồn tại */
  citationUnavailableLabel?: string;
}

/** Khối hiển thị Markdown (hỗ trợ GFM, KaTeX, highlight cú pháp) */
export function MarkdownContent({
  content,
  className,
  citations,
  onCitationClick,
  citationUnavailableLabel,
}: MarkdownContentProps) {
  const plugins = useMemo(
    () => ({
      remark: [remarkGfm, remarkMath] as PluggableList,
      rehype: [[rehypeSanitize, sanitizeSchema], rehypeKatex, rehypeHighlight] as PluggableList,
    }),
    [],
  );

  const renderComponents = useMemo(
    () => (citations && citations.length > 0 ? createComponents({ citations, onCitationClick, unavailableLabel: citationUnavailableLabel }) : components),
    [citations, onCitationClick, citationUnavailableLabel],
  );

  const rendered = useMemo(() => (citations && citations.length > 0 ? linkifyCitations(content) : content), [content, citations]);

  return (
    <div className={cn('prose prose-sm max-w-none dark:prose-invert prose-headings:scroll-mt-20', className)}>
      <ReactMarkdown components={renderComponents} remarkPlugins={plugins.remark} rehypePlugins={plugins.rehype}>
        {rendered}
      </ReactMarkdown>
    </div>
  );
}

/** Phiên bản rút gọn (chỉ một dòng, không xuống dòng) dùng cho tooltip/nhãn */
export function MarkdownInline({ content, className }: MarkdownContentProps) {
  return (
    <span className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeSanitize, sanitizeSchema], rehypeKatex] as PluggableList}
        components={{ p: ({ children }) => <>{children}</> }}
      >
        {content}
      </ReactMarkdown>
    </span>
  );
}
