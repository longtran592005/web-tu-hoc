import { readFileSync, appendFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const ITEMS = JSON.parse(readFileSync('D:/1_Tran Van Long/NCKH/WEB-TU-HOC/tuhoc-opencode/scripts/cur15_120_items.json', 'utf8'));
const REPORT_PATH = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur15b_verify_report.md';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  await page.locator('input[name="code"]').first().click();
  await page.keyboard.type('2599522', { delay: 10 });
  await page.locator('input[type="password"]').first().click();
  await page.keyboard.type('TestPass123!', { delay: 10 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });

  const tableRows = [];
  const sample20 = [];
  let totalErr = 0;

  for (const [trk, list] of Object.entries(ITEMS)) {
    let okCnt = 0;
    let matchCnt = 0;
    let errCnt = 0;
    for (const it of list) {
      let route = `/vi/documents/${it.ref_id}`;
      if (it.item_type === 'video' || it.ref_type === 'youtube') route = `/vi/video/${it.ref_id}`;
      else if (it.item_type === 'quiz' || it.ref_type === 'quiz') route = `/vi/quiz/${it.ref_id}`;
      else if (it.item_type === 'flashcard' || it.ref_type === 'flashcard_deck') route = `/vi/flashcards/${it.ref_id}`;
      else if (it.item_type === 'code' || it.ref_type === 'code_problem') route = `/vi/code/${it.ref_id}`;
      else if (it.item_type === 'essay' || it.ref_type === 'essay') route = `/vi/essays`;

      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(150);
      const txt = await page.locator('body').innerText().catch(() => '');
      const failed = /Không tìm thấy tài liệu|Đã xảy ra lỗi ngoài mong đợi/i.test(txt);
      if (failed) {
        errCnt += 1;
        totalErr += 1;
      } else {
        okCnt += 1;
        if (it.title === it.source_title || txt.includes(it.source_title.slice(0, 20))) {
          matchCnt += 1;
        }
      }
      if (sample20.length < 20) {
        sample20.push(`| ${it.title.replace(/\|/g, '/')} | ${it.source_title.replace(/\|/g, '/')} |`);
      }
    }
    tableRows.push(`| ${trk} | ${list.length} | ${okCnt} | ${matchCnt} | ${errCnt} |`);
  }

  await browser.close();
  const block = [
    '',
    '## 2B. CHI TIẾT 120 MỤC LỘ TRÌNH (PLAYWRIGHT MỞ THẬT)',
    '| Lĩnh vực | Số mục thử | Mở được | Tên khớp | Lỗi |',
    '|---|---|---|---|---|',
    ...tableRows,
    '',
    '### Mẫu 20 dòng (Tên hiển thị | Tên nguồn thật)',
    '| Tên hiển thị | Tên nguồn thật |',
    '|---|---|',
    ...sample20,
    '',
  ].join('\n');
  appendFileSync(REPORT_PATH, block, 'utf8');
  console.log(`Done 120 items. totalErr=${totalErr}`);
  if (totalErr > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
