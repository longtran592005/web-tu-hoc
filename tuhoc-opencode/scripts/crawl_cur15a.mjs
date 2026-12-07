import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const OUT_PATH = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur15a_crawl_raw.md';

const rows = [];
function logRow(role, target, result, errors, note) {
  rows.push({ role, target, result, errors: errors || '-', note: note || '-' });
  console.log(`[${role}] ${target} => ${result} | err=${errors || '-'} | ${note || '-'}`);
}

async function uiLogin(page, code, password) {
  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  await page.locator('input[name="code"]').first().click();
  await page.keyboard.type(code, { delay: 10 });
  await page.locator('input[type="password"]').first().click();
  await page.keyboard.type(password, { delay: 10 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
  await page.waitForTimeout(600);
}

async function crawlRoleSidebarAndHeader(browser, role, code, password) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const consoleErrs = [];
  const netErrs = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrs.push(m.text().slice(0, 120));
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('favicon')) {
      netErrs.push(`${r.status()} ${new URL(r.url()).pathname}`);
    }
  });

  await uiLogin(page, code, password);

  // Header snapshot
  const headerText = await page.locator('header').first().innerText().catch(() => '');
  logRow(role, 'HEADER', headerText.replace(/\s+/g, ' ').slice(0, 180), consoleErrs.slice(-2).join('; '), 'Header widgets');

  // Collect sidebar links/buttons
  const navItems = await page.evaluate(() => {
    const aside = document.querySelector('aside');
    if (!aside) return [];
    return [...aside.querySelectorAll('a, button')].map((el) => ({
      tag: el.tagName,
      text: (el.innerText || '').replace(/\s+/g, ' ').trim(),
      href: el.getAttribute('href') || '',
      disabled: el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true',
    }));
  });

  for (const item of navItems) {
    if (!item.text) continue;
    if (item.disabled || /Sắp ra mắt|Coming soon/i.test(item.text)) {
      logRow(role, `SIDEBAR: ${item.text}`, 'DISABLED / Sắp ra mắt', '-', `href=${item.href}`);
      continue;
    }
    if (!item.href) continue;
    consoleErrs.length = 0;
    netErrs.length = 0;
    try {
      await page.goto(`${BASE_URL}${item.href}`, { waitUntil: 'networkidle', timeout: 12000 });
      await page.waitForTimeout(400);
      const bodyTxt = await page.locator('main, body').first().innerText();
      const hasErr = /Đã xảy ra lỗi|Không tìm thấy|500|404/i.test(bodyTxt);
      logRow(
        role,
        `SIDEBAR: ${item.text} (${item.href})`,
        hasErr ? 'LỖI HIỂN THỊ' : 'OK',
        [...consoleErrs, ...netErrs].slice(0, 3).join(' | '),
        bodyTxt.replace(/\s+/g, ' ').slice(0, 90),
      );
    } catch (e) {
      logRow(role, `SIDEBAR: ${item.text} (${item.href})`, 'TIMEOUT/ERR', String(e).slice(0, 80), '');
    }
  }

  // Test Ctrl+K / Search button
  consoleErrs.length = 0;
  netErrs.length = 0;
  await page.goto(`${BASE_URL}/vi/dashboard`, { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(800);
  const bodyAfterCtrlK = await page.locator('body').innerText();
  const ctrlKCrashed = /Đã xảy ra lỗi ngoài mong đợi|Không thể kết nối tới máy chủ/i.test(bodyAfterCtrlK);
  logRow(
    role,
    'HEADER: Ctrl+K Search',
    ctrlKCrashed ? 'SẬP TRANG (ErrorBoundary)' : 'Mở hộp tìm kiếm',
    [...consoleErrs, ...netErrs].slice(0, 3).join(' | '),
    ctrlKCrashed ? bodyAfterCtrlK.replace(/\s+/g, ' ').slice(0, 100) : 'OK',
  );

  await ctx.close();
}

async function crawlStudentSpecifics(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await uiLogin(page, '2599501', 'Password123!');

  // Test 20 roadmap items across 4 tracks (WEB, AIML, DATA, SE) via API + opening in UI
  const sampleItems = await page.evaluate(async () => {
    const res = [];
    for (const code of ['WEB', 'AIML', 'DATA', 'SE']) {
      const trk = await (await fetch(`/api/v1/curriculum/tracks/trk_${code.toLowerCase()}`, { credentials: 'include' })).json();
      const mods = (trk.modules || trk.data?.modules || []).slice(0, 2);
      for (const m of mods) {
        const det = await (await fetch(`/api/v1/curriculum/modules/${m.code}`, { credentials: 'include' })).json();
        const weeks = det.weeks || det.data?.weeks || [];
        for (const w of weeks.slice(0, 2)) {
          for (const it of (w.items || []).slice(0, 2)) {
            res.push({ track: code, module: m.code, weekNo: w.weekNo, title: it.title, itemType: it.itemType, refType: it.refType, refId: it.refId, id: it.id });
          }
        }
      }
    }
    return res.slice(0, 20);
  });

  for (const it of sampleItems) {
    const netErrs = [];
    const onResp = (r) => {
      if (r.status() >= 400) netErrs.push(`${r.status()} ${new URL(r.url()).pathname}`);
    };
    page.on('response', onResp);
    // Open via curriculum lesson/item route or library if document
    let url = `${BASE_URL}/vi/curriculum/${it.module}?week=${it.weekNo}&item=${it.id}`;
    if (it.refType === 'document' && it.refId) {
      url = `${BASE_URL}/vi/library/${it.refId}`;
    }
    await page.goto(url, { waitUntil: 'networkidle', timeout: 12000 }).catch(() => {});
    await page.waitForTimeout(300);
    const txt = await page.locator('main, body').first().innerText().catch(() => '');
    const failed = /Không tìm thấy tài liệu|Đã xảy ra lỗi/i.test(txt) || netErrs.some((e) => e.startsWith('404'));
    page.off('response', onResp);
    logRow(
      'student',
      `ROADMAP ${it.track}/${it.module} W${it.weekNo}: ${it.title} (${it.itemType})`,
      failed ? 'LỖI (Không tìm thấy)' : 'OK',
      netErrs.slice(0, 2).join(' | '),
      `ref=${it.refType}:${it.refId}`,
    );
  }

  // Test Placement WEB
  await page.goto(`${BASE_URL}/vi/onboarding`, { waitUntil: 'networkidle' });
  const placementCheck = await page.evaluate(async () => {
    const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
    const r = await fetch('/api/v1/curriculum/placement/start', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ trackCode: 'WEB' }),
    });
    const d = await r.json();
    const qs = d.questions || d.data?.questions || [];
    const missingCode = qs.filter((q) => /đoạn code|đoạn mã|chương trình (sau|dưới đây)/i.test(q.question || q.content || '') && !q.codeSnippet);
    return { status: r.status, totalQs: qs.length, missingCodeCount: missingCode.length };
  });
  logRow(
    'student',
    'PLACEMENT /placement/start (WEB)',
    `status=${placementCheck.status}, totalQs=${placementCheck.totalQs}, missingCode=${placementCheck.missingCodeCount}`,
    '-',
    'Placement audit',
  );

  // Test Register page with valid student data
  const regCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const rPage = await regCtx.newPage();
  let regApiStatus = 0;
  let regApiBody = '';
  rPage.on('response', async (r) => {
    if (r.url().includes('/auth/register')) {
      regApiStatus = r.status();
      regApiBody = await r.text().catch(() => '');
    }
  });
  await rPage.goto(`${BASE_URL}/vi/register`, { waitUntil: 'networkidle' });
  await rPage.locator('input[name="code"]').fill('2599599');
  await rPage.locator('input[name="fullName"]').fill('Nguyễn Văn Đăng Ký');
  await rPage.locator('input[name="email"]').fill('2599599@dhtb.edu.vn');
  await rPage.locator('input[name="password"]').first().fill('Password123!');
  const confirmInput = rPage.locator('input[name="confirmPassword"]');
  if (await confirmInput.count()) await confirmInput.fill('Password123!');
  await rPage.locator('button[type="submit"]').click();
  await rPage.waitForTimeout(1000);
  const regUiText = await rPage.locator('body').innerText();
  logRow(
    'anon',
    'REGISTER /vi/register',
    `API ${regApiStatus}`,
    regApiBody.slice(0, 120),
    regUiText.replace(/\s+/g, ' ').slice(0, 120),
  );
  await regCtx.close();
  await ctx.close();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    await crawlRoleSidebarAndHeader(browser, 'student', '2599501', 'Password123!');
    await crawlRoleSidebarAndHeader(browser, 'teacher', 'GV0219', '123456');
    await crawlRoleSidebarAndHeader(browser, 'admin', 'AD99501', 'Password123!');
    await crawlStudentSpecifics(browser);
  } finally {
    await browser.close();
  }

  const md = [
    '# CUR-15A: Kết quả Crawl thực tế trước khi sửa',
    '',
    '| Vai trò | Điều khiển / Route | Kết quả | Lỗi console/network | Ghi chú |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.role} | ${r.target} | ${r.result} | ${r.errors} | ${r.note} |`),
    '',
  ];
  writeFileSync(OUT_PATH, md.join('\n'), 'utf8');
  console.log(`Wrote ${rows.length} rows to ${OUT_PATH}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
