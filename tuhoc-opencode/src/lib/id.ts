/**
 * Sinh ID duy nhất phía client.
 * Dùng crypto.randomUUID khi có, nếu không thì fallback ngẫu nhiên.
 */
export function createId(prefix = 'id'): string {
  const globalCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (globalCrypto && typeof globalCrypto.randomUUID === 'function') {
    return `${prefix}_${globalCrypto.randomUUID()}`;
  }
  const random = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}_${time}${random}`;
}

/** Mã phiên học, ví dụ SES_20260314_8F3A */
export function createSessionCode(date: Date = new Date()): string {
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SES_${stamp}_${random}`;
}

/** Hash chuỗi đơn giản (djb2) - dùng làm khoá cache AI ở client */
export function hashCode(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

/** Tạo khoá cache cho câu hỏi AI theo hash nội dung + phạm vi tìm kiếm */
export function createAiCacheKey(parts: {
  content: string;
  mode: string;
  scope: string;
  courseId?: string;
  documentId?: string;
}): string {
  return ['ai', hashCode(parts.content.trim().toLowerCase()), parts.mode, parts.scope, parts.courseId ?? '-', parts.documentId ?? '-'].join(':');
}
