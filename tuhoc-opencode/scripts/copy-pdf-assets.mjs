/**
 * Sao chép tài nguyên của pdf.js vào /public để trình đọc PDF chạy hoàn toàn offline.
 *
 * Cần thiết vì:
 * - `pdf.worker.min.mjs` phải được phục vụ qua HTTP (không bundle vào JS);
 * - `standard_fonts` cần cho các PDF dùng font chuẩn (Helvetica, Courier…) không
 *   nhúng font, nếu thiếu thì chữ sẽ không hiển thị;
 * - `cmaps` cần cho PDF tiếng Việt/CJK dùng bảng mã rời.
 *
 * QUAN TRỌNG: phiên bản worker **phải khớp** với bản pdf.js mà `react-pdf` dùng,
 * nếu không pdf.js sẽ báo:
 *   `The API version "x.y.z" does not match the Worker version "a.b.c".`
 * Vì vậy script tự đọc phiên bản `pdfjs-dist` mà `react-pdf` yêu cầu rồi chọn
 * đúng thư mục (ưu tiên bản nằm trong `node_modules/react-pdf/node_modules`).
 *
 * Chạy tự động qua `npm run prebuild` hoặc thủ công: node scripts/copy-pdf-assets.mjs
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const publicDir = resolve(root, 'public/pdfjs');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Phiên bản pdfjs-dist mà react-pdf yêu cầu (nguồn chân lý) */
function requiredPdfjsVersion() {
  const reactPdfPath = resolve(root, 'node_modules/react-pdf/package.json');
  if (!existsSync(reactPdfPath)) return null;
  const reactPdf = readJson(reactPdfPath);
  return reactPdf.dependencies?.['pdfjs-dist'] ?? null;
}

/** Các vị trí có thể chứa pdfjs-dist, theo thứ tự ưu tiên */
const CANDIDATES = [
  resolve(root, 'node_modules/react-pdf/node_modules/pdfjs-dist'),
  resolve(root, 'node_modules/pdfjs-dist'),
];

const required = requiredPdfjsVersion();
const found = CANDIDATES.map((path) => ({ path, version: existsSync(resolve(path, 'package.json')) ? readJson(resolve(path, 'package.json')).version : null })).filter(
  (candidate) => candidate.version,
);

if (found.length === 0) {
  console.error('Không tìm thấy node_modules/pdfjs-dist — hãy chạy npm install trước.');
  process.exit(1);
}

// Ưu tiên bản có phiên bản trùng với yêu cầu của react-pdf
const chosen = found.find((candidate) => candidate.version === required) ?? found.find((candidate) => candidate.version === required?.replace(/^[\^~]/, '')) ?? found[0];

if (required && chosen.version !== required) {
  console.warn(
    `⚠️  pdfjs-dist trong node_modules là ${chosen.version} nhưng react-pdf cần ${required}.\n` +
      '    Worker sẽ không khớp API và trình đọc PDF sẽ lỗi. Hãy chạy `npm install` để cài đúng phiên bản.',
  );
}

if (!existsSync(resolve(chosen.path, 'build/pdf.worker.min.mjs'))) {
  console.error(`Không tìm thấy build/pdf.worker.min.mjs trong ${chosen.path}`);
  process.exit(1);
}

rmSync(publicDir, { recursive: true, force: true });
mkdirSync(publicDir, { recursive: true });

cpSync(resolve(chosen.path, 'build/pdf.worker.min.mjs'), resolve(publicDir, 'pdf.worker.min.mjs'));
cpSync(resolve(chosen.path, 'standard_fonts'), resolve(publicDir, 'standard_fonts'), { recursive: true });
if (existsSync(resolve(chosen.path, 'cmaps'))) {
  cpSync(resolve(chosen.path, 'cmaps'), resolve(publicDir, 'cmaps'), { recursive: true });
}

console.log(`Đã sao chép pdf.js worker ${chosen.version} + standard_fonts + cmaps vào public/pdfjs`);
