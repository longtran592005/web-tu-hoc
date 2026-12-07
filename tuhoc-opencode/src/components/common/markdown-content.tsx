'use client';

import { Suspense, lazy } from 'react';
import { cn } from '@/lib/utils';
import type { MarkdownContentProps } from './markdown-content-inner';

/**
 * Vỏ nạp chậm cho Markdown (Mốc 8b — hiệu năng).
 *
 * `react-markdown` + remark/rehype + KaTeX + highlight.js nặng gần 700 KB; trước
 * đây chúng nằm trong First Load JS của **mọi** trang vì widget AI dùng chung.
 * Tách sang chunk riêng giúp trang hiện khung ngay, Markdown được tải sau.
 *
 * Fallback cố ý hiển thị **văn bản thô** (không render HTML) để nội dung vẫn đọc
 * được và test không phải chờ chunk; khi chunk tải xong, component thật thay thế.
 */

const MarkdownContentInner = lazy(() =>
  import('./markdown-content-inner').then((module) => ({ default: module.MarkdownContent })),
);
const MarkdownInlineInner = lazy(() =>
  import('./markdown-content-inner').then((module) => ({ default: module.MarkdownInline })),
);

export function MarkdownContent({ content, className, ...props }: MarkdownContentProps) {
  return (
    <Suspense
      fallback={
        <div
          className={cn('prose prose-sm max-w-none whitespace-pre-wrap dark:prose-invert', className)}
          aria-busy="true"
        >
          {content}
        </div>
      }
    >
      <MarkdownContentInner content={content} className={className} {...props} />
    </Suspense>
  );
}

export function MarkdownInline({ content, className }: MarkdownContentProps) {
  return (
    <Suspense
      fallback={
        <span className={className} aria-busy="true">
          {content}
        </span>
      }
    >
      <MarkdownInlineInner content={content} className={className} />
    </Suspense>
  );
}

export type { MarkdownContentProps } from './markdown-content-inner';
