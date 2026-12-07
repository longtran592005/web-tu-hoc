import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const STUDENT_CODE = '2600992';
const STUDENT_PW = 'Cur11BrowserTest!';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    recordHar: { path: 'cur11a_browser.har', mode: 'minimal' },
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const apiErrors = [];
  const leakedSecrets = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      // Ignore expected 401 from /auth/me check on /login before logging in
      if (!txt.includes('401 (Unauthorized)')) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  page.on('response', async (res) => {
    const url = res.url();
    if (res.status() >= 500) {
      apiErrors.push(`${res.status()} ${url}`);
    }
    if (url.includes('/api/v1/code/problems') && res.request().method() === 'GET' && res.status() === 200) {
      try {
        const body = await res.json();
        const data = body?.data ?? body;
        if (data?.solutionCode && Object.keys(data.solutionCode).length > 0) {
          leakedSecrets.push(`solutionCode leaked on ${url}`);
        }
        const tcs = data?.testCases ?? [];
        if (Array.isArray(tcs) && tcs.some((t) => t.isHidden)) {
          leakedSecrets.push(`hidden test leaked on ${url}`);
        }
      } catch {
        // ignore non-json
      }
    }
  });

  try {
    // 1. Login
    await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
    await page.locator('input').first().fill(STUDENT_CODE);
    await page.locator('input[type="password"]').fill(STUDENT_PW);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
    console.log('[OK] Logged in as', STUDENT_CODE, '-> URL:', page.url());

    // 2. Open kid-io-02-candy-sum
    await page.goto(`${BASE_URL}/vi/code/kid-io-02-candy-sum`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Hàm cần viết', { timeout: 15000 });
    const sigText = await page.locator('pre').filter({ hasText: 'def solve' }).first().innerText();
    console.log('[OK] Function signature visible:', sigText.trim());

    // 3. Check starter code in fallback editor (waits until draft/starterCode loads)
    await page.waitForSelector('[data-testid="code-fallback-editor"]', { timeout: 15000 });
    await page.waitForTimeout(1500);
    const taVal = await page.locator('[data-testid="code-fallback-editor"]').inputValue();
    console.log('[INFO] Editor initial value:', JSON.stringify(taVal));
    if (!taVal.includes('def solve(')) {
      throw new Error(`Starter code missing def solve(: ${JSON.stringify(taVal)}`);
    }
    console.log('[OK] Starter code pre-filled with def solve(...)');

    // 4. Activate Monaco editor and enter solution
    await page.locator('[data-testid="code-fallback-editor"]').click();
    await page.waitForSelector('.monaco-editor .view-lines', { timeout: 20000 });
    const solutionCode = 'def solve(a: int, b: int) -> int:\n    return a + b';
    await page.locator('.monaco-editor .view-lines').first().click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(solutionCode);

    // 5. Toggle custom input & verify parameter fields (NOT raw textarea)
    const toggleBtn = page.locator('button:has(svg.lucide-terminal)').first();
    await toggleBtn.click();
    await page.waitForSelector('text=Tham số đầu vào', { timeout: 5000 });
    const rawTextareaCount = await page.locator('#code-custom-input').count();
    if (rawTextareaCount > 0) {
      throw new Error('Raw #code-custom-input textarea should not appear for function-style!');
    }
    const paramInputs = page.locator('input[placeholder="0"]');
    const pCount = await paramInputs.count();
    if (pCount < 2) {
      throw new Error(`Expected >= 2 param inputs, found ${pCount}`);
    }
    await paramInputs.nth(0).fill('10');
    await paramInputs.nth(1).fill('25');
    console.log('[OK] Param input fields rendered (count=' + pCount + ') and filled [10, 25]');

    // 6. Click "Chạy thử" and wait for /api/v1/code/run
    const [runRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/code/run') && r.request().method() === 'POST', { timeout: 20000 }),
      page.locator('button').filter({ hasText: 'Chạy thử' }).first().click(),
    ]);
    if (runRes.status() !== 200) {
      throw new Error(`POST /code/run failed: ${runRes.status()} ${await runRes.text()}`);
    }
    const runJson = await runRes.json();
    const runData = runJson?.data ?? runJson;
    console.log('[OK] Chạy thử HTTP 200 -> status:', runData.status, 'results[0].returnValue:', runData.results?.[0]?.returnValue);

    // 7. Click "Nộp bài" and wait for /api/v1/code/submit
    const [subRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/code/submit') && r.request().method() === 'POST', { timeout: 20000 }),
      page.locator('button').filter({ hasText: 'Nộp bài' }).first().click(),
    ]);
    if (subRes.status() !== 200) {
      throw new Error(`POST /code/submit failed: ${subRes.status()} ${await subRes.text()}`);
    }
    const subJson = await subRes.json();
    const subData = subJson?.data ?? subJson;
    const subStatus = subData?.result?.status ?? subData?.status;
    console.log('[OK] Nộp bài HTTP 200 -> status:', subStatus);
    if (subStatus !== 'accepted') {
      throw new Error(`Expected accepted, got ${subStatus}`);
    }

    // 8. Check console / page / leak errors
    if (consoleErrors.length || pageErrors.length || apiErrors.length || leakedSecrets.length) {
      throw new Error(
        `Errors detected! console=${JSON.stringify(consoleErrors)} page=${JSON.stringify(pageErrors)} api=${JSON.stringify(apiErrors)} leaks=${JSON.stringify(leakedSecrets)}`
      );
    }
    console.log('[OK] Zero console errors, zero page errors, zero 5xx, zero hidden test leaks.');
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
