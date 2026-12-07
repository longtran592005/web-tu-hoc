import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Mốc 8b.3 — kiểm tra trợ năng tự động bằng axe cho 6 trang chính,
 * ở cả sáng/tối và vi/en. Chỉ chặn các vi phạm serious/critical.
 */

const STUDENT = { code: '2300273', password: '123456' };
const ADMIN = { code: 'AD0001', password: '123456' };

const STUDENT_PAGES = ['/dashboard', '/library', '/video/doc_dsa_youtube_linkedlist', '/advisor', '/code/cp_c_01'];
const ADMIN_PAGES = ['/admin/ai'];

async function login(page: Page, code: string, password: string, locale: 'vi' | 'en' = 'vi') {
  await page.goto(`/${locale}/login`);
  await page.getByLabel(locale === 'vi' ? 'Mã sinh viên / cán bộ' : 'Student / staff ID').fill(code);
  await page.getByLabel(locale === 'vi' ? 'Mật khẩu' : 'Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: locale === 'vi' ? 'Đăng nhập' : 'Sign in' }).click();
  await expect(page).not.toHaveURL(new RegExp(`/${locale}/login$`), { timeout: 30_000 });
}

async function audit(page: Page, path: string, theme: 'light' | 'dark') {
  if (theme === 'dark') {
    await page.evaluate(() => window.localStorage.setItem('alh:theme', 'dark'));
  } else {
    await page.evaluate(() => window.localStorage.setItem('alh:theme', 'light'));
  }

  await page.goto(path);
  await expect(page.locator('#main-content h1').first()).toBeVisible({ timeout: 30_000 });
  // Chờ các widget nạp động ổn định (biểu đồ, chat, Monaco…).
  await page.waitForTimeout(1_200);

  const result = await new AxeBuilder({ page })
    // Nội dung nhúng YouTube là tài sản của bên thứ ba, không thể sửa trong app.
    .exclude('iframe')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const blocking = result.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const summary = blocking.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
  }));
  expect(summary, `axe serious/critical tại ${path} (${theme})`).toEqual([]);
}

for (const locale of ['vi', 'en'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`axe sinh viên ${locale}/${theme}`, async ({ page }) => {
      test.setTimeout(180_000);
      await login(page, STUDENT.code, STUDENT.password);
      for (const path of STUDENT_PAGES) {
        await audit(page, `/${locale}${path}`, theme);
      }
    });

    test(`axe quản trị ${locale}/${theme}`, async ({ page }) => {
      test.setTimeout(120_000);
      await login(page, ADMIN.code, ADMIN.password);
      for (const path of ADMIN_PAGES) {
        await audit(page, `/${locale}${path}`, theme);
      }
    });
  }
}
