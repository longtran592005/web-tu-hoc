import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const logs = [];
  page.on('console', msg => logs.push(`[CONSOLE ${msg.type()}] ${msg.text()}`));
  page.on('pageerror', err => logs.push(`[PAGEERROR] ${err.message}`));

  console.log('Logging in...');
  await page.goto('http://localhost:3000/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill('AD0001');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForTimeout(2000);

  console.log('Navigating to /vi/video/doc_0ceaacf2b23b ...');
  await page.goto('http://localhost:3000/vi/video/doc_0ceaacf2b23b');
  await page.waitForTimeout(5000);

  const toasts = await page.$$eval('[data-sonner-toast]', els => els.map(e => e.textContent));
  console.log('TOASTS FOUND:', toasts);

  const pageContent = await page.content();
  const hasAutoplayBlocked = pageContent.includes('autoplay-blocked');
  console.log('Page has "autoplay-blocked":', hasAutoplayBlocked);

  const videoTagCount = await page.locator('video').count();
  const iframeCount = await page.locator('iframe').count();
  console.log('video tags:', videoTagCount, '| iframe count:', iframeCount);

  console.log('\n--- CONSOLE LOGS ---');
  for (const l of logs) {
    console.log(l);
  }

  await browser.close();
}

main().catch(console.error);
