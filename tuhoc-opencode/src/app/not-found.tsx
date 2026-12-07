import type { Metadata } from 'next';
import { Compass, Home } from 'lucide-react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Không tìm thấy trang · AI Learning Hub',
};

/**
 * Trang 404 gốc, dùng cho các URL không khớp bất kỳ phân đoạn [locale] nào.
 *
 * Tệp này nằm NGOÀI [locale] nên không có NextIntlClientProvider, vì vậy nó tự
 * dựng <html>/<body> và hiển thị nội dung tiếng Việt tĩnh (ngôn ngữ mặc định).
 */
export default function RootNotFound() {
  return (
    <html lang="vi">
      <body className="bg-background text-foreground">
        <div className="grid min-h-screen place-items-center px-6 py-16">
          <div className="w-full max-w-md space-y-6 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Compass className="size-7" aria-hidden="true" />
            </span>

            <div className="space-y-2">
              <p className="text-sm font-medium text-primary">404</p>
              <h1 className="text-2xl font-semibold tracking-tight">Không tìm thấy trang</h1>
              <p className="text-sm text-muted-foreground">
                Đường dẫn bạn truy cập không tồn tại hoặc đã bị di chuyển.
              </p>
            </div>

            <a
              href="/vi"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Home className="size-4" aria-hidden="true" />
              Về trang tổng quan
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
