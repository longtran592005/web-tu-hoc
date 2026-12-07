'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Thông báo cấp trang khi một phần dữ liệu của trang gọi endpoint STUB 501.
 *
 * DATA-1: các trang phụ thuộc endpoint chưa cài đặt (B2+) phải hiện khối
 * "Sắp ra mắt" thay vì im lặng hiển thị số 0 / danh sách rỗng. Component này
 * lắng nghe React Query cache: nếu có query ĐANG được dùng (có observer) trả
 * lỗi 501/NOT_IMPLEMENTED thì hiện một dải thông báo ngay đầu nội dung trang.
 * Trang nào tự vẽ khối UnderDevelopment chi tiết vẫn giữ nguyên khối đó.
 */
export function StubNotice() {
  const t = useTranslations('common');
  const queryClient = useQueryClient();
  const [stubCount, setStubCount] = useState(0);

  useEffect(() => {
    const cache = queryClient.getQueryCache();
    const sync = () => {
      const count = cache.findAll({
        predicate: (query) => {
          if (query.state.status !== 'error') return false;
          // Chỉ tính query của trang đang mở (bỏ query cũ còn trong cache).
          if (query.getObserversCount() === 0) return false;
          const error = query.state.error as
            | { status?: number; code?: string }
            | null
            | undefined;
          if (!error || typeof error !== 'object') return false;
          return (
            error.status === 501 ||
            error.code === 'NOT_IMPLEMENTED' ||
            error.code === 'STUB_ENDPOINT'
          );
        },
      }).length;
      setStubCount((previous) => (previous === count ? previous : count));
    };
    sync();
    return cache.subscribe(sync);
  }, [queryClient]);

  if (stubCount === 0) return null;

  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <p>
        <span className="font-medium text-foreground">{t('underDevelopmentTitle')}</span>{' '}
        {t('underDevelopmentDesc')}
      </p>
    </div>
  );
}
