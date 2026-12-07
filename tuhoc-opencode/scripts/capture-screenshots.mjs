import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Chụp ảnh giao diện tự động cho Mốc 8c.
 *
 * Chạy: `node scripts/capture-screenshots.mjs`
 * Kết quả: `docs/screenshots/<desktop|mobile>-<light|dark>/<vai trò>-<trang>.png`
 *
 * Script dùng cùng mock session như E2E; mỗi biến thể là một browser context mới
 * để không lẫn theme/viewport. Ảnh dùng `fullPage` và tắt animation để tài liệu
 * ổn định khi chèn vào báo cáo.
 */

const BASE = process.env.SCREENSHOT_BASE_URL || 'http://localhost:3000';
const OUT = path.resolve('docs/screenshots');

const ACCOUNTS = {
  student: { code: '2300273', password: '123456', pages: [
    ['dashboard', '/dashboard'],
    ['library', '/library'],
    ['video', '/video/doc_dsa_youtube_linkedlist'],
    ['advisor', '/advisor'],
    ['code', '/code/cp_c_01'],
    ['flashcards', '/flashcards'],
    ['forum', '/forum'],
    ['settings', '/settings'],
  ] },
  teacher: { code: 'GV0219', password: '123456', pages: [['dashboard', '/teacher']] },
  admin: { code: 'AD0001', password: '123456', pages: [['dashboard', '/admin']] },
};

const VARIANTS = [
  { name: 'desktop-light', viewport: { width: 1440, height: 1000 }, colorScheme: 'light', isMobile: false },
  { name: 'desktop-dark', viewport: { width: 1440, height: 1000 }, colorScheme: 'dark', isMobile: false },
  { name: 'mobile-light', viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true },
  { name: 'mobile-dark', viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true },
];

async function login(page, code, password) {
  await page.goto(`${BASE}/vi/login`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
}

const browser = await chromium.launch({ headless: true });
const index = [];

for (const variant of VARIANTS) {
  const dir = path.join(OUT, variant.name);
  await mkdir(dir, { recursive: true });

  for (const [role, account] of Object.entries(ACCOUNTS)) {
    const context = await browser.newContext({
      viewport: variant.viewport,
      colorScheme: variant.colorScheme,
      isMobile: variant.isMobile,
      hasTouch: variant.isMobile,
      deviceScaleFactor: variant.isMobile ? 2 : 1,
      locale: 'vi-VN',
    });
    await context.addInitScript((theme) => {
      window.localStorage.setItem('alh:theme', theme);
    }, variant.colorScheme);

    const page = await context.newPage();
    await login(page, account.code, account.password);

    for (const [slug, pathname] of account.pages) {
      await page.goto(`${BASE}/vi${pathname}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      const file = path.join(dir, `${role}-${slug}.png`);
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
      index.push({ variant: variant.name, role, page: slug, file: path.relative(process.cwd(), file).replaceAll('\\', '/') });
      console.log(`${variant.name} · ${role}/${slug}`);
    }

    await context.close();
  }
}

await browser.close();
await writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(index, null, 2)}\n`, 'utf8');
await writeFile(
  path.join(OUT, 'README.md'),
  [
    '# Ảnh giao diện Mốc 8c',
    '',
    'Thư mục này được sinh tự động bằng Playwright:',
    '',
    '```bash',
    'node scripts/capture-screenshots.mjs',
    '```',
    '',
    'Mỗi ảnh là một tổ hợp **desktop/mobile × sáng/tối × vai trò × trang chính**.',
    'Danh mục đầy đủ nằm trong `index.json`; ảnh dùng `fullPage`, tắt animation.',
    '',
    `Tổng số ảnh: ${index.length}.`,
  ].join('\n'),
  'utf8',
);
console.log(`Đã chụp ${index.length} ảnh vào ${path.relative(process.cwd(), OUT)}`);
