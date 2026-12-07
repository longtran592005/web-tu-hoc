'use client';

import { useEffect } from 'react';

/**
 * Ranh giới lỗi toàn cục (Mốc 8b.4).
 *
 * `app/[locale]/error.tsx` xử lý lỗi trong từng locale; file này là lưới an toàn
 * cuối cùng khi chính root layout/provider bị lỗi. Không dùng next-intl ở đây vì
 * provider có thể chưa được mount.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[GlobalError]', error);
  }, [error]);

  return (
    <html lang="vi">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          fontFamily: 'system-ui, sans-serif',
          background: '#f6f8fc',
          color: '#111827',
        }}
      >
        <main style={{ maxWidth: '420px', textAlign: 'center' }}>
          <h1 style={{ fontSize: '24px', marginBottom: '8px' }}>Đã xảy ra lỗi</h1>
          <p style={{ color: '#4b5563', fontSize: '14px', lineHeight: 1.6 }}>
            Ứng dụng gặp sự cố ngoài dự kiến. Dữ liệu học tập của bạn vẫn được giữ an toàn.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: '20px',
              border: 0,
              borderRadius: '10px',
              padding: '10px 18px',
              background: '#2563eb',
              color: 'white',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Thử lại
          </button>
        </main>
      </body>
    </html>
  );
}
