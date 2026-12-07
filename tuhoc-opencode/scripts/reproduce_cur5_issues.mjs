import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

async function main() {
  const logs = [];
  const log = (msg) => {
    console.log(msg);
    logs.push(msg);
  };

  log('=== [A1 BẰNG CHỨNG] TÁI HIỆN VÀ CHẨN ĐOÁN LỖI NGƯỜI DÙNG (CUR-5) ===');
  log(`Thời điểm: ${new Date().toISOString()}`);
  log('Tài khoản sinh viên kiểm thử: 2300273 (Đã có sẵn lộ trình WEB trong DB)');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const networkRequests = [];
  page.on('request', (req) => {
    if (req.url().includes('/curriculum/items') && req.url().includes('/complete')) {
      networkRequests.push({
        method: req.method(),
        url: req.url(),
        postData: req.postData(),
      });
    }
  });

  page.on('response', async (res) => {
    if (res.url().includes('/curriculum/items') && res.url().includes('/complete')) {
      let body = '';
      try {
        body = await res.text();
      } catch (e) {
        body = e.message;
      }
      networkRequests.push({
        responseStatus: res.status(),
        responseBody: body,
      });
    }
  });

  const consoleLogs = [];
  page.on('console', (msg) => {
    consoleLogs.push(`[${msg.type()}] ${msg.text()}`);
  });

  // 1. Đăng nhập với 2300273
  log('\n--- 1. Đăng nhập qua giao diện web với SV 2300273 ---');
  await page.goto('http://localhost:3000/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill('2300273');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForTimeout(3000);
  log(`URL sau đăng nhập: ${page.url()}`);

  // 2. Mở /roadmap -> Tuần 1 FND-01
  log('\n--- 2. Mở trang /roadmap và kiểm tra tuần 1 FND-01 ---');
  await page.goto('http://localhost:3000/vi/roadmap');
  await page.waitForTimeout(4000);
  log(`URL hiện tại: ${page.url()}`);

  // Đọc tiêu đề học phần và tuần
  const moduleTitle = await page.locator('h1, h2, h3').allInnerTexts().catch(() => []);
  log(`Các tiêu đề hiển thị trên trang:\n${moduleTitle.slice(0, 8).join('\n')}`);

  // Đọc thanh tỉ lệ thời lượng & badge
  const durationBar = await page.locator('.border:has-text("Thời lượng ước tính")').innerText().catch(() => 'Không tìm thấy');
  log(`\nThanh thời lượng & Badge hiển thị:\n${durationBar.replace(/\n+/g, ' | ')}`);

  // Đọc danh sách nguồn học liệu của tuần
  const sourcesText = await page.locator('text=Nguồn chính thống').locator('..').innerText().catch(() => 'Không thấy khối nguồn chính thống');
  log(`\nKhối nguồn chính thống hiển thị:\n${sourcesText}`);

  // 3. Thao tác bấm nút "Xong" trên các mục bài học
  log('\n--- 3. Thử bấm nút "Xong" trên từng mục bài học ---');
  const completeButtons = page.getByRole('button', { name: /Xong|Hoàn thành/i });
  const buttonCount = await completeButtons.count();
  log(`Tìm thấy ${buttonCount} nút "Xong" trên giao diện.`);

  for (let i = 0; i < buttonCount; i++) {
    log(`\n-> Bấm nút "Xong" thứ ${i + 1}:`);
    const btn = completeButtons.nth(i);
    try {
      await btn.click({ timeout: 5000 });
      await page.waitForTimeout(1500);
    } catch (e) {
      log(`Không click được nút ${i + 1}: ${e.message}`);
    }
  }

  log('\n--- 4. Yêu cầu mạng (Network Requests) khi bấm Xong ---');
  log(JSON.stringify(networkRequests, null, 2));

  // Kiểm tra toasts
  const toasts = await page.$$eval('[data-sonner-toast]', (els) => els.map((e) => e.textContent));
  log(`Toasts xuất hiện sau khi bấm Xong: ${JSON.stringify(toasts)}`);

  // 5. Mở /knowledge-graph
  log('\n--- 5. Mở trang /knowledge-graph ---');
  await page.goto('http://localhost:3000/vi/knowledge-graph');
  await page.waitForTimeout(3000);

  const kgMainText = await page.locator('main').innerText().catch(() => '');
  const lines = kgMainText.split('\n').filter((l) => l.trim().length > 0).slice(0, 25);
  log(`Trang /knowledge-graph hiển thị:\n${lines.join('\n')}`);

  // Chốt nguyên nhân tệp:dòng
  log('\n--- 6. CHỐT NGUYÊN NHÂN TỪNG LỖI (FILE:LINE) ---');
  log('(a) Nguồn lệch chủ đề:');
  log('    - File: ai-learning-hub-api/scripts/reseed_diverse_sources.py:253-298');
  log('    - Nguyên nhân: Thuật toán cấp phát video/doc chạy vòng lặp modulo độc lập (video_idx % len(videos)) chỉ để thoả mãn tiêu chí "đa dạng URL >= 70%", không so khớp nội dung/chủ đề bài học.');
  log('(b) Nút "Xong" không hoạt động:');
  log('    - File 1: tuhoc-opencode/src/components/features/curriculum/curriculum-roadmap-view.tsx:105 (gọi completeItem không truyền enrollmentId).');
  log('    - File 2: tuhoc-opencode/src/services/curriculum.service.ts:463-465 (try...catch nuốt lỗi 422 từ backend, giả vờ trả về success rồi refetch lại trạng thái cũ).');
  log('    - File 3: ai-learning-hub-api/app/api/v1/curriculum.py:730,758 (backend yêu cầu enrollmentId và timeSpentSeconds >= 60 / viewPercent >= 80, nếu không trả 422).');
  log('(c) Huy hiệu "Chuẩn học liệu >= 60%" hiển thị sai:');
  log('    - File: tuhoc-opencode/src/components/features/curriculum/curriculum-roadmap-view.tsx:630-632');
  log('    - Nguyên nhân: Huy hiệu màu xanh "✓ Chuẩn học liệu ≥ 60%" được gõ cứng tĩnh trong JSX, không kiểm tra điều kiện computedDurations.learningRatio.');
  log('(d) Sơ đồ /knowledge-graph:');
  log('    - File: tuhoc-opencode/src/components/features/knowledge-graph/knowledge-graph-view.tsx');
  log('    - Nguyên nhân: Hiển thị 76 khái niệm giả định tĩnh thay vì truy vấn cấu trúc học phần của lộ trình mà người dùng đã đăng ký.');

  // Ghi file evidence
  const evidenceDir = path.resolve('..', 'docs', 'evidence');
  fs.mkdirSync(evidenceDir, { recursive: true });
  const evidenceFile = path.join(evidenceDir, 'cur5_reproduction.txt');
  fs.writeFileSync(evidenceFile, logs.join('\n') + '\n\n=== CONSOLE LOGS ===\n' + consoleLogs.join('\n'), 'utf8');
  log(`\nĐã ghi bằng chứng vào: ${evidenceFile}`);

  await browser.close();
}

main().catch(console.error);
