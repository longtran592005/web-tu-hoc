/**
 * Chạy E2E với BACKEND THẬT (real mode): frontend build không mock + các
 * project Playwright dành cho backend thật.
 *
 * Dùng: npm run test:real-backend
 *
 * Script tự đảm bảo bản build là REAL mode: `NEXT_PUBLIC_*` bị bake vào bundle
 * lúc BUILD (shell env đè .env.local), nên script build lại với
 * NEXT_PUBLIC_USE_MOCK=false trước khi gọi Playwright (webServer `next start`).
 *
 * Yêu cầu trước khi chạy:
 * - Backend compose đã sạch và sống: trong repo `ai-learning-hub-api`
 *   `docker compose down -v && docker compose up -d --build`, chờ `/ready`.
 *   (Xây lại volume vì ca đăng ký 2600888 cần bản ghi chưa tồn tại, đăng nhập
 *   tài khoản seed cần dữ liệu seed — pytest TRUNCATE DB nên luôn xây lại.)
 */
import { spawnSync } from 'node:child_process';

process.env.NEXT_PUBLIC_USE_MOCK = 'false';

console.log('[real-backend] Next build (NEXT_PUBLIC_USE_MOCK=false)...');
const build = spawnSync('npm', ['run', 'build'], {
  stdio: 'inherit',
  shell: true,
  env: process.env,
});
if (build.status !== 0) process.exit(build.status ?? 1);

const args = [
  'playwright',
  'test',
  // `real-backend-admin` tự chạy dependency `real-backend-auth` (đăng nhập
  // admin một lần, lưu storageState) trước nhóm ca admin.
  '--project=real-backend-admin',
  '--project=real-backend',
  '--reporter=list',
];

const result = spawnSync('npx', args, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: process.env,
});

process.exit(result.status ?? 1);
