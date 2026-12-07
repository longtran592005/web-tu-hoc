import { test, expect } from '@playwright/test';

test.describe('FIX-1: Kiểm tra các trang cơ bản không có console error và không crash', () => {
  test('Đăng nhập và duyệt qua toàn bộ các trang cơ bản', async ({ page }) => {
    const consoleErrors: string[] = [];
    const http501s: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Bỏ qua lỗi 401 /auth/me thông thường khi chưa đăng nhập
        if (text.includes('401')) return;
        consoleErrors.push(text);
      }
    });

    page.on('response', (res) => {
      if (res.status() === 501) {
        http501s.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Đăng nhập
    await page.goto('/vi/login');
    await page.locator('input[name="code"]').fill('2300273');
    await page.locator('input[name="password"]').fill('123456');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/dashboard/);
    await page.waitForTimeout(1000);

    // 2. Danh sách các trang cơ bản cần duyệt
    const routes = [
      '/vi/dashboard',
      '/vi/library',
      '/vi/bookmarks',
      '/vi/stats',
      '/vi/flashcards',
      '/vi/quiz',
      '/vi/advisor',
      '/vi/forum',
      '/vi/notifications',
      '/vi/profile',
    ];

    for (const route of routes) {
      await page.goto(route);
      await page.waitForTimeout(800);
      // Đảm bảo trang render nội dung, không bị trang lỗi / ErrorBoundary sập
      await expect(page.locator('body')).not.toContainText('Đã có lỗi xảy ra');
      await expect(page.locator('body')).not.toContainText('Cannot read properties of undefined');
    }

    expect(http501s).toHaveLength(0);
    expect(consoleErrors).toHaveLength(0);
  });
});
