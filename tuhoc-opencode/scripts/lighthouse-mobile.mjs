/**
 * Đo Lighthouse mobile trên trang đã đăng nhập (mock sessionStorage).
 *
 * Vì sao cần script riêng: Lighthouse CLI mở tab mới nên mất sessionStorage;
 * nếu dùng lại tab đã đăng nhập mà không xoá cache thì Service Worker trả asset
 * từ Cache Storage và `total-byte-weight` chỉ còn vài KiB (sai bản chất).
 * Script này đăng nhập, xoá SW + Cache Storage + HTTP cache, rồi chạy Lighthouse
 * trên chính tab đó với `disableStorageReset` để giữ phiên.
 *
 * Cách dùng:
 *   node scripts/lighthouse-mobile.mjs --suffix after-8c
 *   node scripts/lighthouse-mobile.mjs --suffix after-8c --routes dashboard,video
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';

const BASE = process.env.LH_BASE_URL || 'http://localhost:3000';
const STUDENT_CODE = process.env.LH_STUDENT_CODE || '2300273';
const STUDENT_PASSWORD = process.env.LH_STUDENT_PASSWORD || '123456';
const OUT_DIR = path.resolve('docs/perf');
const args = process.argv.slice(2);
const suffixArg = args.find((arg) => arg.startsWith('--suffix='));
const routesArg = args.find((arg) => arg.startsWith('--routes='));
const suffix = suffixArg ? suffixArg.split('=')[1] : 'current';
const requested = routesArg ? new Set(routesArg.split('=')[1].split(',')) : null;

const ROUTES = {
  dashboard: '/vi/dashboard',
  video: '/vi/video/doc_dsa_youtube_linkedlist',
  code: '/vi/code/cp_c_01',
  advisor: '/vi/advisor',
  library: '/vi/library',
  'admin-ai': '/vi/admin/ai',
};

const chromePath = process.env.CHROME_PATH || chromium.executablePath();
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const page = await browser.newPage();
await page.setViewport({ width: 412, height: 823, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true });

async function login() {
  await page.goto(`${BASE}/vi/login`, { waitUntil: 'networkidle0', timeout: 90_000 });
  await page.type('input[name="code"]', STUDENT_CODE);
  await page.type('input[name="password"]', STUDENT_PASSWORD);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 90_000 }).catch(() => null),
    page.click('button[type="submit"]'),
  ]);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  if (!page.url().includes('/dashboard')) {
    throw new Error(`Đăng nhập thất bại, URL hiện tại: ${page.url()}`);
  }
}

async function clearRuntimeCache() {
  const result = await page.evaluate(async () => {
    const registrations = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations() : [];
    const unregistered = [];
    for (const registration of registrations) unregistered.push(await registration.unregister());
    const keys = await caches.keys();
    const deleted = [];
    for (const key of keys) deleted.push(await caches.delete(key));
    return { unregistered, deleted };
  });
  const client = await page.createCDPSession();
  await client.send('Network.clearBrowserCache');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  return result;
}

function pick(lhr, id) {
  const audit = lhr.audits[id];
  return {
    display: audit?.displayValue ?? null,
    numeric: audit?.numericValue ?? null,
    score: audit?.score ?? null,
  };
}

await login();
fs.mkdirSync(OUT_DIR, { recursive: true });
const summary = [];

for (const [name, route] of Object.entries(ROUTES)) {
  if (requested && !requested.has(name)) continue;
  const cache = await clearRuntimeCache();
  const result = await lighthouse(`${BASE}${route}`, {
    output: 'json',
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    formFactor: 'mobile',
    screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
    throttlingMethod: 'simulate',
    disableStorageReset: true,
    skipAboutBlank: true,
    logLevel: 'error',
  }, undefined, page);

  const lhr = result.lhr;
  const outFile = path.join(OUT_DIR, `lighthouse-mobile-${name}-${suffix}.json`);
  fs.writeFileSync(outFile, JSON.stringify(lhr));
  const row = {
    route: name,
    url: lhr.finalDisplayedUrl,
    performance: lhr.categories.performance.score,
    accessibility: lhr.categories.accessibility.score,
    bestPractices: lhr.categories['best-practices'].score,
    seo: lhr.categories.seo.score,
    fcp: pick(lhr, 'first-contentful-paint'),
    lcp: pick(lhr, 'largest-contentful-paint'),
    cls: pick(lhr, 'cumulative-layout-shift'),
    tbt: pick(lhr, 'total-blocking-time'),
    speedIndex: pick(lhr, 'speed-index'),
    tti: pick(lhr, 'interactive'),
    totalByteWeight: pick(lhr, 'total-byte-weight'),
    unusedJavascript: pick(lhr, 'unused-javascript'),
    bootupTime: pick(lhr, 'bootup-time'),
    mainThread: pick(lhr, 'mainthread-work-breakdown'),
    networkRequests: lhr.audits['network-requests']?.details?.items?.length ?? 0,
    cacheCleared: cache,
    file: path.relative(process.cwd(), outFile),
  };
  summary.push(row);
  console.log(JSON.stringify(row));
}

fs.writeFileSync(path.join(OUT_DIR, `lighthouse-mobile-summary-${suffix}.json`), JSON.stringify(summary, null, 2));
await browser.close();
console.log(`\nĐã lưu ${summary.length} báo cáo, suffix=${suffix}`);
