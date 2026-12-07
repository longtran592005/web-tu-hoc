import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { CORE_NAMESPACES, ROUTE_NAMESPACES } from '../route-messages';

interface NestedMessages {
  [key: string]: string | NestedMessages;
}

function getFlattenedKeys(obj: NestedMessages, prefix = ''): Set<string> {
  const keys = new Set<string>();
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.add(fullKey);
    } else if (typeof v === 'object' && v !== null) {
      keys.add(fullKey); // also add prefix as namespace/group
      const sub = getFlattenedKeys(v as NestedMessages, fullKey);
      sub.forEach((sk) => keys.add(sk));
    }
  }
  return keys;
}

function getAllSourceFiles(dir: string, fileList: string[] = []): string[] {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      if (
        !file.includes('node_modules') &&
        !file.includes('.next') &&
        !file.includes('__tests__') &&
        file !== 'tests'
      ) {
        getAllSourceFiles(fullPath, fileList);
      }
    } else if (
      (file.endsWith('.ts') || file.endsWith('.tsx')) &&
      !file.endsWith('.test.ts') &&
      !file.endsWith('.test.tsx') &&
      !file.endsWith('.spec.ts') &&
      !file.endsWith('.d.ts')
    ) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

describe('i18n static audit & route namespace coverage', () => {
  const rootDir = path.resolve(__dirname, '../../..');
  const viPath = path.join(rootDir, 'src/messages/vi.json');
  const enPath = path.join(rootDir, 'src/messages/en.json');

  const viMessages: NestedMessages = JSON.parse(fs.readFileSync(viPath, 'utf8'));
  const enMessages: NestedMessages = JSON.parse(fs.readFileSync(enPath, 'utf8'));

  const viKeys = getFlattenedKeys(viMessages);
  const enKeys = getFlattenedKeys(enMessages);

  it('tất cả các namespace dùng trong ROUTE_NAMESPACES và CORE_NAMESPACES phải tồn tại trong cả vi.json và en.json', () => {
    const allNamespaces = new Set<string>([
      ...CORE_NAMESPACES,
      ...Object.values(ROUTE_NAMESPACES).flat(),
    ]);

    const missingInVi: string[] = [];
    const missingInEn: string[] = [];

    for (const ns of allNamespaces) {
      if (!(ns in viMessages)) missingInVi.push(ns);
      if (!(ns in enMessages)) missingInEn.push(ns);
    }

    expect(missingInVi, `Namespace thiếu trong vi.json: ${missingInVi.join(', ')}`).toEqual([]);
    expect(missingInEn, `Namespace thiếu trong en.json: ${missingInEn.join(', ')}`).toEqual([]);
  });

  it('quét source code src/: mọi useTranslations("ns") phải trỏ tới namespace hợp lệ trong vi/en', () => {
    const srcDir = path.join(rootDir, 'src');
    const sourceFiles = getAllSourceFiles(srcDir);

    const useTransRegex = /useTranslations\(\s*['"]([^'"]+)['"]\s*\)/g;
    const invalidNamespaces: { file: string; namespace: string }[] = [];

    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = useTransRegex.exec(content)) !== null) {
        const ns = match[1];
        // Allow nested lookup like 'admin.ai'
        const parts = ns.split('.');
        let curVi: unknown = viMessages;
        let curEn: unknown = enMessages;
        let valid = true;
        for (const p of parts) {
          if (curVi && typeof curVi === 'object' && p in curVi) {
            curVi = (curVi as Record<string, unknown>)[p];
          } else {
            valid = false;
            break;
          }
          if (curEn && typeof curEn === 'object' && p in curEn) {
            curEn = (curEn as Record<string, unknown>)[p];
          } else {
            valid = false;
            break;
          }
        }
        if (!valid) {
          invalidNamespaces.push({
            file: path.relative(rootDir, file),
            namespace: ns,
          });
        }
      }
    }

    expect(
      invalidNamespaces,
      `Có useTranslations dùng namespace không tồn tại:\n${invalidNamespaces.map((x) => `${x.file}: ${x.namespace}`).join('\n')}`,
    ).toEqual([]);
  });

  it('các nhóm tuyến cơ bản (dashboard, library, video, stats, advisor, forum, flashcards, quiz) nạp đủ namespace theo route', () => {
    const requiredByRoute: Record<string, string[]> = {
      dashboard: ['dashboard'],
      library: ['library', 'documents', 'video', 'bookmarks'],
      video: ['video', 'documents', 'notes', 'bookmarks'],
      stats: ['stats'],
      advisor: ['advisor'],
      forum: ['forum'],
      flashcards: ['flashcards', 'study'],
      quiz: ['quiz', 'study'],
    };

    for (const [route, expectedNsList] of Object.entries(requiredByRoute)) {
      const loaded = new Set<string>([
        ...CORE_NAMESPACES,
        ...(ROUTE_NAMESPACES[route] ?? []),
      ]);

      for (const expected of expectedNsList) {
        expect(
          loaded.has(expected),
          `Tuyến /${route} chưa nạp namespace '${expected}' trong route-messages.ts`,
        ).toBe(true);
      }
    }
  });

  it('các khóa phụ trợ từng gây lỗi IntlError (library.level, library.difficulty, video.bookmarks) phải có mặt đầy đủ', () => {
    const criticalKeys = [
      'library.difficulty.beginner',
      'library.difficulty.intermediate',
      'library.difficulty.advanced',
      'library.difficulty.none',
      'library.difficulty.undefined',
      'library.level.beginner',
      'library.level.intermediate',
      'library.level.advanced',
      'library.level.none',
      'library.level.undefined',
      'library.processing',
      'video.bookmarks',
    ];

    for (const key of criticalKeys) {
      expect(viKeys.has(key), `Thiếu khóa '${key}' trong vi.json`).toBe(true);
      expect(enKeys.has(key), `Thiếu khóa '${key}' trong en.json`).toBe(true);
    }
  });
});
