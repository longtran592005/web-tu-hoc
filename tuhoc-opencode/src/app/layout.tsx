import { headers } from 'next/headers';

/**
 * Root layout chỉ chuyển tiếp children (HTML/body nằm ở layout theo locale).
 *
 * Việc đọc `x-nonce` do middleware gắn có hai mục đích:
 *  1. Báo cho Next.js dùng nonce của request hiện tại khi chèn thẻ <script>.
 *  2. Buộc các trang render động — HTML tĩnh dựng sẵn ở build sẽ mang nonce cũ
 *     và bị CSP chặn khi phục vụ với nonce mới.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = headers().get('x-nonce');
  void nonce;
  return children;
}
