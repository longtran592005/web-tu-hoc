'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { ListSkeleton } from '@/components/common/skeletons';
import { Button } from '@/components/ui/button';
import type { CodeEditorProps } from './code-editor-inner';

/**
 * Vỏ **nạp chậm** của trình soạn mã Monaco (mốc 5, mục 7 — hiệu năng).
 *
 * Trước 8c, Monaco (~4 MB chunk) được tải ngay khi mở trang code, tạo long task
 * 4–5 giây trên mobile. Nay trang hiển thị một vùng soạn thảo nhẹ (textarea
 * read-only) và chỉ tải Monaco khi người dùng bấm/ chạm vào vùng đó. Nhờ vậy
 * TBT của lần tải đầu giảm mạnh; người dùng vẫn có thể xem mã ngay.
 */
const CodeEditorInner = dynamic(() => import('./code-editor-inner').then((module) => module.CodeEditorInner), {
  ssr: false,
  loading: () => <ListSkeleton rows={3} />,
});

export function CodeEditor(props: CodeEditorProps) {
  const t = useTranslations('code.editor');
  const [activated, setActivated] = useState(false);

  if (activated) return <CodeEditorInner {...props} />;

  return (
    <div className="flex h-full min-h-[320px] flex-col overflow-hidden rounded-xl border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-2 py-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t('lightTitle')}</span>
        <Button type="button" size="sm" variant="secondary" onClick={() => setActivated(true)}>
          {t('loadFull')}
        </Button>
      </div>
      <div className="relative flex-1">
        <textarea
          readOnly
          data-testid="code-fallback-editor"
          aria-label={t('ariaLabel')}
          value={props.value}
          onClick={() => setActivated(true)}
          onFocus={() => setActivated(true)}
          className="h-full min-h-[280px] w-full resize-none bg-background p-3 font-mono text-sm leading-6 outline-none"
          spellCheck={false}
        />
        <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg border border-border/60 bg-background/90 px-3 py-2 text-xs text-muted-foreground shadow-sm">
          {t('lightHint')}
        </div>
      </div>
    </div>
  );
}
