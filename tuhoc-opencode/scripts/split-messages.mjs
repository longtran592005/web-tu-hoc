import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Sinh các tệp messages theo tuyến cho client.
 *
 * - `public/messages/<locale>/<route>.json` chỉ chứa namespace riêng của tuyến.
 * - `public/messages/<locale>/full.json` là bản đầy đủ cho tuyến không xác định.
 *
 * Layout server vẫn lọc messages cho lần tải đầu. Khi điều hướng client,
 * `RouteMessagesBoundary` tải đúng một tệp nhỏ thay vì toàn bộ vi/en.
 */

const root = process.cwd();
const tmpDir = path.join(root, '.next', 'split-messages');
const tmpFile = path.join(tmpDir, 'route-messages.mjs');
await mkdir(tmpDir, { recursive: true });
await build({
  entryPoints: [path.join(root, 'src/i18n/route-messages.ts')],
  outfile: tmpFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  alias: { '@': path.join(root, 'src') },
  logLevel: 'silent',
});

const { CORE_NAMESPACES, ROUTE_NAMESPACES } = await import(
  `${pathToFileURL(tmpFile).href}?t=${Date.now()}`
);

const locales = ['vi', 'en'];
const outRoot = path.join(root, 'public', 'messages');

for (const locale of locales) {
  const messages = JSON.parse(await readFile(path.join(root, 'src', 'messages', `${locale}.json`), 'utf8'));
  const localeDir = path.join(outRoot, locale);
  await mkdir(localeDir, { recursive: true });

  for (const [routeKey, namespaces] of Object.entries(ROUTE_NAMESPACES)) {
    const keep = new Set(namespaces);
    const routeMessages = {};
    for (const key of Object.keys(messages)) {
      if (keep.has(key)) routeMessages[key] = messages[key];
    }
    await writeFile(path.join(localeDir, `${routeKey}.json`), `${JSON.stringify(routeMessages)}\n`, 'utf8');
  }

  await writeFile(path.join(localeDir, 'full.json'), `${JSON.stringify(messages)}\n`, 'utf8');
}

await rm(tmpDir, { recursive: true, force: true });
console.log(
  `Đã sinh messages cho ${locales.length} ngôn ngữ × ${Object.keys(ROUTE_NAMESPACES).length} tuyến (+ full.json); core dùng ${CORE_NAMESPACES.length} namespace.`,
);
