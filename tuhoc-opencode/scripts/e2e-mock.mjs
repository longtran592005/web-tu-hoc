/**
 * Chạy ĐẦY ĐỦ bộ E2E MOCK (project chromium — loại file real-backend*).
 *
 * Vì NEXT_PUBLIC_* được bake vào bundle lúc BUILD (shell env đè .env.local),
 * script build lại với mock=true trước khi chạy và **build trả lại chế độ mặc
 * định** (theo .env.local) sau khi xong. Trước khi build, script dừng server
 * đang chiếm cổng 3000 nếu có (nếu không Playwright sẽ reuse server cũ, phục
 * vụ bundle chế độ khác).
 *
 * Dùng: npm run test:e2e-mock (hoặc nhiều lần liên tiếp để soi flaky).
 */
import { spawnSync } from 'node:child_process';

// Bắt buộc: guard trong security-csp.spec.ts đọc biến này từ env của PROCESS TEST.
// Linh hồn của "tự build đúng chế độ": build sang mock trước, test đích cũng mock.
// Dùng cổng 3001 để không xung đột với docker compose đang chạy trên cổng 3000.
process.env.NEXT_PUBLIC_USE_MOCK = 'true';
process.env.PORT = '3001';

const run = (cmd, args, env) => {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...env },
  });
  return res.status;
};

// 1) Dừng server cũ trên cổng 3001 (nếu có).
const kill = spawnSync(
  'powershell',
  [
    '-NoProfile',
    '-Command',
    'Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue | Select-Object -Expand OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }',
  ],
  { stdio: 'ignore', shell: true },
);
console.log('[e2e-mock] port 3001 cleared (status ' + (kill.status ?? 'n/a') + ')');

// 2) Build với mock=true (đè .env.local).
console.log('[e2e-mock] Next build (NEXT_PUBLIC_USE_MOCK=true)...');
if (run('npm', ['run', 'build'], { NEXT_PUBLIC_USE_MOCK: 'true' }) !== 0) process.exit(1);

// 3) Chạy đầy đủ bộ mock ở project chromium.
const status = run('npx', ['playwright', 'test', '--project=chromium', '--reporter=list']);

// 4) Build trả lại chế độ mặc định theo .env.local (bỏ biến khỏi env).
const restoreEnv = { ...process.env };
delete restoreEnv.NEXT_PUBLIC_USE_MOCK;
delete restoreEnv.PORT;
console.log('[e2e-mock] build lại theo .env.local (chế độ mặc định)...');
spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true, env: restoreEnv });

process.exit(status ?? 1);
