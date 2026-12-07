'use client';

import { useCallback } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { citationHref, citationIsAvailable } from '@/lib/ai-citations';
import type { AiCitation } from '@/types';

/** Sự kiện yêu cầu trình phát video tua tới một giây cụ thể (mốc 3, mục 4) */
export const SEEK_TO_EVENT = 'alh:seek-to';

export interface SeekToDetail {
  documentId?: string;
  seconds: number;
}

/**
 * Mở một trích dẫn ở đúng vị trí.
 *
 * - Đang ở sẵn trang video và trích dẫn là video ⇒ phát sự kiện `alh:seek-to`
 *   để tua tới đúng giây mà không phải tải lại trang.
 * - Ngược lại ⇒ điều hướng tới `/documents/[id]?page=N` hoặc `/video/[id]?t=N`.
 */
export function useOpenCitation() {
  const router = useRouter();
  const pathname = usePathname();

  return useCallback(
    (citation: AiCitation) => {
      if (!citationIsAvailable(citation)) return;
      const href = citationHref(citation);
      if (!href) return;

      if (
        citation.kind === 'video' &&
        typeof citation.timeSeconds === 'number' &&
        pathname.startsWith('/video')
      ) {
        window.dispatchEvent(
          new CustomEvent<SeekToDetail>(SEEK_TO_EVENT, {
            detail: { documentId: citation.documentId, seconds: citation.timeSeconds },
          }),
        );
        return;
      }

      router.push(href);
    },
    [pathname, router],
  );
}
