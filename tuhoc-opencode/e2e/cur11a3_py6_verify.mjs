import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const STUDENT_CODE = '2600994';
const STUDENT_PW = 'Cur11a3E2ETest!';
const EVIDENCE_DIR = 'D:\\1_Tran Van Long\\NCKH\\WEB-TU-HOC\\ai-learning-hub-api\\docs\\evidence';

const problems = JSON.parse(fs.readFileSync('e2e/cur11a3_py6.json', 'utf8'));

async function setEditorCode(page, code) {
  const fallback = page.locator('[data-testid="code-fallback-editor"]');
  if (await fallback.isVisible().catch(() => false)) {
    await fallback.click();
    await page.waitForSelector('.monaco-editor .view-lines', { timeout: 20000 });
  }
  await page.evaluate((text) => navigator.clipboard.writeText(text), code);
  await page.locator('.monaco-editor .view-lines').first().click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Control+V');
  await page.waitForTimeout(150);
}

async function clickRun(page) {
  const t0 = Date.now();
  for (let attempt = 0; attempt < 3; attempt++) {
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/code/run') && r.request().method() === 'POST', { timeout: 30000 }),
      page.locator('button').filter({ hasText: 'Chạy thử' }).first().click(),
    ]);
    if (res.status() === 429) {
      await page.waitForTimeout(61000);
      continue;
    }
    const body = await res.json();
    const data = body?.data ?? body;
    return { status: data?.status ?? `http_${res.status()}`, ms: Date.now() - t0 };
  }
  return { status: 'rate_limited', ms: Date.now() - t0 };
}

async function clickSubmit(page) {
  const t0 = Date.now();
  for (let attempt = 0; attempt < 4; attempt++) {
    const submitBtn = page.locator('button').filter({ hasText: 'Nộp bài' }).first();
    await page.waitForFunction(
      () => {
        const btns = Array.from(document.querySelectorAll('button'));
        const b = btns.find((el) => el.textContent && el.textContent.includes('Nộp bài'));
        return b && !b.disabled;
      },
      null,
      { timeout: 30000 }
    );
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/code/submit') && r.request().method() === 'POST', { timeout: 60000 }),
      submitBtn.click(),
    ]);
    if (res.status() === 429) {
      await page.waitForTimeout(61000);
      continue;
    }
    if (res.status() === 400) {
      await page.waitForTimeout(5500);
      continue;
    }
    const body = await res.json();
    const data = body?.data ?? body;
    const st = data?.result?.status ?? data?.status ?? `http_${res.status()}`;
    return { status: st, ms: Date.now() - t0 };
  }
  return { status: 'rate_limited', ms: Date.now() - t0 };
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const rows = [];

  try {
    await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
    await page.locator('input').first().fill(STUDENT_CODE);
    await page.locator('input[type="password"]').fill(STUDENT_PW);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });

    for (const p of problems) {
      await page.goto(`${BASE_URL}/vi/code/${p.slug}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="code-fallback-editor"], .monaco-editor', { timeout: 15000 });
      await page.waitForTimeout(800);

      // (a) Chạy thử đúng
      await setEditorCode(page, p.solution);
      const aRes = await clickRun(page);

      // (b) Input tùy chỉnh
      const toggleBtn = page.locator('button:has(svg.lucide-terminal)').first();
      await toggleBtn.click();
      await page.waitForTimeout(300);
      const inputs = page.locator('div.grid input[type="text"]');
      const cnt = await inputs.count();
      for (let i = 0; i < cnt; i++) {
        const val = p.sampleArgs[i];
        await inputs.nth(i).fill(typeof val === 'string' ? val : JSON.stringify(val));
      }
      const bRes = await clickRun(page);

      // (c) Sai kiểu input
      if (cnt > 0) {
        await inputs.nth(0).fill('not_a_valid_type_xyz');
      }
      const cRes = await clickRun(page);
      await toggleBtn.click();

      // (d) Nộp đúng
      await setEditorCode(page, p.solution);
      const dRes = await clickSubmit(page);

      // (e) Return sai
      const sigArgs = p.params.map((pr) => pr.name).join(', ');
      await setEditorCode(page, `def ${p.functionName}(${sigArgs}):\n    return -999999`);
      const eRes = await clickSubmit(page);

      // (f) while True: pass
      await setEditorCode(page, `def ${p.functionName}(${sigArgs}):\n    while True:\n        pass`);
      const fRes = await clickSubmit(page);

      // (g) def solve(:
      await setEditorCode(page, `def ${p.functionName}(:`);
      const gRes = await clickSubmit(page);

      // (h) input()
      await setEditorCode(page, `def ${p.functionName}(${sigArgs}):\n    input()\n    return 0`);
      const hRes = await clickSubmit(page);

      // (i) 1/0
      await setEditorCode(page, `def ${p.functionName}(${sigArgs}):\n    return 1 // 0`);
      const iRes = await clickSubmit(page);

      const row = `| ${p.slug} | ${aRes.status} | ${bRes.status} | ${cRes.status} | ${dRes.status} | ${eRes.status} | ${fRes.status} | ${gRes.status} | ${hRes.status} | ${iRes.status} | ${aRes.ms}ms / ${dRes.ms}ms |`;
      console.log(row);
      rows.push(row);
    }

    const md = [
      '=== CUR-11a3: 6 py-* CUR-9 PROBLEMS REAL UI E2E MATRIX ===',
      '',
      '| slug | (a) chạy thử đúng | (b) input tùy chỉnh | (c) sai kiểu input | (d) nộp đúng | (e) return sai | (f) while True: pass | (g) def solve(: | (h) input() | (i) 1/0 | UI time (run/submit) |',
      '|---|---|---|---|---|---|---|---|---|---|---|',
      ...rows,
    ].join('\n');
    fs.writeFileSync(path.join(EVIDENCE_DIR, 'cur11a3_py6_e2e_table.md'), md + '\n', 'utf8');
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
