import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import viMessages from '@/messages/vi.json';
import enMessages from '@/messages/en.json';

/**
 * REQ-4 (7c.2): không còn chuỗi tiếng Việt gõ cứng trong JSX/props của
 * `src/components/features/{admin,teacher}/**`.
 *
 * Test quét AST TSX, bỏ qua:
 * - comment;
 * - chuỗi nằm trong lời gọi `t(...)`/`tUi(...)` (bản dịch);
 * - dữ liệu mock/import.
 *
 * Nó bắt: text node JSX, attribute dạng `name="..."`, và attribute dạng
 * `name={'...'}`. Mọi chuỗi UI mới phải nằm trong `sharedUi` hoặc namespace
 * tương ứng của next-intl.
 */

const ROOT = process.cwd();
const UI_DIRS = [
  path.join(ROOT, 'src/components/features/admin'),
  path.join(ROOT, 'src/components/features/teacher'),
];
const VIETNAMESE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
const EXPECTED_SHARED_UI_KEYS = 341;

interface Violation {
  file: string;
  line: number;
  value: string;
}

function collectFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      files.push(...collectFiles(full));
    } else if (entry.name.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

function hasVietnamese(value: string): boolean {
  return VIETNAMESE.test(value) && value.trim().length > 0;
}

function scanFile(file: string, violations: Violation[]): void {
  const source = readFileSync(file, 'utf8');
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  const add = (node: ts.Node, value: string) => {
    if (!hasVietnamese(value)) return;
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    violations.push({
      file: path.relative(ROOT, file).replace(/\\/g, '/'),
      line: line + 1,
      value: value.replace(/\s+/g, ' ').trim(),
    });
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      add(node, node.text);
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) {
        add(node.initializer, node.initializer.text);
      } else if (
        ts.isJsxExpression(node.initializer) &&
        node.initializer.expression &&
        ts.isStringLiteralLike(node.initializer.expression)
      ) {
        add(node.initializer.expression, node.initializer.expression.text);
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

function leafKeys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    leafKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe('REQ-4: i18n admin/teacher — không còn tiếng Việt gõ cứng trong JSX/props', () => {
  it('quét toàn bộ features/admin và features/teacher, không có vi phạm', () => {
    const violations: Violation[] = [];
    for (const file of UI_DIRS.flatMap(collectFiles)) scanFile(file, violations);

    expect(
      violations,
      `Các chuỗi UI tiếng Việt chưa đi qua t()/tUi():\n${violations
        .map((item) => `${item.file}:${item.line} — ${item.value}`)
        .join('\n')}`,
    ).toEqual([]);
  });

  it(`sharedUi có ${EXPECTED_SHARED_UI_KEYS} khóa mới và vi = en`, () => {
    const viKeys = leafKeys(viMessages.sharedUi).sort();
    const enKeys = leafKeys(enMessages.sharedUi).sort();

    expect(viKeys).toHaveLength(EXPECTED_SHARED_UI_KEYS);
    expect(enKeys).toHaveLength(EXPECTED_SHARED_UI_KEYS);
    expect(viKeys).toEqual(enKeys);

    for (const key of viKeys) {
      const viValue = key.split('.').reduce<unknown>((current, part) => {
        if (current && typeof current === 'object') return (current as Record<string, unknown>)[part];
        return undefined;
      }, viMessages.sharedUi);
      expect(typeof viValue).toBe('string');
      expect(String(viValue).trim().length).toBeGreaterThan(0);
    }
  });
});
