'use client';

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { Loader2, Minus, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { CodeLanguage } from '@/types';

/**
 * Trình soạn mã **Monaco** cho mốc 5 (mục 3).
 *
 * - Monaco được **nạp cục bộ** (không tải từ CDN) và chỉ vào bundle khi mở trang
 *   luyện code (`next/dynamic` + `ssr: false`) nên không làm tăng First Load JS
 *   của các trang khác.
 * - Worker dùng file trong `node_modules/monaco-editor` để chạy ngoài luồng chính.
 * - Chế độ đọc màn hình: đặt `accessibilitySupport: 'auto'` + `ariaLabel` cho vùng
 *   soạn thảo (a11y mục 7).
 */

const MONACO_LANGUAGE: Record<CodeLanguage, string> = {
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  python: 'python',
  sql: 'sql',
  javascript: 'javascript',
};

let workersInstalled = false;

/** Cấu hình worker của Monaco một lần cho cả phiên trình duyệt */
function installWorkers(): void {
  if (workersInstalled) return;
  workersInstalled = true;

  type MonacoEnvironment = {
    getWorker: (moduleId: string, label: string) => Worker;
  };

  const globalScope = self as unknown as { MonacoEnvironment?: MonacoEnvironment };
  globalScope.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string): Worker {
      /* Lưu ý: phải trỏ tới tệp trong `src/lib/monaco/` bằng đường dẫn TƯƠNG ĐỐI.
         Nếu truyền thẳng định danh gói (`monaco-editor/language/...`) thì webpack
         xem tệp là asset thô và `next build` sẽ lỗi khi nén Terser (mã ESM không
         biên dịch được). Xem `src/lib/monaco/editor.worker.ts`. */
      if (label === 'typescript' || label === 'javascript') {
        return new Worker(new URL('../../../lib/monaco/ts.worker.ts', import.meta.url));
      }
      return new Worker(new URL('../../../lib/monaco/editor.worker.ts', import.meta.url));
    },
  };
}

export interface CodeEditorProps {
  language: CodeLanguage;
  value: string;
  onChange: (value: string) => void;
  /** Ctrl/Cmd + Enter */
  onRun?: () => void;
  /** Ctrl/Cmd + Shift + Enter */
  onSubmit?: () => void;
  getValueRef?: MutableRefObject<(() => string) | null>;
  readOnly?: boolean;
  className?: string;
}

export function CodeEditorInner({ language, value, onChange, onRun, onSubmit, getValueRef, readOnly = false, className }: CodeEditorProps) {
  const t = useTranslations('code.editor');
  const { resolvedTheme } = useTheme();
  const [fontSize, setFontSize] = useState(14);
  const [ready, setReady] = useState(false);

  const runRef = useRef(onRun);
  const submitRef = useRef(onSubmit);
  useEffect(() => {
    runRef.current = onRun;
    submitRef.current = onSubmit;
  }, [onRun, onSubmit]);

  useEffect(() => {
    installWorkers();
    loader.config({ monaco });
    // Theme Monaco mặc định dùng #608b4e cho comment trên nền #1e1e1e (4.2:1).
    // Tăng độ sáng để đạt WCAG AA mà vẫn giữ tông xanh của VS Code.
    monaco.editor.defineTheme('alh-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [{ token: 'comment', foreground: '8fbf7a' }],
      colors: {},
    });
    monaco.editor.defineTheme('alh-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {},
    });
    setReady(true);
  }, []);

  const options = useMemo(
    () => ({
      minimap: { enabled: false },
      fontSize,
      tabSize: 4,
      wordWrap: 'on' as const,
      scrollBeyondLastLine: false,
      automaticLayout: true,
      smoothScrolling: true,
      renderWhitespace: 'selection' as const,
      padding: { top: 12, bottom: 12 },
      fixedOverflowWidgets: true,
      readOnly,
      ariaLabel: t('ariaLabel'),
      accessibilitySupport: 'auto' as const,
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
    }),
    [fontSize, readOnly, t],
  );

  return (
    <div className={cn('flex h-full min-h-[320px] flex-col overflow-hidden rounded-xl border border-border', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-2 py-1.5">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            onClick={() => setFontSize((size) => Math.max(11, size - 1))}
            aria-label={t('decreaseFont')}
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="min-w-8 text-center text-xs tabular-nums text-muted-foreground">{fontSize}px</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            onClick={() => setFontSize((size) => Math.min(24, size + 1))}
            aria-label={t('increaseFont')}
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
        <div className="flex items-center gap-2 text-[0.7rem] text-muted-foreground">
          <RotateCcw className="size-3" aria-hidden="true" />
          <span>{t('shortcuts')}</span>
        </div>
      </div>

      <div className="relative flex-1">
        {!ready ? (
          <div className="grid h-full place-items-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t('loading')}
            </span>
          </div>
        ) : null}
        {ready ? (
          <Editor
            language={MONACO_LANGUAGE[language]}
            value={value}
            theme={resolvedTheme === 'dark' ? 'alh-dark' : 'alh-light'}
            options={options}
            onChange={(next) => onChange(next ?? '')}
            onMount={(editorInstance, monacoInstance) => {
              if (getValueRef) {
                getValueRef.current = () => editorInstance.getValue();
              }
              editorInstance.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
                runRef.current?.();
              });
              editorInstance.addCommand(
                monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyMod.Shift | monacoInstance.KeyCode.Enter,
                () => {
                  submitRef.current?.();
                },
              );
              editorInstance.focus();
            }}
            height="100%"
            loading={
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {t('loading')}
              </span>
            }
          />
        ) : null}
      </div>
    </div>
  );
}
