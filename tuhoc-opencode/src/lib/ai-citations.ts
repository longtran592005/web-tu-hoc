import { formatTimecode } from './format';
import type { AiAnswerOrigin, AiCitation } from '@/types';

/**
 * Bộ phân tích & hiển thị trích dẫn nguồn (mốc 3, mục 4).
 *
 * Quy ước: trong câu trả lời, trích dẫn được viết dạng `[1]`, `[2]`… khớp với
 * thứ tự trong mảng `AiCitation` của tin nhắn. Bộ này chuyển `[n]` thành chip
 * bấm được (deep link tới đúng trang PDF hoặc đúng giây video) và phát hiện
 * trích dẫn trỏ tới nguồn không còn tồn tại.
 */

/** Ký hiệu trích dẫn trong Markdown, ví dụ `[2]` */
const CITATION_PATTERN = /\[(\d{1,2})\]/g;

/** Trích xuất danh sách chỉ số trích dẫn xuất hiện trong câu trả lời */
export function extractCitationIndexes(markdown: string): number[] {
  const found = new Set<number>();
  const matches = markdown.matchAll(CITATION_PATTERN);
  for (const match of matches) {
    const index = Number(match[1]);
    if (Number.isFinite(index) && index > 0) found.add(index);
  }
  return [...found].sort((a, b) => a - b);
}

export interface CitationRef {
  /** Chỉ số 1-based như trong văn bản */
  index: number;
  citation?: AiCitation;
  /** Trích dẫn có mở được không (còn tài liệu/video tương ứng) */
  available: boolean;
}

/**
 * Ghép chỉ số trích dẫn trong văn bản với mảng `AiCitation`.
 * Trích dẫn ngoài phạm vi mảng ⇔ nguồn không còn khả dụng.
 */
export function resolveCitationRefs(markdown: string, citations: AiCitation[] = []): CitationRef[] {
  return extractCitationIndexes(markdown).map((index) => {
    const citation = citations[index - 1];
    if (!citation) return { index, available: false };
    const available = citation.kind === 'document' || citation.kind === 'video' ? Boolean(citation.documentId) : true;
    return { index, citation, available };
  });
}

/** Trích dẫn có "mở được" hay không (nguồn không còn khả dụng thì không) */
export function citationIsAvailable(citation: AiCitation): boolean {
  if (citation.kind === 'document' || citation.kind === 'video') return Boolean(citation.documentId);
  /* Mốc 6.1: trích dẫn diễn đàn cần id bài gốc (/forum/[threadId]) để mở được. */
  if (citation.kind === 'forum') return Boolean(citation.threadId);
  return true;
}

/**
 * Câu trả lời có nguồn từ tài liệu BẮT BUỘC phải kèm trích dẫn hợp lệ.
 * Vi phạm quy tắc này là lỗi hiển thị (mục 4).
 */
export function hasValidCitation(markdown: string, citations: AiCitation[] = []): boolean {
  const refs = resolveCitationRefs(markdown, citations);
  return refs.some((ref) => ref.citation && citationIsAvailable(ref.citation));
}

/** Nguồn cần bắt buộc trích dẫn (trả lời dựa trên học liệu) */
export function requiresCitation(origin?: AiAnswerOrigin): boolean {
  return origin === 'document-small-model' || origin === 'strong-model';
}

/** Câu trả lời dựa trên tài liệu nhưng thiếu trích dẫn ⇒ coi như lỗi */
export function isCitationRuleViolated(markdown: string, citations: AiCitation[] | undefined, origin?: AiAnswerOrigin): boolean {
  return requiresCitation(origin) && !hasValidCitation(markdown, citations ?? []);
}

/**
 * Chuyển `[n]` thành link neo `[n](#cite-n)` để renderer vẽ chip bấm được.
 * Không đụng tới các link Markdown đã có sẵn (theo sau là dấu ngoặc đơn).
 */
export function linkifyCitations(markdown: string): string {
  return markdown.replace(/\[(\d{1,2})\](?!\()/g, (_match, index: string) => `[${index}](#cite-${index})`);
}

/** Nhãn ngắn gọn của một trích dẫn: "Giáo trình CTDL, trang 45" / "Video Bài 3, 12:30" */
export function citationLabel(citation: AiCitation): string {
  if (!citation) return '';
  const sub = typeof citation.subtitle === 'string' ? citation.subtitle.trim() : '';
  const title = typeof citation.title === 'string' ? citation.title.trim() : '';
  const base = sub || title || 'Tài liệu học tập';
  if (citation.kind === 'video' && citation.timeSeconds !== undefined) {
    return `${base}, ${formatTimecode(citation.timeSeconds)}`;
  }
  if (citation.pageNumber !== undefined) {
    return `${base}, trang ${citation.pageNumber}`;
  }
  return base;
}

/** Dòng phụ mô tả nguồn (loại nguồn + vị trí) */
export function citationKindLabel(citation: AiCitation): string {
  switch (citation.kind) {
    case 'document':
      return 'Tài liệu';
    case 'video':
      return 'Video';
    case 'forum':
      return 'Diễn đàn';
    case 'faq':
      return 'FAQ';
    default:
      return 'Nguồn web';
  }
}

/**
 * Deep link tới đúng vị trí của nguồn.
 * PDF/slide → `/documents/[id]?page=N`, video → `/video/[id]?t=giây`.
 * Trả về chuỗi rỗng nếu nguồn không còn khả dụng.
 */
export function citationHref(citation: AiCitation): string {
  if (!citationIsAvailable(citation)) return '';
  if (citation.kind === 'document') {
    return citation.pageNumber !== undefined
      ? `/documents/${citation.documentId}?page=${citation.pageNumber}`
      : `/documents/${citation.documentId}`;
  }
  if (citation.kind === 'video') {
    return citation.timeSeconds !== undefined
      ? `/video/${citation.documentId}?t=${Math.max(0, Math.floor(citation.timeSeconds))}`
      : `/video/${citation.documentId}`;
  }
  /* Mốc 6.1: nguồn "Từ diễn đàn" mở đúng bài gốc thay vì không bấm được. */
  if (citation.kind === 'forum' && citation.threadId) {
    return `/forum/${citation.threadId}`;
  }
  return '';
}

/** Đoạn trích ngắn để hiển thị trong thẻ nguồn / panel nguồn */
export function citationSnippet(citation: AiCitation, maxLength = 200): string {
  const text = citation.snippet.trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}
