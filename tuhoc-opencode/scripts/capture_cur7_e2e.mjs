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
  console.log('=== [PHASE E] PLAYWRIGHT E2E AUTOMATION & VERIFICATION (CUR-7) ===');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  const failedRequests = [];
  page.on('response', (response) => {
    if (response.status() >= 500) {
      failedRequests.push(`${response.status()} ${response.url()}`);
    }
  });

  try {
    // 1. Đăng nhập với tài khoản sinh viên 2300273
    console.log('1. Đăng nhập sinh viên 2300273...');
    await page.goto('http://localhost:3000/vi/login');
    await page.getByLabel('Mã sinh viên / cán bộ').fill('2300273');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await page.waitForTimeout(3000);

    // 2. FND-01: Tab Video bài giảng & Tuần 1
    console.log('2. Mở FND-01: C/C++...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-01');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_01_fnd01_cpp.png');

    // 3. FND-02: Kỹ thuật lập trình C (Con trỏ, Bộ nhớ động)
    console.log('3. Mở FND-02: Kỹ thuật lập trình C...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-02');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_02_fnd02_c_advanced.png');

    // 4. FND-05: SQL & Cơ sở dữ liệu (Giraffe Academy / TITV SQL Server)
    console.log('4. Mở FND-05: SQL & Cơ sở dữ liệu...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-05');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_03_fnd05_sql.png');

    // 5. FND-07: Hệ điều hành (Neso Academy / Gate Smashers)
    console.log('5. Mở FND-07: Hệ điều hành...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-07');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_04_fnd07_os.png');

    // 6. WEB-02: JavaScript ES6+ (Traversy Media / F8)
    console.log('6. Mở WEB-02: JavaScript hiện đại...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/WEB-02');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_05_web02_js_es6.png');

    // 7. WEB-04: Node.js & Express Backend
    console.log('7. Mở WEB-04: Node.js & Express...');
    await page.goto('http://localhost:3000/vi/roadmap/web/module/WEB-04');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_06_web04_nodejs.png');

    // 8. AIML-07: MLOps Zoomcamp & Deployment
    console.log('8. Mở AIML-07: MLOps & Triển khai...');
    await page.goto('http://localhost:3000/vi/roadmap/aiml/module/AIML-07');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_07_aiml07_mlops.png');

    // 9. DATA-01: Xác suất thống kê
    console.log('9. Mở DATA-01: Xác suất thống kê...');
    await page.goto('http://localhost:3000/vi/roadmap/data/module/DATA-01');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_08_data01_stats.png');

    // 10. DEVOPS-02: Docker & Containerization (Tier B với Giáo trình hệ thống)
    console.log('10. Mở DEVOPS-02: Docker & Containers...');
    await page.goto('http://localhost:3000/vi/roadmap/devops/module/DEVOPS-02');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_09_devops02_docker.png');

    // 11. NET-03: Linux Network Administration (Tier B)
    console.log('11. Mở NET-03: Linux Network Administration...');
    await page.goto('http://localhost:3000/vi/roadmap/net/module/NET-03');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_10_net03_linux.png');

    // 12. SEC-02: An toàn ứng dụng Web (Tier B với Giáo trình hệ thống)
    console.log('12. Mở SEC-02: An toàn ứng dụng Web...');
    await page.goto('http://localhost:3000/vi/roadmap/sec/module/SEC-02');
    await page.waitForTimeout(2500);
    await captureScreenshot(page, 'cur7_11_sec02_web_security.png');

    // 13. Roadmap view: Tuần 1 lộ trình
    console.log('13. Mở Giao diện Tuần lộ trình (/vi/roadmap?week=1)...');
    await page.goto('http://localhost:3000/vi/roadmap?week=1');
    await page.waitForTimeout(3000);
    await captureScreenshot(page, 'cur7_12_roadmap_week1_view.png');

    if (failedRequests.length > 0) {
      console.error(`[CẢNH BÁO] Có ${failedRequests.length} yêu cầu lỗi 500:`, failedRequests);
      process.exitCode = 1;
    } else {
      console.log('=== HOÀN TẤT PLAYWRIGHT E2E (12/12 SCREENSHOTS THÀNH CÔNG, 0 LỖI 500) ===');
    }
  } catch (err) {
    console.error('Lỗi khi chụp Playwright:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
