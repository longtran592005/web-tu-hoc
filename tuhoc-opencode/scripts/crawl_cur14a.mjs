import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const REPORT_PATH =
  process.env.CRAWL_OUT ||
  'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur14a_crawl_before.md';

const ROUTES = {
  student: [
    '/vi/dashboard',
    '/vi/library',
    '/vi/bookmarks',
    '/vi/stats',
    '/vi/advisor',
    '/vi/flashcards',
    '/vi/quiz',
    '/vi/code',
    '/vi/essays',
    '/vi/roadmap',
    '/vi/program',
    '/vi/knowledge-graph',
    '/vi/career',
    '/vi/placement',
    '/vi/achievements',
    '/vi/forum',
    '/vi/groups',
    '/vi/notes',
    '/vi/calendar',
    '/vi/tools/pomodoro',
    '/vi/onboarding',
  ],
  teacher: [
    '/vi/teacher/dashboard',
    '/vi/teacher/curriculum',
    '/vi/teacher/programs',
    '/vi/teacher/documents',
    '/vi/teacher/problems',
    '/vi/teacher/questions',
    '/vi/teacher/essays',
    '/vi/teacher/inbox',
    '/vi/teacher/students',
  ],
  admin: [
    '/vi/admin',
    '/vi/admin/users',
    '/vi/admin/courses',
    '/vi/admin/curriculum',
    '/vi/admin/programs',
    '/vi/admin/ai/config',
    '/vi/admin/evaluation',
    '/vi/admin/audit',
    '/vi/admin/logs',
  ],
};

async function uiLogin(page, code, password) {
  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  const codeInput = page.locator('input[name="code"]').first();
  const pwInput = page.locator('input[type="password"]').first();
  await codeInput.click();
  await codeInput.fill('');
  await page.keyboard.type(code, { delay: 10 });
  await pwInput.click();
  await pwInput.fill('');
  await page.keyboard.type(password, { delay: 10 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
}

async function crawlRole(browser, role, code, password) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
  const page = await ctx.newPage();
  const rows = [];
  await uiLogin(page, code, password);

  for (const route of ROUTES[role]) {
    const apiErrors = [];
    const onResp = (res) => {
      if (res.url().includes('/api/') && res.status() >= 400) {
        apiErrors.push(`${res.status()} ${new URL(res.url()).pathname}`);
      }
    };
    page.on('response', onResp);
    try {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 20000 });
    } catch {
      await page.waitForLoadState('domcontentloaded');
    }
    await page.waitForTimeout(500);
    page.off('response', onResp);

    const text = (await page.locator('body').innerText().catch(() => '')) || '';
    const lower = text.toLowerCase();
    const isEmpty =
      /chưa có (tài liệu|bộ thẻ|câu hỏi|bài tập|đề thi|lộ trình|dữ liệu|đóng góp|nhóm|ghi chú)/.test(lower) ||
      /không có dữ liệu|danh sách trống/.test(lower);
    const hasMockText = /\blorem\b|dữ liệu mẫu|nội dung mẫu|mô phỏng/i.test(text);

    let status = 'đủ';
    const notes = [];
    if (apiErrors.length > 0) {
      status = 'lỗi';
      notes.push(`API: ${apiErrors.slice(0, 2).join('; ')}`);
    } else if (isEmpty) {
      status = 'rỗng';
      notes.push('Hiển thị trạng thái rỗng/chưa có dữ liệu');
    } else if (hasMockText) {
      status = 'mock/nhãn mẫu';
      notes.push('Chứa chuỗi mẫu/mô phỏng');
    }

    rows.push({ route, role, status, note: notes.join(' | ') || 'OK' });
    console.log(`[${role}] ${route} -> ${status} (${notes.join(' | ') || 'OK'})`);
  }

  await ctx.close();
  return rows;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const all = [
      ...(await crawlRole(browser, 'student', '2599201', 'Password123!')),
      ...(await crawlRole(browser, 'teacher', 'GV99201', 'Password123!')),
      ...(await crawlRole(browser, 'admin', 'AD99201', 'Password123!')),
    ];
    const lines = [
      '# CUR-14 A2: Crawl giao diện trên bản Production',
      '',
      '| Route | Vai trò | Tình trạng | Ghi chú |',
      '|---|---|---|---|',
      ...all.map((r) => `| \`${r.route}\` | ${r.role} | ${r.status} | ${r.note} |`),
    ];
    writeFileSync(REPORT_PATH, lines.join('\n') + '\n', 'utf8');
    console.log(`Saved crawl report: ${REPORT_PATH}`);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
