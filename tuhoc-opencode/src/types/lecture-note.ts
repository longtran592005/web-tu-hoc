import type { ID, ISODateString } from './common';
import type { DocumentAuthor } from './document';

/**
 * Bổ sung B — "Nội dung bài giảng" nằm dưới trình xem video/PDF.
 *
 * Nội dung được lưu dưới dạng **mảng block JSON có version** để:
 * - giảng viên soạn/sửa tại chỗ, tự lưu nháp rồi Xuất bản;
 * - khôi phục được phiên bản cũ (lịch sử phiên bản);
 * - sinh viên chỉ đọc, và tuyệt đối **không tốn lượt AI**.
 */

export type LectureNoteBlockType = 'markdown' | 'code' | 'image' | 'table' | 'callout';

/** Ngôn ngữ được hỗ trợ cho block code (đúng đặc tả mốc 2) */
export type LectureNoteLanguage = 'c' | 'cpp' | 'java' | 'python' | 'sql' | 'javascript';

export type LectureNoteCalloutTone = 'note' | 'warning' | 'tip';

export type LectureNoteStatus = 'draft' | 'published';

interface LectureNoteBlockBase {
  id: ID;
  type: LectureNoteBlockType;
  /** Mốc thời gian (giây) gắn với block; bấm để nhảy tới đúng vị trí video */
  videoTimestamp?: number | null;
}

export interface LectureNoteMarkdownBlock extends LectureNoteBlockBase {
  type: 'markdown';
  markdown: string;
}

export interface LectureNoteCodeBlock extends LectureNoteBlockBase {
  type: 'code';
  language: LectureNoteLanguage;
  code: string;
  /** Nhãn tên file hiển thị phía trên khung code, ví dụ `linked_list.c` */
  fileName?: string;
  /** Các dòng cần làm nổi bật (bắt đầu từ 1) */
  highlightLines?: number[];
  /** Cho phép chuyển sang trình luyện code (mốc 5) */
  runnable?: boolean;
}

export interface LectureNoteImageBlock extends LectureNoteBlockBase {
  type: 'image';
  url: string;
  caption?: string;
}

export interface LectureNoteTableBlock extends LectureNoteBlockBase {
  type: 'table';
  headers: string[];
  rows: string[][];
  caption?: string;
}

export interface LectureNoteCalloutBlock extends LectureNoteBlockBase {
  type: 'callout';
  tone: LectureNoteCalloutTone;
  title?: string;
  markdown: string;
}

export type LectureNoteBlock =
  | LectureNoteMarkdownBlock
  | LectureNoteCodeBlock
  | LectureNoteImageBlock
  | LectureNoteTableBlock
  | LectureNoteCalloutBlock;

/** Tài liệu bài giảng đầy đủ (kèm bản nháp nếu người soạn chưa xuất bản) */
export interface LectureNoteDocument {
  documentId: ID;
  /** Tăng mỗi lần Xuất bản */
  version: number;
  status: LectureNoteStatus;
  blocks: LectureNoteBlock[];
  updatedAt: ISODateString;
  updatedBy: DocumentAuthor;
  /** Bản nháp chưa xuất bản (chỉ người soạn thấy) */
  draft?: {
    blocks: LectureNoteBlock[];
    savedAt: ISODateString;
    savedBy: DocumentAuthor;
  };
  /** Số lượt sửa kể từ lần xuất bản gần nhất */
  pendingChanges: number;
}

/** Một phiên bản đã xuất bản, dùng cho lịch sử có thể khôi phục */
export interface LectureNoteVersion {
  id: ID;
  documentId: ID;
  version: number;
  blocks: LectureNoteBlock[];
  note: string;
  createdAt: ISODateString;
  createdBy: DocumentAuthor;
  isCurrent: boolean;
}

/** Payload lưu nháp / xuất bản */
export interface SaveLectureNotesPayload {
  blocks: LectureNoteBlock[];
  /** Ghi chú mô tả thay đổi, hiển thị trong lịch sử phiên bản */
  note?: string;
}

export interface PublishLectureNotesPayload {
  blocks?: LectureNoteBlock[];
  note?: string;
}

/** Kết quả tìm kiếm bên trong tài liệu (mục lục + trích xuất văn bản) */
export interface DocumentSearchHit {
  id: ID;
  documentId: ID;
  pageNumber: number;
  snippet: string;
  /** Đoạn khớp có nằm trong mục lục không */
  fromOutline: boolean;
  score: number;
}

/** Kết quả ghi nhận tiến độ đọc PDF */
export interface ReadingProgressResult {
  resourceId: ID;
  userId: ID;
  page: number;
  pageCount: number;
  coveragePercent: number;
  updatedAt: ISODateString;
}
