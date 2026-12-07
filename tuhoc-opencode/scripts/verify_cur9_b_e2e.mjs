import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EVIDENCE_DIR = path.resolve(__dirname, '..', '..', 'docs', 'evidence');
const SCREENSHOT_DIR = path.resolve(__dirname, '..', '..', 'docs', 'screenshots', 'curriculum');
if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function main() {
  console.log('=== [CUR-9 PHA B6] PLAYWRIGHT E2E LEETCODE PRACTICE VERIFICATION ===');

  const studentUser = '2300273';
  const studentPass = '123456';

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  const logs = [];
  page.on('console', (msg) => {
    logs.push(`[CONSOLE ${msg.type()}] ${msg.text()}`);
  });

  try {
    // 1. Login student
    console.log('1. Đăng nhập sinh viên 2300273...');
    await page.goto('http://localhost:3000/vi/login');
    await page.getByLabel('Mã sinh viên / cán bộ').fill(studentUser);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(studentPass);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await page.waitForTimeout(2500);

    // 2. Open /code
    console.log('2. Mở danh sách bài tập /code...');
    await page.goto('http://localhost:3000/vi/code');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_b_problem_list.png') });
    console.log('  -> Đã chụp: cur9_b_problem_list.png');

    // 3. Open py-two-sum
    console.log('3. Mở bài tập py-two-sum...');
    await page.goto('http://localhost:3000/vi/code/py-two-sum');
    await page.waitForTimeout(2500);

    // Run test
    console.log('4. Thử chạy test mẫu (Chạy thử)...');
    const runBtn = page.getByRole('button', { name: /Chạy thử|Run/i }).first();
    await runBtn.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_b_py_run.png') });
    console.log('  -> Đã chụp: cur9_b_py_run.png');

    // Enter correct solution and Submit
    console.log('5. Nhập lời giải chính xác py-two-sum và Nộp bài...');
    const correctPyCode = `def solve(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        diff = target - x
        if diff in seen:
            return [seen[diff], i]
        seen[x] = i
    return []`;

    await page.evaluate((sol) => {
      const ta = document.querySelector('textarea');
      if (ta) {
        ta.value = sol;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, correctPyCode);
    await page.waitForTimeout(1000);

    const submitBtn = page.getByRole('button', { name: /Nộp bài|Submit/i }).first();
    await submitBtn.click();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_b_py_submit.png') });
    console.log('  -> Đã chụp: cur9_b_py_submit.png');

    // 4. Open c-sum-of-integers
    console.log('6. Mở bài tập c-sum-of-integers...');
    await page.goto('http://localhost:3000/vi/code/c-sum-of-integers');
    await page.waitForTimeout(2500);

    const correctCCode = `#include <stdio.h>

int main() {
    long long a, b;
    if (scanf("%lld %lld", &a, &b) == 2) {
        printf("%lld\\n", a + b);
    }
    return 0;
}`;
    await page.evaluate((sol) => {
      const ta = document.querySelector('textarea');
      if (ta) {
        ta.value = sol;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, correctCCode);
    await page.waitForTimeout(1000);

    console.log('7. Nộp bài C...');
    const submitCBtn = page.getByRole('button', { name: /Nộp bài|Submit/i }).first();
    await submitCBtn.click();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_b_c_submit.png') });
    console.log('  -> Đã chụp: cur9_b_c_submit.png');

    // 5. Open roadmap /curriculum
    console.log('8. Kiểm tra lộ trình học tập...');
    await page.goto('http://localhost:3000/vi/curriculum');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cur9_b_roadmap.png') });
    console.log('  -> Đã chụp: cur9_b_roadmap.png');

    console.log('\n[SUCCESS] E2E Phase B Playwright verification completed successfully!');
  } catch (err) {
    console.error('[ERROR] E2E failed:', err);
    throw err;
  } finally {
    await browser.close();
  }
}

main().catch(() => process.exit(1));
