import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Kiểm thử **"mở mọi hộp thoại xác nhận của ứng dụng"**.
 *
 * Hộp thoại xác nhận là thành phần dễ vỡ nhất: ở mốc 4, một lần truyền **chuỗi** vào
 * `AlertDialogDescription asChild` đã làm vỡ hộp thoại. Thay vì phải mở thủ công từng hộp thoại
 * trong từng luồng (kiểm thử đầu-cuối rất mong manh), bài test này **quét tĩnh toàn bộ** thẻ
 * `<ConfirmDialog … />` trong `src/` và kiểm tra:
 *
 * 1. mỗi hộp thoại đều có `title` và `onConfirm` (không hộp nào quên nút xác nhận/hành động);
 * 2. `description` không bao giờ là **mảng** hay **đối tượng** — Radix Slot chỉ nhận chuỗi hoặc
 *    một phần tử React;
 * 3. số lượng hộp thoại phải khớp con số đã ghi ⇒ **thêm hộp thoại mới bắt buộc phải cập nhật
 *    test này**, buộc tác giả tự mở và kiểm chúng hoạt động.
 *
 * Phần **hành vi** (mở được với cả hai dạng `description`, khoá nút khi đang xử lý) nằm ở
 * `src/components/features/code/__tests__/code-ui.test.tsx`.
 */

const SRC_DIR = path.resolve(process.cwd(), 'src');
/** Cập nhật số này mỗi khi thêm/xoá một hộp thoại xác nhận trong `src/`. */
const EXPECTED_DIALOGS = 42;

interface DialogUsage {
  file: string;
  line: number;
  tag: string;
}

/**
 * Đọc nguyên văn một thẻ `<ConfirmDialog … />` bắt đầu tại `start`.
 * Đếm cấp ngoặc để không bị nhầm `/>` của một phần tử React nằm trong `description`.
 */
function readTag(source: string, start: number): string {
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    else if (depth === 0 && char === '/' && source[index + 1] === '>') {
      return source.slice(start, index + 2);
    } else if (depth === 0 && char === '>') {
      return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

/** Lấy giá trị bên trong `name={ … }`; trả `null` nếu thuộc tính không dùng dạng biểu thức. */
function expressionAttribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\b${name}=\\{`).exec(tag);
  if (!match) return null;
  const start = match.index + match[0].length;
  let depth = 1;
  for (let index = start; index < tag.length; index += 1) {
    const char = tag[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return tag.slice(start, index);
    }
  }
  return null;
}

/** Quét mọi thẻ `<ConfirmDialog … />` trong `src/` (bỏ qua thư mục kiểm thử). */
function collectDialogs(dir: string): DialogUsage[] {
  const usages: DialogUsage[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      usages.push(...collectDialogs(full));
      continue;
    }
    if (!entry.name.endsWith('.tsx')) continue;
    const source = readFileSync(full, 'utf8');
    const needle = '<ConfirmDialog';
    let cursor = source.indexOf(needle);
    while (cursor !== -1) {
      const tag = readTag(source, cursor);
      const line = source.slice(0, cursor).split('\n').length;
      usages.push({ file: full.replace(/\\/g, '/'), line, tag });
      cursor = source.indexOf(needle, cursor + tag.length);
    }
  }
  return usages;
}

const dialogs = collectDialogs(SRC_DIR);

describe('ConfirmDialog · mọi hộp thoại xác nhận trong ứng dụng', () => {
  it('quét được đúng số hộp thoại đã ghi (thêm hộp thoại ⇒ phải cập nhật test)', () => {
    expect(
      dialogs.length,
      `Tìm thấy ${dialogs.length} hộp thoại, kỳ vọng ${EXPECTED_DIALOGS}. ` +
        'Hãy cập nhật EXPECTED_DIALOGS và tự mở hộp thoại mới để chắc chắn nó hoạt động.',
    ).toBe(EXPECTED_DIALOGS);
  });

  it('mỗi hộp thoại đều có tiêu đề và hành động xác nhận', () => {
    for (const usage of dialogs) {
      const where = `${usage.file}:${usage.line}`;
      expect(usage.tag, `${where} thiếu title`).toContain('title=');
      expect(usage.tag, `${where} thiếu onConfirm`).toContain('onConfirm=');
    }
  });

  it('mô tả không bao giờ là mảng hay đối tượng (tránh lỗi Radix Slot)', () => {
    for (const usage of dialogs) {
      const value = expressionAttribute(usage.tag, 'description');
      if (value === null) continue;
      const head = value.trimStart();
      expect(
        head.startsWith('[') || head.startsWith('{'),
        `${usage.file}:${usage.line} truyền mô tả dạng mảng/đối tượng vào ConfirmDialog`,
      ).toBe(false);
    }
  });

  it('bao phủ các hộp thoại mốc 5 (gợi ý, AI giải thích lỗi, nộp tự luận, chốt điểm)', () => {
    const files = dialogs.map((usage) => usage.file);
    expect(files.some((file) => file.includes('code/hint-panel'))).toBe(true);
    expect(files.some((file) => file.includes('code/ai-explain-panel'))).toBe(true);
    expect(files.some((file) => file.includes('essays/essay-composer'))).toBe(true);
    expect(files.some((file) => file.includes('essays/essay-detail-view'))).toBe(true);
  });
});
