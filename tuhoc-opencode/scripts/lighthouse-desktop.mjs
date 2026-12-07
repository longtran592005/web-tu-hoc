/**
 * Đo Lighthouse desktop trên production build localhost:3000.
 *
 * Tiêu chí: Performance >= 85 cho dashboard và library.
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import lighthouse, { desktopConfig } from 'lighthouse';
import { chromium } from '@playwright/test';

const BASE = process.env.LH_BASE_URL || 'http://localhost:3000';
const STUDENT_CODE = process.env.LH_STUDENT_CODE || '2300273';
const STUDENT_PASSWORD = process.env.LH_STUDENT_PASSWORD || '123456';
const OUT_DIR = path.resolve('docs/perf');

const ROUTES = {
  dashboard: '/vi/dashboard',
  library: '/vi/library',
};

const chromePath = process.env.CHROME_PATH || chromium.executablePath();
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=9222'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1350, height: 940, deviceScaleFactor: 1, isMobile: false, hasTouch: false });

async function login() {
  await page.goto(`${BASE}/vi/login`, { waitUntil: 'networkidle0', timeout: 90_000 });
  const codeInput = await page.$('input[name="code"]');
  if (codeInput) {
    await codeInput.type(STUDENT_CODE);
    const passInput = await page.$('input[name="password"]');
    if (passInput) await passInput.type(STUDENT_PASSWORD);
    const submit = await page.$('button[type="submit"]');
    if (submit) await submit.click();
    await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 30_000 }).catch(() => {});
  }
}

await login();

const results = {};
for (const [name, route] of Object.entries(ROUTES)) {
  console.log(`Đang chạy Lighthouse desktop cho ${name} (${route})...`);
  const url = `${BASE}${route}`;
  const runnerResult = await lighthouse(url, {
    port: 9222,
    output: 'json',
    logLevel: 'error',
    disableStorageReset: true,
  }, desktopConfig);

  const report = JSON.parse(runnerResult.report);
  const perfScore = Math.round((report.categories.performance?.score || 0) * 100);
  const fcp = report.audits['first-contentful-paint']?.displayValue;
  const lcp = report.audits['largest-contentful-paint']?.displayValue;
  const tbt = report.audits['total-blocking-time']?.displayValue;
  const cls = report.audits['cumulative-layout-shift']?.displayValue;

  console.log(`[${name}] Performance: ${perfScore}/100 | FCP: ${fcp} | LCP: ${lcp} | TBT: ${tbt} | CLS: ${cls}`);
  results[name] = { perfScore, fcp, lcp, tbt, cls };
}

await browser.close();

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'lighthouse-desktop.json'), JSON.stringify(results, null, 2));
console.log('Kết quả đã ghi vào docs/perf/lighthouse-desktop.json');
