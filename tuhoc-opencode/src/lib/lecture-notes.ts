import { createId } from './id';
import type {
  LectureNoteBlock,
  LectureNoteBlockType,
  LectureNoteCalloutTone,
  LectureNoteLanguage,
  LectureNoteTableBlock,
} from '@/types';

/**
 * Tiện ích cho "Nội dung bài giảng" (Bổ sung B).
 *
 * Block được lưu dưới dạng JSON nên mọi thao tác ở đây đều là hàm thuần: tạo
 * block mới, đổi thứ tự (kéo-thả), chuẩn hoá dữ liệu trước khi lưu.
 */

export const LECTURE_NOTE_LANGUAGE_OPTIONS: Array<{ value: LectureNoteLanguage; label: string }> = [
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'java', label: 'Java' },
  { value: 'python', label: 'Python' },
  { value: 'sql', label: 'SQL' },
  { value: 'javascript', label: 'JavaScript' },
];

/** Ánh xạ ngôn ngữ sang định danh của highlight.js */
export const HIGHLIGHT_LANGUAGE: Record<LectureNoteLanguage, string> = {
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  python: 'python',
  sql: 'sql',
  javascript: 'javascript',
};

/** Ánh xạ ngôn ngữ sang định danh Monaco (dùng ở mốc 5) */
export const MONACO_LANGUAGE: Record<LectureNoteLanguage, string> = {
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  python: 'python',
  sql: 'sql',
  javascript: 'javascript',
};

export const LECTURE_NOTE_CALLOUT_TONES: LectureNoteCalloutTone[] = ['note', 'warning', 'tip'];

export const LECTURE_NOTE_BLOCK_TYPES: LectureNoteBlockType[] = ['markdown', 'code', 'image', 'table', 'callout'];

/** Block mặc định khi người soạn bấm "Thêm block" */
export function createLectureNoteBlock(type: LectureNoteBlockType): LectureNoteBlock {
  const id = createId('blk');
  switch (type) {
    case 'markdown':
      return {
        id,
        type: 'markdown',
        videoTimestamp: null,
        markdown: '## Ý chính\n\nViết nội dung bài giảng ở đây (hỗ trợ **Markdown**, công thức $O(n\\log n)$).',
      };
    case 'code':
      return {
        id,
        type: 'code',
        videoTimestamp: null,
        language: 'c',
        fileName: 'vi_du.c',
        highlightLines: [],
        runnable: true,
        code: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello ALH\\n");\n    return 0;\n}',
      };
    case 'image':
      return {
        id,
        type: 'image',
        videoTimestamp: null,
        url: 'https://picsum.photos/seed/alh-lecture/960/540',
        caption: 'Minh hoạ',
      };
    case 'table':
      return {
        id,
        type: 'table',
        videoTimestamp: null,
        caption: 'Bảng so sánh',
        headers: ['Cấu trúc', 'Truy cập', 'Chèn đầu'],
        rows: [
          ['Mảng động', 'O(1)', 'O(n)'],
          ['Danh sách liên kết', 'O(n)', 'O(1)'],
        ],
      };
    case 'callout':
    default:
      return {
        id,
        type: 'callout',
        videoTimestamp: null,
        tone: 'note',
        title: 'Lưu ý',
        markdown: 'Nội dung cần ghi nhớ.',
      };
  }
}

/** Đổi thứ tự block (dùng cho kéo-thả dnd-kit) */
export function moveLectureNoteBlock(blocks: LectureNoteBlock[], from: number, to: number): LectureNoteBlock[] {
  if (from === to || from < 0 || to < 0 || from >= blocks.length || to >= blocks.length) return blocks;
  const next = [...blocks];
  const [moved] = next.splice(from, 1);
  if (!moved) return blocks;
  next.splice(to, 0, moved);
  return next;
}

export function updateLectureNoteBlock(
  blocks: LectureNoteBlock[],
  id: string,
  patch: Partial<LectureNoteBlock>,
): LectureNoteBlock[] {
  return blocks.map((block) => (block.id === id ? ({ ...block, ...patch } as LectureNoteBlock) : block));
}

export function removeLectureNoteBlock(blocks: LectureNoteBlock[], id: string): LectureNoteBlock[] {
  return blocks.filter((block) => block.id !== id);
}

/** Chuẩn hoá bảng: bỏ cột rỗng, cân đối số ô mỗi hàng */
export function normalizeTableRows(block: LectureNoteTableBlock): LectureNoteTableBlock {
  const width = block.headers.length;
  const rows = block.rows.map((row) => {
    const next = [...row];
    while (next.length < width) next.push('');
    return next.slice(0, width);
  });
  return { ...block, rows };
}

/** Kiểm tra một block có nội dung thật sự (tránh lưu block rỗng) */
export function isLectureNoteBlockEmpty(block: LectureNoteBlock): boolean {
  switch (block.type) {
    case 'markdown':
      return block.markdown.trim().length === 0;
    case 'code':
      return block.code.trim().length === 0;
    case 'image':
      return block.url.trim().length === 0;
    case 'callout':
      return block.markdown.trim().length === 0;
    case 'table':
      return block.headers.length === 0 || block.rows.length === 0;
    default:
      return false;
  }
}

/** Nhãn ngắn của block để hiển thị trong danh sách kéo-thả */
export function lectureNoteBlockLabel(block: LectureNoteBlock): string {
  switch (block.type) {
    case 'markdown':
      return block.markdown.split('\n')[0]?.replace(/^#+\s*/, '').slice(0, 60) || 'Đoạn văn';
    case 'code':
      return block.fileName ? `${block.fileName} · ${block.language}` : `Code ${block.language}`;
    case 'image':
      return block.caption || 'Hình ảnh';
    case 'table':
      return block.caption || `${block.rows.length} hàng`;
    case 'callout':
      return block.title || (block.tone === 'warning' ? 'Cảnh báo' : block.tone === 'tip' ? 'Mẹo' : 'Lưu ý');
    default:
      return 'Block';
  }
}

/** Chuẩn hoá toàn bộ mảng block trước khi lưu/xuất bản */
export function sanitizeLectureNoteBlocks(blocks: LectureNoteBlock[]): LectureNoteBlock[] {
  return blocks
    .filter((block) => !isLectureNoteBlockEmpty(block))
    .map((block) => (block.type === 'table' ? normalizeTableRows(block) : block));
}

/** Thống kê nhanh cho tiêu đề khu vực nội dung bài giảng */
export function summarizeLectureNoteBlocks(blocks: LectureNoteBlock[]) {
  return {
    total: blocks.length,
    code: blocks.filter((block) => block.type === 'code').length,
    withTimestamp: blocks.filter((block) => typeof block.videoTimestamp === 'number' && block.videoTimestamp !== null).length,
  };
}
