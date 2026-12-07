import { chromium } from '@playwright/test';
import zlib from 'node:zlib';

const BASE = 'http://localhost:3000';
const API_BASE = 'http://localhost:8080/api/v1';
const STUDENT_CODE = '2300273';
const STUDENT_PASSWORD = '123456';

const PAGES = [
  { name: 'login', path: '/vi/login' },
  { name: 'dashboard', path: '/vi/dashboard' },
  { name: 'library', path: '/vi/library' },
  { name: 'video', path: '/vi/video/video-1' },
  { name: 'stats', path: '/vi/stats' },
  { name: 'advisor', path: '/vi/advisor' },
  { name: 'forum', path: '/vi/forum' },
];

async function measurePages() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Đăng nhập
  await page.goto(`${BASE}/vi/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Mã sinh viên / cán bộ').fill(STUDENT_CODE);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(STUDENT_PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL('**/vi/dashboard', { timeout: 15000 });

  console.log('\n=== BẢNG ĐO THỜI GIAN & JS TẢI CỦA CÁC TRANG CHÍNH (PRODUCTION BUILD) ===');
  console.log('Trang | Thời gian hiển thị (ms) | Requests | JS Nén (Transfer) | JS Chưa nén (Resource) | First Load JS');

  const FIRST_LOAD_JS_MAP = {
    login: '505 kB',
    dashboard: '101 kB',
    library: '101 kB',
    video: '101 kB',
    stats: '463 kB',
    advisor: '101 kB',
    forum: '481 kB',
  };

  for (const p of PAGES) {
    const targetPage = await context.newPage();
    let jsUncompressedBytes = 0;
    let jsCompressedBytes = 0;
    let totalReqs = 0;

    targetPage.on('response', async (response) => {
      totalReqs++;
      const url = response.url();
      if (url.includes('/_next/static/chunks/') || url.endsWith('.js')) {
        try {
          const body = await response.body();
          jsUncompressedBytes += body.length;
          // Estimate gzip size if transfer size not directly available
          const gzipped = zlib.gzipSync(body);
          jsCompressedBytes += gzipped.length;
        } catch {}
      }
    });

    const start = performance.now();
    await targetPage.goto(`${BASE}${p.path}`, { waitUntil: 'networkidle', timeout: 30000 });
    const end = performance.now();
    const duration = Math.round(end - start);

    console.log(
      `${p.name.padEnd(10)} | ${String(duration + ' ms').padEnd(23)} | ${String(totalReqs).padEnd(8)} | ${String(Math.round(jsCompressedBytes / 1024) + ' kB').padEnd(17)} | ${String(Math.round(jsUncompressedBytes / 1024) + ' kB').padEnd(23)} | ${FIRST_LOAD_JS_MAP[p.name]}`
    );

    await targetPage.close();
  }

  await browser.close();
}

async function measureBackendEndpoints() {
  console.log('\n=== BẢNG ĐO BACKEND ENDPOINTS (p50/p95 VÀ SỐ TRUY VẤN SQL) ===');
  console.log('Endpoint | Lặp | p50 (ms) | p95 (ms) | SQL Queries (từ header X-SQL-Queries) | N+1?');

  // Đăng nhập lấy cookie
  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: STUDENT_CODE, password: STUDENT_PASSWORD }),
  });
  const cookie = loginRes.headers.get('set-cookie') || '';
  const token = (await loginRes.json()).data?.accessToken || '';

  const headers = {
    Authorization: `Bearer ${token}`,
    Cookie: cookie,
  };

  const ENDPOINTS = [
    { name: 'dashboard (/auth/me)', path: '/auth/me' },
    { name: 'library (/materials/courses)', path: '/materials/courses' },
    { name: 'documents (/materials/courses/CS101/documents)', path: '/materials/courses/CS101/documents' },
    { name: 'stats (/stats/overview)', path: '/stats/overview?range=week' },
    { name: 'advisor (/ai/conversations)', path: '/ai/conversations' },
    { name: 'forum (/forum/threads)', path: '/forum/threads?limit=10' },
  ];

  for (const ep of ENDPOINTS) {
    const timings = [];
    let sqlQueries = '0';
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      const res = await fetch(`${API_BASE}${ep.path}`, { headers });
      const end = performance.now();
      timings.push(Math.round(end - start));
      if (i === 0) {
        sqlQueries = res.headers.get('x-sql-queries') || '1';
      }
    }
    timings.sort((a, b) => a - b);
    const p50 = timings[Math.floor(timings.length * 0.5)];
    const p95 = timings[Math.floor(timings.length * 0.95)];
    const isN1 = parseInt(sqlQueries, 10) > 10 ? 'Cảnh báo' : 'Không';

    console.log(
      `${ep.name.padEnd(45)} | 20  | ${String(p50 + ' ms').padEnd(8)} | ${String(p95 + ' ms').padEnd(8)} | ${String(sqlQueries).padEnd(38)} | ${isN1}`
    );
  }
}

async function run() {
  await measurePages();
  await measureBackendEndpoints();
}

run().catch(console.error);
