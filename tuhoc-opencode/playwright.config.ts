import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const PORT = Number(process.env.PORT ?? 3000);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
/** Mốc 6.1: chạy E2E trên bản BUILD (`next start`) mặc định — nhanh và ổn định
 * hơn dev; đặt `E2E_DEV=1` khi cần chạy trong dev server để gỡ lỗi. */
const useDevServer = process.env.E2E_DEV === '1';
/** Phiên admin được đăng nhập một lần ở project `real-backend-auth` rồi tái
 * sử dụng cho `real-backend-admin` (tránh chuỗi 429 rate-limit khi các ca
 * admin đăng nhập lại cùng mã trong cửa sổ 60s). */
const ADMIN_STORAGE_STATE = path.join(process.cwd(), 'e2e', '.auth', 'admin-state.json');

/**
 * Cấu hình Playwright cho kiểm thử đầu-cuối.
 * Mặc định: Playwright tự dùng `npm run start` (bản dựng thật — cần `npm run
 * build` trước đó), dữ liệu mock qua `NEXT_PUBLIC_USE_MOCK=true`.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // Các bài chấm code thật dùng Web Worker giới hạn CPU/thời gian; chạy song song
  // với bài Pomodoro dài có thể làm worker bị tranh CPU và bỏ lỡ mốc "Quá thời gian".
  // Chạy tuần tự mặc định (vẫn override bằng E2E_WORKERS khi cần thử nhanh).
  workers: Number(process.env.E2E_WORKERS ?? 1),
  // Mốc 6.1: E2E chạy trên bản build (`next start`) nên tuyến phản hồi nhanh —
  // trả thời gian chờ về mức chuẩn (30s assert / 120s test). Chế độ dev
  // (`E2E_DEV=1`, dùng để gỡ lỗi tuyến đơn lẻ) vẫn dùng cùng mức này.
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    /* Cho phép ghi/đọc clipboard để thay nội dung Monaco bằng cách DÁN — xem
       `setEditorCode` trong `e2e/milestone5.spec.ts`. */
    permissions: ['clipboard-read', 'clipboard-write'],
    launchOptions: {
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    },
  },
  projects: [
    {
      name: 'real-backend-auth',
      testMatch: /real-backend\.auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Nhóm ca đăng nhập trực tiếp (auth/RBAC gốc)
    { name: 'real-backend', testMatch: /real-backend\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    // Nhóm ca admin: dùng lại phiên từ `real-backend-auth` — KHÔNG đăng nhập lại
    {
      name: 'real-backend-admin',
      dependencies: ['real-backend-auth'],
      testMatch: /real-backend\.admin\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: ADMIN_STORAGE_STATE },
    },
    // Hành trình chính E2E B-FAST.1 với backend thật
    {
      name: 'real-backend-journey',
      testMatch: /real-backend\.journey\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Rà soát sức khỏe trang B-FAST.2 với backend thật
    {
      name: 'real-backend-page-health',
      testMatch: /real-backend\.page-health\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium',
      testIgnore: [/real-backend/],
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: useDevServer ? 'npm run dev' : 'npm run start',
    url: baseURL,
    reuseExistingServer: true,
    timeout: useDevServer ? 120_000 : 60_000,
    env: {
      NEXT_PUBLIC_USE_MOCK: process.env.NEXT_PUBLIC_USE_MOCK ?? 'true',
    },
  },
});
