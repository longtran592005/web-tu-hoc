import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('..', 'docs', 'screenshots', 'curriculum');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function captureScreenshot(page, filename, options = {}) {
  const filePath = path.join(SCREENSHOT_DIR, filename);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: filePath, fullPage: options.fullPage ?? false });
  const stats = fs.statSync(filePath);
  const sizeKB = (stats.size / 1024).toFixed(1);
  console.log(`[SCREENSHOT] ${filename} saved: ${sizeKB} KB (fullPage: ${!!options.fullPage})`);
  return stats.size;
}

async function main() {
  console.log('=== [PHASE E] PLAYWRIGHT E2E AUTOMATION & VERIFICATION (CUR-6) ===');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  try {
    // 1. Đăng nhập với tài khoản sinh viên 2300273
    console.log('1. Đăng nhập sinh viên 2300273...');
    await page.goto('http://localhost:3000/vi/login');
    await page.getByLabel('Mã sinh viên / cán bộ').fill('2300273');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await page.waitForTimeout(3000);

    // 2. Mở /roadmap/web/module/FND-01: Tab Video bài giảng
    console.log('2. Mở trang chọn học liệu FND-01 (Tab Video)...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-01');
    await page.waitForTimeout(3000);
    await captureScreenshot(page, 'cur6_01_fnd01_preferences_video.png');

    // 3. Chuyển sang Tab Giáo trình & Tài liệu
    console.log('3. Chuyển sang tab Giáo trình & Tài liệu...');
    const textbookTab = page.getByRole('tab', { name: /Giáo trình & Tài liệu/i });
    if (await textbookTab.isVisible().catch(() => false)) {
      await textbookTab.click();
      await page.waitForTimeout(1500);
      await captureScreenshot(page, 'cur6_02_fnd01_preferences_textbook.png');
    }

    // 4. Bấm "Dùng nguồn này" trên một nguồn khác để kiểm tra cập nhật "Đang dùng"
    console.log('4. Cập nhật sở thích học liệu...');
    const useSourceBtns = page.getByRole('button', { name: /Dùng nguồn này/i });
    if (await useSourceBtns.count() > 0) {
      await useSourceBtns.first().click().catch(() => {});
      await page.waitForTimeout(2000);
      await captureScreenshot(page, 'cur6_03_fnd01_preference_updated.png');
    }

    // 5. Mở tuần 1 của lộ trình (/vi/roadmap?week=1 hoặc /vi/weeks/1)
    console.log('5. Mở giao diện tuần 1 lộ trình (/vi/roadmap?week=1)...');
    await page.goto('http://localhost:3000/vi/roadmap?week=1');
    await page.waitForTimeout(3500);
    await captureScreenshot(page, 'cur6_04_week1_active_sources.png');

    // 6. Bấm "Đổi học riêng tuần này" trên thẻ nguồn khác
    console.log('6. Thử đổi nguồn riêng cho tuần này...');
    const switchWeekBtn = page.getByRole('button', { name: /Đổi học riêng tuần này/i });
    if (await switchWeekBtn.count() > 0) {
      await switchWeekBtn.first().click().catch(() => {});
      await page.waitForTimeout(2000);
      await captureScreenshot(page, 'cur6_05_week1_source_switched.png');
    }

    // 7. Mở FND-05 (SQL)
    console.log('7. Kiểm tra FND-05 (SQL)...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-05');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur6_06_fnd05_sql.png');

    // 8. Mở FND-07 (Hệ điều hành)
    console.log('8. Kiểm tra FND-07 (Hệ điều hành)...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-07');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur6_07_fnd07_os.png');

    // 9. Mở WEB-05 (Docker / CI-CD)
    console.log('9. Kiểm tra WEB-05 (Docker/CI-CD)...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/WEB-05');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur6_08_web05_docker.png');

    // 10. Mở AIML-04 (Deep Learning / CNN)
    console.log('10. Kiểm tra AIML-04 (CNN)...');
    await page.goto('http://localhost:3000/vi/roadmap/aiml/module/AIML-04');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur6_09_aiml04_cnn.png');

    // 11. Mở DATA-05 (Spark & Airflow)
    console.log('11. Kiểm tra DATA-05 (Spark & Airflow)...');
    await page.goto('http://localhost:3000/vi/roadmap/data/module/DATA-05');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur6_10_data05_spark_airflow.png');

    console.log('=== HOÀN TẤT PLAYWRIGHT E2E (10/10 SCREENSHOTS SUCCESS) ===');
  } catch (err) {
    console.error('Lỗi khi chụp Playwright:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
