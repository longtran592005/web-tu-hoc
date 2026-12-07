import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const STUDENT_CODE = '2600993';
const STUDENT_PW = 'Cur11a2E2ETest!';
const EVIDENCE_DIR = 'D:\\1_Tran Van Long\\NCKH\\WEB-TU-HOC\\ai-learning-hub-api\\docs\\evidence';
const SCREENSHOT_DIR = path.join(EVIDENCE_DIR, 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const problems = JSON.parse(fs.readFileSync('e2e/cur11a2_problems.json', 'utf8'));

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
    // Wait for Nộp bài button to be enabled (cooldown === 0 and not pending)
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
    return { status: st, ms: Date.now() - t0, raw: data };
  }
  return { status: 'rate_limited', ms: Date.now() - t0 };
}

async function main() {
  const harPath = path.join(EVIDENCE_DIR, 'cur11a2_ui.har');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    recordHar: { path: harPath, mode: 'minimal' },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();

  const hiddenSnapshots = [];
  page.on('response', async (res) => {
    const url = res.url();
    if (res.status() === 200 && (url.includes('/api/v1/code/problems') || url.includes('/api/v1/code/submit'))) {
      try {
        const j = await res.json();
        const d = j?.data ?? j;
        const results = d?.results ?? d?.result?.results ?? d?.testCases ?? [];
        const hidden = Array.isArray(results) ? results.filter((x) => x.isHidden) : [];
        if (hidden.length > 0 && hiddenSnapshots.length < 5) {
          hiddenSnapshots.push({ url: url.split('/api/v1')[1], sampleHidden: hidden[0] });
        }
      } catch {}
    }
  });

  const rows = [];
  let screenshotsTaken = 0;

  try {
    // Login
    await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
    await page.locator('input').first().fill(STUDENT_CODE);
    await page.locator('input[type="password"]').fill(STUDENT_PW);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });

    for (let idx = 0; idx < problems.length; idx++) {
      const p = problems[idx];
      await page.goto(`${BASE_URL}/vi/code/${p.slug}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="code-fallback-editor"], .monaco-editor', { timeout: 15000 });
      await page.waitForTimeout(800);

      // (a) Chạy thử đúng (no custom input)
      await setEditorCode(page, p.solution);
      const aRes = await clickRun(page);

      // (b) Input tùy chỉnh
      const toggleBtn = page.locator('button:has(svg.lucide-terminal)').first();
      await toggleBtn.click();
      await page.waitForTimeout(300);

      if (p.style === 'function') {
        const inputs = page.locator('div.grid input[type="text"]');
        const cnt = await inputs.count();
        for (let i = 0; i < cnt; i++) {
          const val = p.sampleArgs[i];
          await inputs.nth(i).fill(typeof val === 'string' ? val : JSON.stringify(val));
        }
      } else {
        const ta = page.locator('#code-custom-input');
        if (await ta.count()) await ta.fill(p.sampleInput || '2 7\n11 15\n9');
      }
      const bRes = await clickRun(page);

      // (c) Sai kiểu input
      let cRes = { status: 'N/A' };
      if (p.style === 'function') {
        const inputs = page.locator('div.grid input[type="text"]');
        if (await inputs.count()) {
          await inputs.nth(0).fill('not_a_number_xyz');
          cRes = await clickRun(page);
        }
      } else {
        const ta = page.locator('#code-custom-input');
        if (await ta.count()) {
          await ta.fill('invalid_type_xyz');
          cRes = await clickRun(page);
        }
      }
      // Close custom input toggle so (d)-(i) don't send it
      await toggleBtn.click();

      // (d) Nộp đúng
      await setEditorCode(page, p.solution);
      const dRes = await clickSubmit(page);

      if (screenshotsTaken < 12) {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${String(idx + 1).padStart(2, '0')}_${p.slug}.png`), fullPage: false });
        screenshotsTaken++;
      }

      // (e) Return sai
      const sigArgs = p.params.map((pr) => pr.name).join(', ');
      const waCode = p.style === 'function'
        ? `def ${p.functionName}(${sigArgs}):\n    return -999999`
        : `print("WRONG_OUTPUT_XYZ")`;
      await setEditorCode(page, waCode);
      const eRes = await clickSubmit(page);

      // (f) while True: pass
      const tleCode = p.style === 'function'
        ? `def ${p.functionName}(${sigArgs}):\n    while True:\n        pass`
        : `while True:\n    pass`;
      await setEditorCode(page, tleCode);
      const fRes = await clickSubmit(page);

      // (g) def solve(:
      await setEditorCode(page, `def ${p.functionName}(:`);
      const gRes = await clickSubmit(page);

      // (h) input()
      let hRes = { status: 'N/A(legacy)' };
      if (p.style === 'function') {
        await setEditorCode(page, `def ${p.functionName}(${sigArgs}):\n    input()\n    return 0`);
        hRes = await clickSubmit(page);
      }

      // (i) 1/0
      const reCode = p.style === 'function'
        ? `def ${p.functionName}(${sigArgs}):\n    return 1 // 0`
        : `print(1 // 0)`;
      await setEditorCode(page, reCode);
      const iRes = await clickSubmit(page);

      const row = `| ${p.slug} | ${aRes.status} | ${bRes.status} | ${cRes.status} | ${dRes.status} | ${eRes.status} | ${fRes.status} | ${gRes.status} | ${hRes.status} | ${iRes.status} | ${aRes.ms}ms / ${dRes.ms}ms |`;
      console.log(row);
      rows.push(row);
    }

    const tableHeader = [
      '=== CUR-11a2 12-PROBLEM REAL UI E2E MATRIX ===',
      `Screenshots captured: ${screenshotsTaken} in docs/evidence/screenshots/`,
      '',
      '| slug | (a) chạy thử đúng | (b) input tùy chỉnh | (c) sai kiểu input | (d) nộp đúng | (e) return sai | (f) while True: pass | (g) def solve(: | (h) input() | (i) 1/0 | UI time (run/submit) |',
      '|---|---|---|---|---|---|---|---|---|---|---|',
      ...rows,
    ].join('\n');

    fs.writeFileSync(path.join(EVIDENCE_DIR, 'cur11a2_ui_e2e_table.md'), tableHeader + '\n', 'utf8');
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, 'cur11a2_har_hidden_fields.txt'),
      JSON.stringify(hiddenSnapshots, null, 2) + '\n',
      'utf8'
    );
    console.log('\nSaved cur11a2_ui_e2e_table.md and cur11a2_har_hidden_fields.txt');
  } finally {
    await context.close();
    await browser.close();
    // Remove raw HAR so auth cookies aren't left in repo; hidden fields already extracted
    if (fs.existsSync(harPath)) fs.unlinkSync(harPath);
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
