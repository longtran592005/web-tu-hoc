import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const REPORT_PATH = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur15g_e2e_report.md';

const results = [];
let failures = 0;

function record(area, check, expected, actual, ok) {
  results.push({ area, check, expected, actual, ok: ok ? 'PASS' : 'FAIL' });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${area} | ${check} => ${actual}`);
  if (!ok) failures += 1;
}

async function uiLogin(page, code, password) {
  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  await page.locator('input[name="code"]').first().click();
  await page.keyboard.type(code, { delay: 10 });
  await page.locator('input[type="password"]').first().click();
  await page.keyboard.type(password, { delay: 10 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
  await page.waitForTimeout(800);
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  // 1. Test /register with 6-char password (2599512)
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}/vi/register`, { waitUntil: 'networkidle' });
    await page.locator('input[name="fullName"]').click();
    await page.keyboard.type('SV Test Register', { delay: 10 });
    await page.locator('input[name="code"]').click();
    await page.keyboard.type('2599512', { delay: 10 });
    await page.locator('input[name="password"]').click();
    await page.keyboard.type('123456', { delay: 10 });
    await page.locator('input[name="confirmPassword"]').click();
    await page.keyboard.type('123456', { delay: 10 });
    await page.locator('button[role="checkbox"]').first().click();
    const [regResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/register') && r.request().method() === 'POST', { timeout: 15000 }),
      page.locator('button[type="submit"]').click(),
    ]);
    record('AUTH', 'Register 6-char password without email', '200/201', `HTTP ${regResp.status()}`, regResp.status() < 400);
    await ctx.close();
  }

  // 2. Crawl all 3 roles: student (2599511), teacher (GV0219), admin (AD99511)
  const roles = [
    ['student', '2599511', 'TestPass123!'],
    ['teacher', 'GV0219', '123456'],
    ['admin', 'AD99511', 'TestPass123!'],
  ];

  for (const [role, code, pw] of roles) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const pageErrs = [];
    const server500s = [];
    page.on('pageerror', (e) => pageErrs.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 500) server500s.push(`${r.status()} ${r.url()}`);
    });

    await uiLogin(page, code, pw);

    // Header check
    const headerText = (await page.locator('header').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const hasMock4750 = headerText.includes('4750') || headerText.includes('4,750');
    record(role.toUpperCase(), 'Header free of mock 4750', 'false', `hasMock4750=${hasMock4750} (${headerText.slice(0, 80)})`, !hasMock4750);
    if (role !== 'student') {
      const hasXpChip = /\bXP\b/.test(headerText);
      record(role.toUpperCase(), 'Teacher/Admin hides gamification XP chip', 'false', `hasXpChip=${hasXpChip}`, !hasXpChip);
    } else {
      const hasZeroXp = headerText.includes('0 XP') || headerText.includes('Cấp 1');
      record('STUDENT', 'New student header shows 0 XP / Cấp 1', 'true', headerText.slice(0, 90), hasZeroXp);
    }

    // Sidebar check: no "Sắp ra mắt", click every link
    const navItems = await page.evaluate(() => {
      const aside = document.querySelector('aside');
      if (!aside) return [];
      return [...aside.querySelectorAll('a, button')].map((el) => ({
        text: (el.innerText || '').replace(/\s+/g, ' ').trim(),
        href: el.getAttribute('href') || '',
        disabled: el.hasAttribute('disabled'),
      }));
    });
    const comingSoon = navItems.filter((n) => /Sắp ra mắt|Coming soon/i.test(n.text));
    record(role.toUpperCase(), 'Sidebar has 0 "Sắp ra mắt"', '0', `${comingSoon.length}`, comingSoon.length === 0);

    for (const item of navItems) {
      if (!item.href) continue;
      await page.goto(`${BASE_URL}${item.href}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(500);
      const body = await page.locator('body').innerText().catch(() => '');
      const crashed = /Đã xảy ra lỗi ngoài mong đợi|Application error/i.test(body);
      record(role.toUpperCase(), `Sidebar route ${item.href}`, 'no crash', crashed ? 'CRASH' : 'OK', !crashed);
    }

    // Ctrl+K search test
    await page.goto(`${BASE_URL}/vi/dashboard`, { waitUntil: 'networkidle' });
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(300);
    const searchInput = page.locator('input[placeholder*="Tìm"], [cmdk-input]').first();
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.click();
      await page.keyboard.type('Deadlock', { delay: 15 });
      await page.waitForTimeout(700);
      const dlgText = await page.locator('[role="dialog"]').first().innerText().catch(() => '');
      const crashed = /Đã xảy ra lỗi ngoài mong đợi|Không thể kết nối/i.test(dlgText);
      record(role.toUpperCase(), 'Ctrl+K search "Deadlock"', 'no crash', crashed ? 'CRASH' : 'OK', !crashed);
      await page.keyboard.press('Escape');
    }

    // Role-specific checks
    if (role === 'student') {
      // Pomodoro works
      await page.goto(`${BASE_URL}/vi/tools/pomodoro`, { waitUntil: 'networkidle' });
      const pomoText = await page.locator('main').innerText().catch(() => '');
      record('STUDENT', 'Pomodoro route renders', '25:00 / Pomodoro', pomoText.slice(0, 60).replace(/\s+/g, ' '), /25:00|Pomodoro/i.test(pomoText));

      // Hidden routes redirect to /dashboard
      for (const hidden of ['/vi/calendar', '/vi/groups', '/vi/contributions', '/vi/search']) {
        await page.goto(`${BASE_URL}${hidden}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(400);
        record('STUDENT', `Hidden route ${hidden} redirects`, '/dashboard', page.url(), page.url().includes('/dashboard'));
      }

      // Open roadmap & 15 roadmap items across tracks
      await page.goto(`${BASE_URL}/vi/roadmap`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const docLinks = await page.evaluate(() =>
        [...document.querySelectorAll('a[href*="/documents/"], a[href*="/video/"], a[href*="/quiz/"]')]
          .slice(0, 15)
          .map((a) => a.getAttribute('href')),
      );
      let brokenItems = 0;
      for (const href of docLinks) {
        await page.goto(`${BASE_URL}${href}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForTimeout(500);
        const txt = await page.locator('body').innerText().catch(() => '');
        if (/Không tìm thấy tài liệu|Đã xảy ra lỗi/i.test(txt)) brokenItems += 1;
      }
      record('STUDENT', `Open ${docLinks.length} roadmap items`, '0 broken (>0 items)', `count=${docLinks.length}, broken=${brokenItems}`, docLinks.length > 0 && brokenItems === 0);

      // Placement test check (verify no 10q hang)
      await page.goto(`${BASE_URL}/vi/placement`, { waitUntil: 'networkidle' });
      const startBtn = page.locator('button:has-text("Bắt đầu"), button:has-text("Làm bài")').first();
      if (await startBtn.isVisible().catch(() => false)) {
        await startBtn.click();
        await page.waitForTimeout(1000);
        let qCount = 0;
        for (let step = 0; step < 25; step += 1) {
          const doneBanner = await page.locator('text=/Chấp nhận lộ trình|Kết quả đánh giá|Hoàn thành/i').first().isVisible().catch(() => false);
          if (doneBanner) break;
          const radioOpt = page.locator('button[role="radio"]').first();
          const fillOpt = page.locator('input[id^="answer-"]').first();
          if (await radioOpt.isVisible().catch(() => false)) {
            await radioOpt.click();
            qCount += 1;
          } else if (await fillOpt.isVisible().catch(() => false)) {
            await fillOpt.click();
            await page.keyboard.type('1', { delay: 10 });
            qCount += 1;
          } else {
            break;
          }
          await page.waitForTimeout(200);
          const nextBtn = page.locator('button:has-text("Tiếp theo"), button:has-text("Câu tiếp"), button:has-text("Nộp bài"), button:has-text("Gửi câu trả lời")').first();
          if ((await nextBtn.isVisible().catch(() => false)) && (await nextBtn.isEnabled().catch(() => false))) {
            await nextBtn.click();
          }
          await page.waitForTimeout(450);
        }
        const finalTxt = await page.locator('body').innerText().catch(() => '');
        const completed = /Chấp nhận lộ trình|Kết quả/i.test(finalTxt);
        record('STUDENT', 'Placement test completes without hang', 'completed', `steps=${qCount}, completed=${completed}`, completed);
      }

      // Achievements & Study stats
      await page.goto(`${BASE_URL}/vi/achievements`, { waitUntil: 'networkidle' });
      const achText = await page.locator('main').innerText().catch(() => '');
      record('STUDENT', '/achievements loads quests', 'no error', /Nhiệm vụ|Thành tích/i.test(achText) ? 'OK' : achText.slice(0, 60), /Nhiệm vụ|Thành tích/i.test(achText));
    }

    if (role === 'teacher') {
      // Teacher students list
      await page.goto(`${BASE_URL}/vi/teacher/students`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const listTxt = await page.locator('main').innerText().catch(() => '');
      const hasRows = !/Không có sinh viên phù hợp/i.test(listTxt) && /DH1[23]-CNTT/i.test(listTxt);
      record('TEACHER', '/teacher/students shows assigned students', 'has rows', hasRows ? 'OK (DH12/DH13 visible)' : listTxt.slice(0, 120), hasRows);

      // Search unaccented "tran" finds Trần Văn Long
      const sInput = page.locator('input[placeholder*="mã SV"]').first();
      await sInput.click();
      await page.keyboard.type('tran', { delay: 15 });
      await page.waitForTimeout(800);
      const filteredTxt = await page.locator('table').first().innerText().catch(() => '');
      record('TEACHER', 'Unaccented search "tran" finds Trần Văn Long', 'match', /Tr[ầa]n Văn Long/i.test(filteredTxt) ? 'MATCH' : filteredTxt.slice(0, 80), /Tr[ầa]n Văn Long/i.test(filteredTxt));

      // Open student detail
      const viewLink = page.locator('a[href*="/teacher/students/"]').first();
      if (await viewLink.isVisible().catch(() => false)) {
        await viewLink.click();
        await page.waitForURL(/\/teacher\/students\/.+/, { timeout: 10000 });
        await page.waitForTimeout(600);
        const detTxt = await page.locator('main').innerText().catch(() => '');
        record('TEACHER', 'Student detail page renders', 'XP & Tiến độ', /XP|Tiến độ/i.test(detTxt) ? 'OK' : detTxt.slice(0, 80), /XP|Tiến độ/i.test(detTxt));
      }

      // At-risk page no longer 0/0
      await page.goto(`${BASE_URL}/vi/teacher/at-risk`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(700);
      const riskTxt = await page.locator('main').innerText().catch(() => '');
      const notZeroZero = !riskTxt.includes('0/0');
      record('TEACHER', '/teacher/at-risk not 0/0', '!= 0/0', notZeroZero ? 'OK' : '0/0', notZeroZero);
    }

    record(role.toUpperCase(), 'Zero 500 responses & pageerrors', '0 / 0', `500s=${server500s.length}, pageErrs=${pageErrs.length}`, server500s.length === 0 && pageErrs.length === 0);
    await ctx.close();
  }

  await browser.close();

  const md = [
    '# CUR-15G Real-Typing 3-Role Playwright E2E Report',
    '',
    '| Vai trò / Nhóm | Kiểm tra | Kỳ vọng | Thực tế | Kết quả |',
    '|---|---|---|---|---|',
    ...results.map((r) => `| ${r.area} | ${r.check} | ${r.expected} | ${String(r.actual).replace(/\|/g, '/')} | ${r.ok} |`),
    '',
    `Total checks: ${results.length}, Failures: ${failures}`,
  ].join('\n');
  writeFileSync(REPORT_PATH, md, 'utf8');
  console.log(`Saved ${REPORT_PATH}. Failures=${failures}`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
