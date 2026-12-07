import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MarkdownContent } from '../markdown-content-inner';
import { CodeBlock } from '../code-block';
import { renderWithProviders } from '@/test/render-with-providers';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  Link: ({ children }: { children: ReactNode }) => children,
}));

/**
 * Mốc 8b.2c — mọi nơi hiển thị nội dung người dùng đều phải đi qua sanitize.
 *
 * Bài giảng, câu trả lời AI, diễn đàn, ghi chú và bài tự luận dùng chung
 * `MarkdownContent` (hoặc render như text của React). Test dưới đây đưa các
 * payload XSS mẫu qua đúng component đó và khẳng định không có thẻ/attribute
 * nguy hiểm nào lọt ra DOM.
 */

const PAYLOAD = [
  '# Tiêu đề an toàn',
  '',
  '<script>window.__xss = "script";</script>',
  '',
  '<img src=x onerror="window.__xss = \'onerror\'">',
  '',
  '<iframe src="https://evil.example"></iframe>',
  '',
  '[bấm vào đây](javascript:alert(1))',
  '',
  '![ảnh](javascript:alert(2))',
  '',
  '`<svg onload=alert(3)>`',
].join('\n');

describe('sanitize Markdown/HTML người dùng', () => {
  it('loại bỏ script, iframe, ảnh onerror và href javascript:', () => {
    const { container } = render(<MarkdownContent content={PAYLOAD} />);

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.querySelector('[onload]')).toBeNull();

    /* Ảnh Markdown có URL javascript: bị urlTransform xoá src (an toàn), nhưng
       không được còn attribute sự kiện hay giao thức nguy hiểm. */
    for (const image of Array.from(container.querySelectorAll('img'))) {
      expect(image.getAttribute('src') ?? '').not.toMatch(/^\s*(javascript|data):/i);
    }

    for (const anchor of Array.from(container.querySelectorAll('a'))) {
      expect(anchor.getAttribute('href') ?? '').not.toMatch(/^\s*(javascript|data):/i);
    }

    /* Nội dung chữ vẫn hiển thị bình thường, chỉ HTML/URL nguy hiểm bị loại. */
    expect(container.textContent).toContain('Tiêu đề an toàn');
    expect(container.textContent).toContain('bấm vào đây');
  });

  it('khối code bài giảng escape HTML trước khi tô sáng cú pháp', () => {
    const { container } = renderWithProviders(
      <CodeBlock code={'<img src=x onerror="window.__xss=1">\n<script>alert(1)</script>'} language="javascript" />,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.textContent).toContain('<img src=x');
  });

  it('không có dangerouslySetInnerHTML ngoài CodeBlock đã escape', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = path.resolve(process.cwd(), 'src');
    const offenders: string[] = [];

    const walk = (directory: string) => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(entry.name) || /\.test\.(ts|tsx)$/.test(entry.name)) continue;
        const source = fs.readFileSync(full, 'utf8');
        if (source.includes('dangerouslySetInnerHTML') && !full.endsWith('code-block.tsx')) {
          offenders.push(path.relative(root, full));
        }
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
