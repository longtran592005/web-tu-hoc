/**
 * Sao chép WASM của `sql.js` vào /public để phần chấm bài SQL chạy hoàn toàn offline.
 *
 * Vì sao cần: `sql.js` nạp tệp WASM qua `locateFile`. Trình chấm của mốc 5 trỏ tới
 * `/sql-js/` (xem `src/services/judge/sql-runner.ts`) nên tệp WASM phải nằm trong
 * `public/sql-js/`, KHÔNG được để trong bundle JS.
 *
 * QUAN TRỌNG — cần **cả hai** tệp:
 *   - `sql-wasm-browser.wasm`: `package.json` của `sql.js` khai báo điều kiện `browser`
 *     trỏ tới `dist/sql-wasm-browser.js`, và bản này đi tìm đúng tên này. Webpack của
 *     Next.js luôn chọn nhánh `browser` ⇒ đây mới là tệp được nạp thật.
 *   - `sql-wasm.wasm`: tên mặc định của bản Node, giữ lại để môi trường không có
 *     điều kiện `browser` (ví dụ chạy kiểm thử) cũng hoạt động.
 * Thiếu tệp `browser` sẽ gây lỗi "both async and sync fetching of the wasm failed".
 *
 * Chạy tự động qua `npm run prebuild` hoặc thủ công:
 *   node scripts/copy-sqljs-assets.mjs
 */
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const fileNames = ['sql-wasm-browser.wasm', 'sql-wasm.wasm'];
const distDir = resolve(root, 'node_modules', 'sql.js', 'dist');
const targetDir = resolve(root, 'public', 'sql-js');

const missing = fileNames.filter((name) => !existsSync(resolve(distDir, name)));
if (missing.length > 0) {
  console.error(`[copy-sqljs-assets] Không tìm thấy: ${missing.join(', ')} trong node_modules/sql.js/dist`);
  console.error('[copy-sqljs-assets] Hãy chạy `npm install` trước.');
  process.exit(1);
}

rmSync(targetDir, { recursive: true, force: true });
mkdirSync(targetDir, { recursive: true });
for (const name of fileNames) copyFileSync(resolve(distDir, name), resolve(targetDir, name));

console.log(`[copy-sqljs-assets] Đã sao chép ${fileNames.length} tệp WASM của sql.js → ${targetDir.replace(root, '.')}`);
