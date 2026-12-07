/**
 * Bổ sung khoá i18n còn thiếu cho khối code trong "Nội dung bài giảng".
 *
 * Chạy: node scripts/add-m2-i18n-code-block.mjs
 * Script idempotent: chạy lại nhiều lần vẫn cho kết quả như nhau.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const targets = [
  {
    path: resolve(here, '../src/messages/vi.json'),
    patch: {
      lectureNotes: {
        code: {
          copy: 'Sao chép',
          copied: 'Đã sao chép',
          openInPractice: 'Mở trong trình luyện code',
          openInPracticeHint:
            'Mở đoạn code này trong trình luyện code để chạy thử và nộp bài. Không tốn lượt AI.',
        },
      },
    },
  },
  {
    path: resolve(here, '../src/messages/en.json'),
    patch: {
      lectureNotes: {
        code: {
          copy: 'Copy',
          copied: 'Copied',
          openInPractice: 'Open in code playground',
          openInPracticeHint:
            'Open this snippet in the code playground to run and submit it. Uses no AI credit.',
        },
      },
    },
  },
];

function merge(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = merge(target[key] && typeof target[key] === 'object' ? target[key] : {}, value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

for (const target of targets) {
  const messages = JSON.parse(readFileSync(target.path, 'utf8'));
  merge(messages, target.patch);
  writeFileSync(target.path, `${JSON.stringify(messages, null, 2)}\n`, 'utf8');
  console.log(`Đã cập nhật ${target.path}`);
}
