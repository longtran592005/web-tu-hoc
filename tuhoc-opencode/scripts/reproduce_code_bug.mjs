import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EVIDENCE_DIR = path.resolve(__dirname, '..', '..', 'docs', 'evidence');
const SCREENSHOT_DIR = path.resolve(__dirname, '..', '..', 'docs', 'screenshots', 'curriculum');
if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function main() {
  console.log('=== [CUR-9 PHA A] PLAYWRIGHT E2E REPRO & FIX VERIFICATION ===');

  const testStudentCode = '2599779';
  const testPassword = 'Password123!';
  const apiDir = path.resolve(__dirname, '..', '..', 'ai-learning-hub-api');

  // Ensure fresh user
  try {
    execSync(`cd "${apiDir}" && .venv\\Scripts\\python.exe -m scripts.manage_test_student delete ${testStudentCode}`, { stdio: 'ignore' });
  } catch {}

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  const networkLogs = [];
  const consoleLogs = [];

  page.on('console', (msg) => {
    consoleLogs.push(`[${msg.type()}] ${msg.text()}`);
    console.log(`[BROWSER CONSOLE ${msg.type()}] ${msg.text()}`);
  });

  page.on('request', (req) => {
    if (req.url().includes('/code') || req.url().includes('/api/')) {
      networkLogs.push(`--> ${req.method()} ${req.url()}`);
    }
  });

  page.on('response', async (res) => {
    if (res.url().includes('/code') || res.url().includes('/api/')) {
      let bodyText = '';
      try {
        bodyText = await res.text();
      } catch (e) {
        bodyText = `[Could not read body: ${e.message}]`;
      }
      networkLogs.push(`<-- ${res.status()} ${res.url()} | BODY: ${bodyText.slice(0, 500)}`);
    }
  });

  try {
    // 1. Register student
    console.log('1. Đăng ký sinh viên mới: ' + testStudentCode);
    await page.goto('http://localhost:3000/vi/register');
    await page.waitForTimeout(1000);
    await page.locator('input[name="fullName"]').fill('Student Cur9 Verify');
    await page.locator('input[name="code"]').fill(testStudentCode);
    await page.locator('input[name="email"]').fill('student_cur9@example.com');
    await page.locator('input[name="password"]').fill(testPassword);
    await page.locator('input[name="confirmPassword"]').fill(testPassword);
    const cb = page.locator('button[role="checkbox"]');
    if (await cb.isVisible()) await cb.click();
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(2000);

    // Approve student
    execSync(`cd "${apiDir}" && .venv\\Scripts\\python.exe -m scripts.manage_test_student approve ${testStudentCode}`, { stdio: 'inherit' });

    // 2. Login
    console.log('2. Đăng nhập sinh viên...');
    await page.goto('http://localhost:3000/vi/login');
    await page.getByLabel('Mã sinh viên / cán bộ').fill(testStudentCode);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(testPassword);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await page.waitForTimeout(2500);

    // 3. Open problem py-two-sum with default wrong starter code
    console.log('3. Mở bài py-two-sum (starter code = pass)...');
    await page.goto('http://localhost:3000/vi/code/py-two-sum');
    await page.waitForTimeout(2500);

    // Click Chạy thử (Wrong Code)
    console.log('4. Bấm "Chạy thử" với code sai...');
    const runBtn = page.getByRole('button', { name: /Chạy thử|Run/i }).first();
    await runBtn.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_a_run_wrong.png') });

    // Click Nộp bài (Wrong Code)
    console.log('5. Bấm "Nộp bài" với code sai...');
    const submitBtn = page.getByRole('button', { name: /Nộp bài|Submit/i }).first();
    await submitBtn.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_a_submit_wrong.png') });

    // 6. Save correct code via draft and reload
    console.log('6. Nạp mã lời giải đúng (Two Sum)...');
    const correctCode = `def solve(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        diff = target - num
        if diff in seen:
            return [seen[diff], i]
        seen[num] = i
    return []`;

    // Save draft via evaluate fetch
    await page.evaluate(async (solCode) => {
      const probRes = await fetch('/api/v1/code/problems/py-two-sum');
      const probData = await probRes.json();
      const probId = probData.data.id;
      await fetch(`/api/v1/code/problems/${probId}/draft`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: 'python', code: solCode }),
      });
    }, correctCode);

    // Reload page to pick up the draft
    await page.reload();
    await page.waitForTimeout(2500);

    // Click Chạy thử (Correct Code)
    console.log('7. Bấm "Chạy thử" với lời giải đúng...');
    const runBtn2 = page.getByRole('button', { name: /Chạy thử|Run/i }).first();
    await runBtn2.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_a_run_correct.png') });

    // Click Nộp bài (Correct Code)
    console.log('8. Bấm "Nộp bài" với lời giải đúng...');
    const submitBtn2 = page.getByRole('button', { name: /Nộp bài|Submit/i }).first();
    await submitBtn2.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_a_submit_correct.png') });

    // Verify page state
    const bodyContent = await page.textContent('body');
    const hasRunResult = bodyContent.includes('Kết quả chạy thử') || bodyContent.includes('Kết quả chấm bài');
    const hasAccepted = bodyContent.includes('Đã đạt') || bodyContent.includes('100/100');
    console.log('Has Result Panel:', hasRunResult);
    console.log('Has Accepted Badge:', hasAccepted);

  } finally {
    await browser.close();

    // Fetch docker logs
    let apiLogs = '';
    let workerLogs = '';
    let sandboxLogs = '';
    try {
      apiLogs = execSync('docker logs --tail 80 tu-hoc-hub-api-1', { encoding: 'utf-8' });
    } catch (e) { apiLogs = e.message; }
    try {
      workerLogs = execSync('docker logs --tail 50 tu-hoc-hub-worker-1', { encoding: 'utf-8' });
    } catch (e) { workerLogs = e.message; }
    try {
      sandboxLogs = execSync('docker logs --tail 80 alh_sandbox', { encoding: 'utf-8' });
    } catch (e) { sandboxLogs = e.message; }

    const evidenceOutput = `=== [CUR-9 PHA A] BẰNG CHỨNG TÁI HIỆN VÀ SỬA LỖI LUYỆN CODE ===

--- NETWORK REQUESTS & RESPONSES ---
${networkLogs.join('\n')}

--- BROWSER CONSOLE LOGS ---
${consoleLogs.join('\n')}

--- DOCKER CONTAINER LOGS: API (tu-hoc-hub-api-1) ---
${apiLogs}

--- DOCKER CONTAINER LOGS: WORKER (tu-hoc-hub-worker-1) ---
${workerLogs}

--- DOCKER CONTAINER LOGS: SANDBOX (alh_sandbox) ---
${sandboxLogs}
`;

    const fixPath = path.join(EVIDENCE_DIR, 'cur9_a2_fix_evidence.txt');
    fs.writeFileSync(fixPath, evidenceOutput, 'utf-8');
    console.log(`\nĐã ghi bằng chứng vào ${fixPath}`);
  }
}

main().catch(console.error);
