import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Đối chiếu hợp đồng HTTP ↔ tài liệu (Mốc 8b).
 *
 * Quét **mọi** lời gọi `http.get/post/put/patch/delete` trong 28 `*.service.ts`,
 * chuẩn hoá tham số động (`${documentId}`, `:id`, `{id}`) rồi khẳng định mỗi cặp
 * `METHOD + path` đều có một dòng trong `docs/API_CONTRACT.md`.
 *
 * Test cố ý đọc mã nguồn thay vì chạy service: nó bắt được cả endpoint chưa từng
 * được gọi trong test và không cần backend/mock.
 */

const root = process.cwd();

function normalizePath(path: string): string {
  return (
    path
      .replace(/\$\{[^}]+\}/g, ':id')
      .replace(/\{[^}]+\}/g, ':id')
      .replace(/:[A-Za-z0-9_]+/g, ':id')
      .replace(/\?.*$/, '')
      .replace(/\/+$/, '') || '/'
  );
}

function scanServiceCalls(): Array<{ file: string; method: string; path: string; raw: string }> {
  const serviceDir = join(root, 'src/services');
  const files = readdirSync(serviceDir)
    .filter((file) => file.endsWith('.service.ts'))
    .sort();

  const calls: Array<{ file: string; method: string; path: string; raw: string }> = [];
  for (const file of files) {
    const source = readFileSync(join(serviceDir, file), 'utf8');
    const pattern = /http\.(get|post|put|patch|delete)\s*(?:<[^;]*?>)?\s*\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source))) {
      const raw = match[2].slice(1, -1);
      calls.push({
        file,
        method: match[1].toUpperCase(),
        path: normalizePath(raw),
        raw,
      });
    }
  }
  return calls;
}

function scanDocumentedEndpoints(): Set<string> {
  const document = readFileSync(join(root, 'docs/API_CONTRACT.md'), 'utf8');
  const documented = new Set<string>();
  for (const line of document.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`?[^|`]+`?\s*\|\s*`(GET|POST|PUT|PATCH|DELETE)`\s*\|\s*`([^`]+)`/);
    if (match) documented.add(`${match[1]} ${normalizePath(match[2])}`);
  }
  return documented;
}

describe('hợp đồng đường dẫn HTTP ↔ docs/API_CONTRACT.md', () => {
  it('mọi endpoint mà httpXxxService gọi đều có dòng trong tài liệu', () => {
    const calls = scanServiceCalls();
    const documented = scanDocumentedEndpoints();
    const unique = [...new Map(calls.map((call) => [`${call.method} ${call.path}`, call])).values()];

    const missing = unique
      .filter((call) => !documented.has(`${call.method} ${call.path}`))
      .map((call) => `${call.file}: ${call.method} ${call.path} (nguồn: ${call.raw})`);

    expect(calls.length).toBeGreaterThan(0);
    expect(unique.length).toBeGreaterThan(0);
    expect(missing, `Endpoint chưa có trong docs/API_CONTRACT.md:\n${missing.join('\n')}`).toEqual([]);
  });
});
