'use client';

import { Component, type ReactNode, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useUiStore } from '@/stores/ui.store';

/**
 * Vỏ nhẹ của bảng tìm kiếm Ctrl+K kèm ErrorBoundary cục bộ.
 */
const GlobalSearchDialog = dynamic(
  () => import('./global-search-dialog').then((module) => module.GlobalSearchDialog),
  { ssr: false },
);

export class SearchErrorBoundary extends Component<
  { children: ReactNode; onClose: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="dialog"
          aria-label="Lỗi hộp tìm kiếm"
          className="fixed inset-x-0 top-20 z-50 mx-auto max-w-md rounded-xl border border-destructive/40 bg-background p-4 shadow-lg"
        >
          <p className="text-sm font-medium text-destructive">Không thể mở hộp tìm kiếm lúc này.</p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              className="rounded-md border px-3 py-1 text-xs"
              onClick={() => this.setState({ hasError: false })}
            >
              Thử lại
            </button>
            <button
              type="button"
              className="rounded-md bg-primary px-3 py-1 text-xs text-primary-foreground"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onClose();
              }}
            >
              Đóng
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function GlobalSearch() {
  const open = useUiStore((state) => state.commandOpen);
  const setOpen = useUiStore((state) => state.setCommandOpen);
  const toggleCommand = useUiStore((state) => state.toggleCommand);

  useEffect(() => {
    // Khôi phục an toàn nếu dữ liệu localStorage bị hỏng
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (!key.startsWith('alh')) continue;
        const raw = window.localStorage.getItem(key);
        if (raw && (raw.startsWith('{') || raw.startsWith('['))) {
          try {
            JSON.parse(raw);
          } catch {
            window.localStorage.removeItem(key);
          }
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        toggleCommand();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [toggleCommand]);

  return open ? (
    <SearchErrorBoundary onClose={() => setOpen(false)}>
      <GlobalSearchDialog />
    </SearchErrorBoundary>
  ) : null;
}
