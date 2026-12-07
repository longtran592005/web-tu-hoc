import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Mốc 8b.2d — không có bí mật/khóa API trong client hoặc biến NEXT_PUBLIC_*.
 *
 * Test quét toàn bộ `src` (bỏ qua test) để bắt các mẫu khóa phổ biến và mọi
 * `process.env.*` không phải biến công khai. Đây là hàng rào chống commit nhầm
 * khóa thật; CI thật nên chạy thêm secret scanner chuyên dụng.
 */

const root = process.cwd();
const src = join(root, 'src');

function walk(directory: string, files: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      if (entry === '__tests__' || entry === 'node_modules') continue;
      walk(full, files);
      continue;
    }
    if (!/\.(ts|tsx|js|mjs)$/.test(entry) || /\.test\.(ts|tsx)$/.test(entry)) continue;
    files.push(full);
  }
  return files;
}

const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ['OpenAI key', /sk-[A-Za-z0-9_-]{20,}/],
  ['Google API key', /AIza[0-9A-Za-z_-]{30,}/],
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{30,}/],
  ['Slack token', /xox[baprs]-[A-Za-z0-9-]{10,}/],
  ['Private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['JWT-looking secret', /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
];

describe('quét bí mật/khóa API (Mốc 8b)', () => {
  it('không có khóa API hoặc private key trong mã nguồn', () => {
    const offenders: string[] = [];
    for (const file of walk(src)) {
      const content = readFileSync(file, 'utf8');
      for (const [label, pattern] of SECRET_PATTERNS) {
        if (pattern.test(content)) offenders.push(`${relative(root, file)} → ${label}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('chỉ dùng biến môi trường công khai (NEXT_PUBLIC_*)', () => {
    const offenders: string[] = [];
    for (const file of walk(src)) {
      const content = readFileSync(file, 'utf8');
      for (const match of content.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        const key = match[1];
        if (key === 'NODE_ENV' || key.startsWith('NEXT_PUBLIC_')) continue;
        offenders.push(`${relative(root, file)} → process.env.${key}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('file .env.example chỉ chứa biến công khai và không có giá trị bí mật', () => {
    const content = readFileSync(join(root, '.env.example'), 'utf8');
    const keys = [...content.matchAll(/^([A-Z0-9_]+)=/gm)].map((match) => match[1]);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => !key.startsWith('NEXT_PUBLIC_'))).toEqual([]);
    for (const [, pattern] of SECRET_PATTERNS) {
      expect(content).not.toMatch(pattern);
    }
  });
});
