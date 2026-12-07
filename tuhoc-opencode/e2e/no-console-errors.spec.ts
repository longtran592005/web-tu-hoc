import { test, expect, type Page } from '@playwright/test';
import { STUDENT, TEACHER, ADMIN, login } from './helpers-real-backend';

function setupConsoleTracker(page: Page, errors: string[]) {
  page.on('console', (msg) => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error') {
      // Bỏ qua gợi ý dev tools, favicon và log mã trạng thái HTTP 401/501 từ trình duyệt
      if (
        !text.includes('Download the React DevTools') &&
        !text.includes('favicon') &&
        !text.includes('status of 401') &&
        !text.includes('status of 501')
      ) {
        errors.push(`[console.error] ${text}`);
      }
    } else if (type === 'warning') {
      // Bắt các warning nghiêm trọng
      if (
        text.includes('IntlError') ||
        text.includes('Content Security Policy') ||
        text.includes('Cannot update a component') ||
        text.includes('Function components cannot be given refs')
      ) {
        errors.push(`[console.warn] ${text}`);
      }
    }
  });

  page.on('pageerror', (err) => {
    errors.push(`[uncaughtException] ${err.message}`);
  });
}

test.describe('FIX-2 Mục 7: Playwright no-console-errors với backend thật cho cả 3 vai trò', () => {
  test.describe.configure({ mode: 'serial' });

  test('Trang công khai: /vi/login sạch console', async ({ page }) => {
    const errors: string[] = [];
    setupConsoleTracker(page, errors);

    await page.goto('/vi/login', { waitUntil: 'networkidle' });
    await expect(page.locator('button[type="submit"]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test.describe('Vai trò Sinh viên', () => {
    const STUDENT_ROUTES = [
      '/vi/dashboard',
      '/vi/library',
      '/vi/stats',
      '/vi/advisor',
      '/vi/forum',
      '/vi/quiz',
      '/vi/flashcards',
      '/vi/tools/pomodoro',
      '/vi/settings',
      '/vi/profile',
    ];

    let studentPage: Page;

    test.beforeAll(async ({ browser }) => {
      studentPage = await browser.newPage();
      await login(studentPage, STUDENT.code, STUDENT.password);
    });

    test.afterAll(async () => {
      await studentPage?.close();
    });

    for (const route of STUDENT_ROUTES) {
      test(`Sinh viên duyệt ${route} không có lỗi console`, async () => {
        const errors: string[] = [];
        setupConsoleTracker(studentPage, errors);

        await studentPage.goto(route, { waitUntil: 'domcontentloaded' });
        await studentPage.waitForTimeout(1000);

        expect(errors).toEqual([]);
      });
    }

    test('Sinh viên tìm kiếm trong thư viện không có lỗi console', async () => {
      const errors: string[] = [];
      setupConsoleTracker(studentPage, errors);

      await studentPage.goto('/vi/library', { waitUntil: 'domcontentloaded' });
      await studentPage.waitForTimeout(500);

      const searchInput = studentPage.locator('input[type="search"], input[placeholder*="Tìm"]').first();
      if (await searchInput.isVisible()) {
        await searchInput.fill('Toán');
        await studentPage.waitForTimeout(600);
      }

      expect(errors).toEqual([]);
    });
  });

  test.describe('Vai trò Giảng viên', () => {
    const TEACHER_ROUTES = [
      '/vi/teacher',
      '/vi/teacher/essays',
      '/vi/teacher/questions',
    ];

    let teacherPage: Page;

    test.beforeAll(async ({ browser }) => {
      teacherPage = await browser.newPage();
      await login(teacherPage, TEACHER.code, TEACHER.password);
    });

    test.afterAll(async () => {
      await teacherPage?.close();
    });

    for (const route of TEACHER_ROUTES) {
      test(`Giảng viên duyệt ${route} không có lỗi console`, async () => {
        const errors: string[] = [];
        setupConsoleTracker(teacherPage, errors);

        await teacherPage.goto(route, { waitUntil: 'domcontentloaded' });
        await teacherPage.waitForTimeout(1000);

        expect(errors).toEqual([]);
      });
    }
  });

  test.describe('Vai trò Admin', () => {
    const ADMIN_ROUTES = [
      '/vi/admin',
      '/vi/admin/users',
      '/vi/admin/ai',
      '/vi/admin/ai/config',
      '/vi/admin/ai/cost-analytics',
    ];

    let adminPage: Page;

    test.beforeAll(async ({ browser }) => {
      adminPage = await browser.newPage();
      await login(adminPage, ADMIN.code, ADMIN.password);
    });

    test.afterAll(async () => {
      await adminPage?.close();
    });

    for (const route of ADMIN_ROUTES) {
      test(`Admin duyệt ${route} không có lỗi console`, async () => {
        const errors: string[] = [];
        setupConsoleTracker(adminPage, errors);

        await adminPage.goto(route, { waitUntil: 'domcontentloaded' });
        await adminPage.waitForTimeout(1000);

        expect(errors).toEqual([]);
      });
    }
  });
});
