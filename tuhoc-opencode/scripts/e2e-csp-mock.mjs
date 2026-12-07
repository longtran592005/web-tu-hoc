/**
 * Chạy 3 ca CSP (YouTube iframe, Monaco + sql.js, PDF.js) ở CHẾ ĐỘ MOCK.
 *
 * Các ca này skip khi NEXT_PUBLIC_USE_MOCK !== 'true' (xem security-csp.spec.ts)
 * nên script bắt buộc môi trường mock rồi gọi đúng file spec — giữ kiểm tra CSP
 * trong CI mà không cần backend thật.
 *
 * Vì `NEXT_PUBLIC_*` được bake vào bundle lúc BUILD (shell env đè .env.local),
 * script build lại với mock=true trước khi chạy và **build trả lại chế độ mặc
 * định** (theo .env.local) sau khi xong. Trước khi build, script dừng server
 * đang chiếm cổng 3000 nếu có (nếu không Playwright sẽ reuse server cũ, phục
 * vụ bundle chế độ khác).
 *
 * Dùng: npm run test:csp-mock
 */
import { spawnSync } from 'node:child_process';

// Bắt buộc: guard trong security-csp.spec.ts đọc biến này ở PROCESS TEST.
process.env.NEXT_PUBLIC_USE_MOCK = 'true';

const run = (cmd, args, env) => {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...env },
  });
  return res.status;
};

// 1) Dừng server cũ trên cổng 3000 (nếu có) để Playwright không reuse nhầm.
const kill = spawnSync(
  'powershell',
  [
    '-NoProfile',
    '-Command',
    'Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -Expand OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }',
  ],
  { stdio: 'ignore', shell: true },
);
console.log('[csp-mock] port 3000 cleared (status ' + (kill.status ?? 'n/a') + ')');

// 2) Build với mock=true (đè .env.local).
console.log('[csp-mock] Next build (NEXT_PUBLIC_USE_MOCK=true)...');
if (run('npm', ['run', 'build'], { NEXT_PUBLIC_USE_MOCK: 'true' }) !== 0) process.exit(1);

// 3) Chỉ chạy đúng file spec CSP ở project chromium.
const status = run(
  'npx',
  ['playwright', 'test', 'e2e/security-csp.spec.ts', '--project=chromium', '--reporter=list'],
  { NEXT_PUBLIC_USE_MOCK: 'true' },
);

// 4) Build trả lại chế độ mặc định theo .env.local (bỏ biến khỏi env).
const restoreEnv = { ...process.env };
delete restoreEnv.NEXT_PUBLIC_USE_MOCK;
console.log('[csp-mock] build lại theo .env.local (chế độ mặc định)...');
spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true, env: restoreEnv });

process.exit(status ?? 1);
