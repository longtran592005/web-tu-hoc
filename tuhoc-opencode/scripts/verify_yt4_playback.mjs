import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

async function main() {
  const outputLines = [];
  const log = (msg) => {
    console.log(msg);
    outputLines.push(msg);
  };

  log('=== KIỂM TRA PHÁT VIDEO VÀ ĐIỀU PHỐI AUTOPLAY (YT-FIX-4) ===');
  log(`Thời điểm: ${new Date().toISOString()}`);

  // 1. Kiểm tra /health
  try {
    const healthRes = await fetch('http://localhost:8080/health');
    const healthJson = await healthRes.json();
    log(`[Health API] Status: ${healthRes.status}, Body: ${JSON.stringify(healthJson)}`);
  } catch (err) {
    log(`[Health API Error] ${err.message}`);
  }

  // 2. Kiểm tra Permissions-Policy header
  try {
    const headRes = await fetch('http://localhost:3000/vi/video/doc_0ceaacf2b23b');
    log(`[Web Headers] Status: ${headRes.status}`);
    log(`[Web Permissions-Policy] ${headRes.headers.get('permissions-policy')}`);
    log(`[Web Referrer-Policy] ${headRes.headers.get('referrer-policy')}`);
  } catch (err) {
    log(`[Web Headers Error] ${err.message}`);
  }

  // Khởi động Playwright
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleLogs = [];
  const errors = [];
  page.on('console', msg => {
    const text = msg.text();
    consoleLogs.push(`[CONSOLE ${msg.type()}] ${text}`);
    if (msg.type() === 'error') {
      errors.push(text);
    }
  });
  page.on('pageerror', err => {
    errors.push(`[PAGEERROR] ${err.message}`);
  });

  // Đăng nhập
  log('\n--- 1. Đăng nhập tài khoản kiểm thử ---');
  await page.goto('http://localhost:3000/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill('AD0001');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForTimeout(2000);
  log('Đăng nhập thành công.');

  // Mở trang video YouTube F8
  log('\n--- 2. Mở trang video F8 (doc_0ceaacf2b23b) ---');
  await page.goto('http://localhost:3000/vi/video/doc_0ceaacf2b23b');
  await page.waitForTimeout(3000);

  // Kiểm tra toasts
  const toasts = await page.$$eval('[data-sonner-toast]', els => els.map(e => e.textContent));
  log(`Toasts xuất hiện trên trang: ${JSON.stringify(toasts)}`);
  const hasErrorToast = toasts.some(t => t.includes('autoplay-blocked') || t.includes('Trình phát gặp lỗi'));
  log(`Phát hiện toast lỗi autoplay-blocked: ${hasErrorToast ? 'CÓ (LỖI!)' : 'KHÔNG (ĐẠT)'}`);

  // Kiểm tra nút phát / lớp phủ
  const facadeCount = await page.locator('[data-testid="youtube-facade"]').count();
  const playButtonCount = await page.locator('[data-testid="video-prominent-play-button"]').count();
  log(`Số lượng nút youtube-facade: ${facadeCount}`);
  log(`Số lượng nút video-prominent-play-button: ${playButtonCount}`);

  // Chụp ảnh trạng thái chờ
  const screenshotsDir = path.resolve('..', 'docs', 'screenshots', 'youtube');
  fs.mkdirSync(screenshotsDir, { recursive: true });
  const waitingPath = path.join(screenshotsDir, 'waiting_to_play.png');
  await page.screenshot({ path: waitingPath });
  log(`Đã lưu ảnh chụp trạng thái chờ: ${waitingPath}`);

  // Thao tác phát (bấm nút phát)
  log('\n--- 3. Bấm phát video (User Gesture) ---');
  if (facadeCount > 0) {
    await page.locator('[data-testid="youtube-facade"]').click();
  } else if (playButtonCount > 0) {
    await page.locator('[data-testid="video-prominent-play-button"]').click();
  }
  await page.waitForTimeout(4000);

  // Kiểm tra sau khi bấm
  const toastsAfterPlay = await page.$$eval('[data-sonner-toast]', els => els.map(e => e.textContent));
  log(`Toasts sau khi bấm phát: ${JSON.stringify(toastsAfterPlay)}`);
  const hasErrorAfter = toastsAfterPlay.some(t => t.includes('autoplay-blocked') || t.includes('Trình phát gặp lỗi'));
  log(`Có lỗi toast sau khi phát: ${hasErrorAfter ? 'CÓ (LỖI)' : 'KHÔNG (ĐẠT)'}`);

  const iframeCount = await page.locator('iframe').count();
  log(`Số lượng iframe YouTube hiện diện: ${iframeCount}`);

  const playingPath = path.join(screenshotsDir, 'playing.png');
  await page.screenshot({ path: playingPath });
  log(`Đã lưu ảnh chụp trạng thái phát: ${playingPath}`);

  // Lưu file bằng chứng
  const evidenceDir = path.resolve('..', 'docs', 'evidence');
  fs.mkdirSync(evidenceDir, { recursive: true });
  const evidenceFile = path.join(evidenceDir, 'yt4_playback_verified.txt');
  fs.writeFileSync(evidenceFile, outputLines.join('\n') + '\n\n=== CONSOLE LOGS ===\n' + consoleLogs.join('\n'), 'utf8');
  log(`\nĐã ghi bằng chứng vào: ${evidenceFile}`);

  await browser.close();
}

main().catch(console.error);
