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
  if (stats.size < 50 * 1024) {
    console.warn(`[WARNING] ${filename} is smaller than 50KB (${sizeKB} KB)!`);
  }
}

async function main() {
  console.log('=== [PHASE D] PLAYWRIGHT E2E SCREENSHOT VERIFICATION ===');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  // 1. Đăng nhập
  console.log('1. Đăng nhập với sinh viên 2300273...');
  await page.goto('http://localhost:3000/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill('2300273');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForTimeout(3000);

  // 2. Mở /roadmap (Tuần 1 FND-01) -> 01_roadmap_fnd01_week1.png
  console.log('2. Mở /roadmap tuần 1 FND-01...');
  await page.goto('http://localhost:3000/vi/roadmap');
  await page.waitForTimeout(4000);
  await captureScreenshot(page, '01_roadmap_fnd01_week1.png');

  // 3. Hoàn thành 1 mục bài học -> 02_item_completed.png
  console.log('3. Hoàn thành 1 mục bài giảng...');
  const completeButtons = page.getByRole('button', { name: /Xong|Hoàn thành|Đánh dấu đã học/i });
  const buttonCount = await completeButtons.count();
  if (buttonCount > 0) {
    await completeButtons.first().click().catch(() => {});
    await page.waitForTimeout(2000);
  }
  await captureScreenshot(page, '02_item_completed.png');

  // 4. Vào trang tài liệu môn FND-01 -> 03_module_resources_fnd01.png
  console.log('4. Vào trang tài liệu môn FND-01...');
  const resLink = page.getByRole('link', { name: /Tài liệu môn FND-01/i });
  if (await resLink.isVisible().catch(() => false)) {
    await resLink.click();
    await page.waitForTimeout(3000);
  } else {
    await page.goto('http://localhost:3000/vi/roadmap/web/module/FND-01');
    await page.waitForTimeout(3000);
  }
  await captureScreenshot(page, '03_module_resources_fnd01.png');

  // 5. Vào /knowledge-graph -> 04_knowledge_graph_web.png
  console.log('5. Vào /knowledge-graph (lộ trình WEB)...');
  await page.goto('http://localhost:3000/vi/knowledge-graph');
  await page.waitForTimeout(4000);
  // Ensure WEB tab is active if tabs exist
  const webTab = page.getByRole('tab', { name: /Web/i });
  if (await webTab.isVisible().catch(() => false)) {
    await webTab.click();
    await page.waitForTimeout(2000);
  }
  await captureScreenshot(page, '04_knowledge_graph_web.png');

  // 6. Bấm vào 1 node (FND-01 hoặc WEB-01) -> 05_node_drawer_detail.png
  console.log('6. Bấm vào 1 node để mở ModuleDetailDrawer...');
  const nodeEl = page.locator('.react-flow__node').first();
  if (await nodeEl.isVisible().catch(() => false)) {
    await nodeEl.click();
    await page.waitForTimeout(2000);
  } else {
    // try clicking by text
    const textNode = page.locator('text=FND-01').first();
    if (await textNode.isVisible().catch(() => false)) {
      await textNode.click();
      await page.waitForTimeout(2000);
    }
  }
  await captureScreenshot(page, '05_node_drawer_detail.png');

  // 7. Chuyển chế độ Danh sách bảng -> 06_graph_table_view.png
  console.log('7. Chuyển sang chế độ Danh sách bảng...');
  // close drawer if open
  const closeBtn = page.getByRole('button', { name: /Đóng/i }).or(page.locator('button[aria-label="Close"]'));
  if (await closeBtn.first().isVisible().catch(() => false)) {
    await closeBtn.first().click().catch(() => {});
    await page.waitForTimeout(1000);
  }
  const tableBtn = page.getByRole('button', { name: /Danh sách|Bảng|Table/i });
  if (await tableBtn.isVisible().catch(() => false)) {
    await tableBtn.click();
    await page.waitForTimeout(2000);
  }
  await captureScreenshot(page, '06_graph_table_view.png');

  // 8. Chuyển sang lộ trình AIML (/roadmap) -> 07_aiml_roadmap.png
  console.log('8. Chuyển sang lộ trình AIML trên /roadmap...');
  await page.goto('http://localhost:3000/vi/roadmap');
  await page.waitForTimeout(3000);
  const trackSelect = page.locator('select, [role="combobox"]').first();
  if (await trackSelect.isVisible().catch(() => false)) {
    await trackSelect.click().catch(() => {});
    const aimlOption = page.getByRole('option', { name: /Trí tuệ Nhân tạo|AIML/i }).or(page.locator('text=Trí tuệ Nhân tạo'));
    if (await aimlOption.first().isVisible().catch(() => false)) {
      await aimlOption.first().click().catch(() => {});
      await page.waitForTimeout(2000);
    }
  }
  await captureScreenshot(page, '07_aiml_roadmap.png');

  // 9. Lộ trình AIML trên /knowledge-graph -> 08_aiml_graph.png
  console.log('9. Xem đồ thị AIML trên /knowledge-graph...');
  await page.goto('http://localhost:3000/vi/knowledge-graph');
  await page.waitForTimeout(3000);
  const aimlTab = page.getByRole('tab', { name: /Trí tuệ Nhân tạo|AIML/i });
  if (await aimlTab.isVisible().catch(() => false)) {
    await aimlTab.click();
    await page.waitForTimeout(3000);
  }
  await captureScreenshot(page, '08_aiml_graph.png');

  // 10. Lộ trình DevOps trên /knowledge-graph -> 09_devops_graph.png
  console.log('10. Xem đồ thị DevOps trên /knowledge-graph...');
  const devopsTab = page.getByRole('tab', { name: /DevOps/i });
  if (await devopsTab.isVisible().catch(() => false)) {
    await devopsTab.click();
    await page.waitForTimeout(3000);
  }
  await captureScreenshot(page, '09_devops_graph.png');

  // 11. Lộ trình Mạng máy tính trên /knowledge-graph -> 10_net_graph.png
  console.log('11. Xem đồ thị Mạng máy tính trên /knowledge-graph...');
  const netTab = page.getByRole('tab', { name: /Mạng máy tính|NET/i });
  if (await netTab.isVisible().catch(() => false)) {
    await netTab.click();
    await page.waitForTimeout(3000);
  }
  await captureScreenshot(page, '10_net_graph.png');

  await browser.close();
  console.log('=== [PHASE D] HOÀN TẤT CHỤP ẢNH E2E ===');
}

main().catch((err) => {
  console.error('[ERROR]', err);
  process.exit(1);
});
