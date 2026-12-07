import { expect, test, type Page } from '@playwright/test';

/**
 * Mốc 8b.2a — CSP/header không làm hỏng các tính năng nặng:
 * YouTube IFrame, Monaco, sql.js (WASM) và PDF.js (worker).
 */

const STUDENT = { code: '2300273', password: '123456' };

async function login(page: Page) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(STUDENT.code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(STUDENT.password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 30_000 });
}

function collectCspErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && /content security policy|refused to (load|execute|apply|connect|frame)/i.test(text)) {
      errors.push(text);
    }
  });
  page.on('pageerror', (error) => {
    if (/content security policy/i.test(error.message)) errors.push(error.message);
  });
  return errors;
}

test('header bảo mật có mặt trên trang công khai', async ({ page }) => {
  const response = await page.goto('/vi/login');
  const headers = response?.headers() ?? {};

  const csp = headers['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toContain("'wasm-unsafe-eval'");
  expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
  // Không dùng unsafe-inline/unsafe-eval cho script trong bản production.
  const scriptSrc = /(?:^|;\s*)script-src ([^;]+)/.exec(csp)?.[1] ?? '';
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc).not.toContain("'unsafe-eval'");
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toContain('camera=()');
});

test('trang tĩnh offline.html dùng CSP tĩnh, không có nonce và không unsafe-inline cho script', async ({ request }) => {
  const response = await request.get('/offline.html');
  const csp = response.headers()['content-security-policy'] ?? '';
  const scriptSrc = /(?:^|;\s*)script-src ([^;]+)/.exec(csp)?.[1] ?? '';
  expect(scriptSrc).toContain("'self'");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc).not.toContain("'unsafe-eval'");
  expect(csp).not.toContain("'nonce-");
  expect(csp).toContain("frame-ancestors 'none'");
});

test('CSP dùng nonce mới cho mỗi request, không đóng băng nonce SSG', async ({ request }) => {
  const first = await request.get('/vi/login');
  const second = await request.get('/vi/login');
  const firstCsp = first.headers()['content-security-policy'] ?? '';
  const secondCsp = second.headers()['content-security-policy'] ?? '';
  const firstNonce = /'nonce-([^']+)'/.exec(firstCsp)?.[1];
  const secondNonce = /'nonce-([^']+)'/.exec(secondCsp)?.[1];
  expect(firstNonce).toBeTruthy();
  expect(secondNonce).toBeTruthy();
  expect(firstNonce).not.toBe(secondNonce);
});

test('CSP không chặn YouTube IFrame', async ({ page }) => {
  test.skip(
    process.env.NEXT_PUBLIC_USE_MOCK !== 'true',
    'Nội dung video thuộc B2+: backend thật trả 501 STUB nên facade không render. Case CSP vẫn được phủ ở chế độ mock.',
  );
  const errors = collectCspErrors(page);
  await login(page);
  await page.goto('/vi/video/doc_dsa_youtube_linkedlist');
  // Mốc 8c: iframe YouTube chỉ được tải sau khi bấm facade (giảm TBT/CLS).
  await page.getByTestId('youtube-facade').click();
  await expect(page.locator('iframe[src*="youtube.com"]').first()).toBeVisible({ timeout: 30_000 });
  // Cho iframe có thời gian khởi động và báo lỗi (nếu có).
  await page.waitForTimeout(2_000);
  expect(errors).toEqual([]);
});

test('CSP không chặn Monaco và sql.js', async ({ page }) => {
  test.skip(
    process.env.NEXT_PUBLIC_USE_MOCK !== 'true',
    'Nội dung luyện code thuộc B2+: backend thật trả 501 STUB nên editor không thiết lập. Case CSP vẫn được phủ ở chế độ mock.',
  );
  test.setTimeout(120_000);
  const errors = collectCspErrors(page);
  await login(page);

  await page.goto('/vi/code/cp_c_01');
  await page.getByTestId('code-fallback-editor').click();
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 60_000 });

  await page.goto('/vi/code/cp_sql_01');
  await page.getByTestId('code-fallback-editor').click();
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await expect(page.getByText('Kết quả chạy thử')).toBeVisible({ timeout: 60_000 });

  expect(errors).toEqual([]);
});

test('CSP không chặn PDF.js worker và text layer', async ({ page }) => {
  test.skip(
    process.env.NEXT_PUBLIC_USE_MOCK !== 'true',
    'Nội dung PDF thuộc B2+: backend thật trả 501 STUB nên viewer không render. Case CSP vẫn được phủ ở chế độ mock.',
  );
  test.setTimeout(120_000);
  const errors = collectCspErrors(page);
  await login(page);

  await page.goto('/vi/documents/doc_dsa_textbook');
  await expect(page.locator('.react-pdf__Page__canvas').first()).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});
