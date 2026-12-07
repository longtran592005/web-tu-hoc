import { createAiCacheKey } from './id';

/**
 * Chuẩn hoá câu hỏi & đo độ tương đồng (mốc 3).
 *
 * Đây là phần "toán học" thuần của đường ống phân luồng tiết kiệm AI:
 * mọi bước (FAQ → cache → diễn đàn → truy xuất tài liệu) đều so khớp bằng các
 * hàm ở đây để kết quả tất định và kiểm thử được.
 */

/** Từ dừng tiếng Việt/Anh phổ biến (viết như tiếng Việt có dấu cho dễ đọc) */
const RAW_STOP_WORDS = [
  'và', 'của', 'là', 'cho', 'có', 'thì', 'một', 'những', 'các', 'khi', 'nào', 'sao', 'vì', 'hay', 'thế', 'em',
  'ạ', 'được', 'trong', 'để', 'không', 'với', 'thì', 'mà', 'nếu', 'như', 'ra', 'vào', 'trên', 'dưới', 'giữa',
  'the', 'a', 'an', 'of', 'to', 'is', 'why', 'how', 'what', 'when', 'which', 'does', 'do', 'can', 'i', 'you',
];

/**
 * Tập từ dừng đã bỏ dấu — PHẢI khớp với dạng token mà `tokenize` sinh ra
 * (token đã bỏ dấu), nếu không việc loại từ dừng sẽ không có tác dụng.
 */
export const QUESTION_STOP_WORDS = new Set(RAW_STOP_WORDS.map(stripDiacritics));

/** Bỏ dấu tiếng Việt và đổi `đ` → `d` (dùng chung cho token và từ dừng) */
function stripDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

/** Bỏ dấu tiếng Việt, viết thường, gọn khoảng trắng và bỏ dấu câu thừa */
export function normalizeQuestion(raw: string): string {
  return stripDiacritics(raw)
    .replace(/[^a-z0-9\s?]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*\?\s*$/, '')
    .trim();
}

/** Tách câu thành tập token có nghĩa */
export function tokenize(raw: string): Set<string> {
  return new Set(
    normalizeQuestion(raw)
      .replace(/\?/g, ' ')
      .split(' ')
      .map((word) => word.trim())
      .filter((word) => word.length > 1 && !QUESTION_STOP_WORDS.has(word)),
  );
}

/** Tập n-gram ký tự (mặc định 3) để so khớp khi câu có ít token */
export function trigrams(raw: string, size = 3): Set<string> {
  const normalized = normalizeQuestion(raw).replace(/\s+/g, '');
  const result = new Set<string>();
  if (normalized.length < size) {
    if (normalized.length > 0) result.add(normalized);
    return result;
  }
  for (let index = 0; index + size <= normalized.length; index += 1) {
    result.add(normalized.slice(index, index + size));
  }
  return result;
}

/** Jaccard trên hai tập hợp */
export function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  left.forEach((item) => {
    if (right.has(item)) shared += 1;
  });
  const union = left.size + right.size - shared;
  return union === 0 ? 0 : shared / union;
}

/** Độ tương đồng token (Jaccard) giữa hai câu */
export function tokenSimilarity(left: string, right: string): number {
  return jaccard(tokenize(left), tokenize(right));
}

/** Độ tương đồng tri-gram ký tự giữa hai câu */
export function trigramSimilarity(left: string, right: string): number {
  return jaccard(trigrams(left), trigrams(right));
}

/**
 * Điểm tương đồng tổng hợp: trung bình có trọng số giữa token và tri-gram.
 * Token quyết định ngữ nghĩa, tri-gram bắt lỗi gõ nhẹ và câu ngắn.
 */
export function similarity(left: string, right: string): number {
  const tokenScore = tokenSimilarity(left, right);
  const trigramScore = trigramSimilarity(left, right);
  return Number((tokenScore * 0.65 + trigramScore * 0.35).toFixed(4));
}

/** Điểm tương đồng cao nhất của câu hỏi với một danh sách ứng viên */
export function bestSimilarity(question: string, candidates: string[]): number {
  let best = 0;
  candidates.forEach((candidate) => {
    const score = similarity(question, candidate);
    if (score > best) best = score;
  });
  return best;
}

/** Từ khoá trong câu hỏi (giữ nguyên dấu để hiển thị, dùng cho truy xuất) */
export function keywords(raw: string): string[] {
  return [...tokenize(raw)].filter((word) => word.length > 2);
}

/**
 * Khoá cache chuẩn hoá theo câu hỏi + phạm vi + chế độ.
 * Cùng một câu hỏi ở cùng phạm vi/chế độ ⇒ cùng khoá ⇒ dùng lại miễn phí.
 */
export function questionCacheKey(input: {
  question: string;
  mode: string;
  scope: string;
  courseId?: string;
  documentId?: string;
}): string {
  return createAiCacheKey({ ...input, content: normalizeQuestion(input.question) });
}

export type QuestionKind = 'lookup' | 'reasoning';

const REASONING_MARKERS = [
  'tai sao',
  'vi sao',
  'giai thich',
  'so sanh',
  'khac nhau',
  'phan biet',
  'loi',
  'bug',
  'debug',
  'toi uu',
  'chung minh',
  'suy luan',
  'nen dung',
  'khi nao',
  'why',
  'explain',
  'compare',
  'difference',
  'debug',
  'optimize',
];

const LOOKUP_MARKERS = ['la gi', 'dinh nghia', 'khai niem', 'cong thuc', 'what is', 'definition', 'liet ke'];

/**
 * Phân loại câu hỏi để chọn model:
 * - `lookup`: tra cứu/định nghĩa → model nhỏ (rẻ).
 * - `reasoning`: suy luận/gỡ lỗi/so sánh hoặc câu dài → model mạnh.
 */
export function classifyQuestion(raw: string): QuestionKind {
  const normalized = normalizeQuestion(raw);
  if (LOOKUP_MARKERS.some((marker) => normalized.includes(marker))) return 'lookup';
  if (REASONING_MARKERS.some((marker) => normalized.includes(marker))) return 'reasoning';
  const words = normalized.split(' ').filter(Boolean);
  if (words.length >= 22) return 'reasoning';
  return 'lookup';
}

/** Cắt gọn câu hỏi theo giới hạn ký tự cấu hình được */
export function clampQuestion(raw: string, maxChars: number): string {
  const trimmed = raw.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return trimmed.slice(0, maxChars);
}

/** Đếm số dòng của một đoạn code (để chặn gửi quá dài) */
export function countCodeLines(code: string): number {
  return code.split('\n').length;
}
