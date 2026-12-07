import { normalizeQuestion, tokenize } from './ai-questions';

/**
 * **Xếp hạng kết quả tìm kiếm toàn cục** (mốc 6, mục 7).
 *
 * Không gọi AI: chế độ ngữ nghĩa dùng **token/tri-gram** đã có từ Mốc 3
 * (`lib/ai-questions.ts`), và tìm kiếm không dấu ("con tro" → "con trỏ").
 *
 * Thang điểm:
 *  - khớp **tiêu đề** (prefix > chứa): 100 / 60
 *  - khớp **nội dung**: 30
 *  - khớp **ngữ nghĩa** (token/trigram ≥ ngưỡng): 0-40
 *  - độ mới (`updatedAt`): 0-10
 *  - độ phổ biến (`popularity` 0-1): 0-10
 */

export interface RankableItem {
  id: string;
  title: string;
  subtitle?: string;
  content?: string;
  entityType: string;
  updatedAt?: string;
  /** 0-1 (lượt xem, vote, …) */
  popularity?: number;
}

export interface RankedItem<T> {
  item: T;
  score: number;
  matchType: 'title' | 'keyword' | 'semantic';
}

export interface RankOptions {
  /** Số kết quả tối đa */
  limit?: number;
  /** Bật chế độ ngữ nghĩa (mặc định: true khi truy vấn ≥ 2 từ) */
  semantic?: boolean;
  /** Ngưỡng tương đồng */
  semanticThreshold?: number;
}

/** Chuẩn hoá truy vấn: bỏ dấu, thường hoá, gọn khoảng trắng */
export function normalizeSearchText(value: string): string {
  return normalizeQuestion(value).replace(/\s+/g, ' ').trim();
}

/** Từ khoá có nghĩa của truy vấn (bỏ từ dừng) */
export function searchTokens(query: string): Set<string> {
  return tokenize(query);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Điểm khớp tiêu đề */
export function titleScore(normalizedTitle: string, normalizedQuery: string): number {
  if (!normalizedQuery) return 0;
  if (normalizedTitle === normalizedQuery) return 100;
  if (normalizedTitle.startsWith(normalizedQuery)) return 85;
  if (normalizedTitle.includes(normalizedQuery)) return 60;
  /* Khớp theo từng từ của truy vấn */
  const queryWords = normalizedQuery.split(' ').filter(Boolean);
  const hits = queryWords.filter((word) => normalizedTitle.includes(word)).length;
  if (hits > 0) return Math.round((hits / queryWords.length) * 45);
  return 0;
}

/** Điểm khớp nội dung */
export function contentScore(normalizedContent: string, normalizedQuery: string): number {
  if (!normalizedContent || !normalizedQuery) return 0;
  if (normalizedContent.includes(normalizedQuery)) return 30;
  const queryWords = normalizedQuery.split(' ').filter(Boolean);
  const hits = queryWords.filter((word) => normalizedContent.includes(word)).length;
  return Math.round((hits / Math.max(1, queryWords.length)) * 15);
}

/** Xếp hạng một tập kết quả */
export function rankResults<T extends RankableItem>(query: string, items: T[], options: RankOptions = {}): RankedItem<T>[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];

  const useSemantic = options.semantic ?? normalizedQuery.split(' ').filter(Boolean).length >= 2;
  const threshold = options.semanticThreshold ?? 0.3;
  const queryTokens = searchTokens(query);
  const queryTrigrams = new Set<string>();
  normalizedQuery
    .replace(/\s+/g, '')
    .split('')
    .forEach((_, index, chars) => {
      if (index + 3 <= chars.length) queryTrigrams.add(chars.slice(index, index + 3).join(''));
    });

  const ranked = items
    .map((item) => {
      const title = normalizeSearchText(item.title);
      const subtitle = normalizeSearchText(item.subtitle ?? '');
      const content = normalizeSearchText(item.content ?? '');

      const titleHit = Math.max(titleScore(title, normalizedQuery), titleScore(subtitle, normalizedQuery));
      const contentHit = contentScore(content, normalizedQuery);
      const popularity = clamp(item.popularity ?? 0, 0, 1) * 10;
      const recency = item.updatedAt ? Math.min(10, Math.max(0, 10 - daysSince(item.updatedAt))) : 0;

      /* Điểm "văn bản" trước: không khớp chữ nào thì KHÔNG tính độ phổ biến/độ mới,
         tránh nổi mọi kết quả chỉ vì mới/nổi tiếng. */
      let score = Math.max(titleHit, contentHit);
      let matchType: RankedItem<T>['matchType'] = titleHit > 0 ? 'title' : 'keyword';

      if (useSemantic && score < 60) {
        const itemText = `${title} ${subtitle} ${content}`;
        const semantic = jaccard(queryTokens, searchTokens(itemText));
        const trigram = jaccard(queryTrigrams, trigramSet(itemText));
        const semanticScore = semantic * 0.65 + trigram * 0.35;
        if (semanticScore >= threshold) {
          score = Math.max(score, Math.round(semanticScore * 40));
          matchType = 'semantic';
        }
      }

      if (score <= 0) return { item, score: 0, matchType };
      return { item, score: score + popularity + recency, matchType };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));

  return options.limit ? ranked.slice(0, options.limit) : ranked;
}

function daysSince(iso: string): number {
  return Math.max(0, (Date.now() - new Date(iso).getTime()) / 86_400_000);
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  left.forEach((value) => {
    if (right.has(value)) shared += 1;
  });
  return shared / (left.size + right.size - shared);
}

function trigramSet(text: string): Set<string> {
  const normalized = text.replace(/\s+/g, '');
  const result = new Set<string>();
  for (let index = 0; index + 3 <= normalized.length; index += 1) {
    result.add(normalized.slice(index, index + 3));
  }
  return result;
}

/** Nhóm kết quả theo loại thực thể (dùng cho giao diện Ctrl+K) */
export function groupByEntityType<T extends RankableItem>(items: RankedItem<T>[]): Array<{ entityType: string; items: RankedItem<T>[] }> {
  const groups = new Map<string, RankedItem<T>[]>();
  items.forEach((entry) => {
    const bucket = groups.get(entry.item.entityType);
    if (bucket) bucket.push(entry);
    else groups.set(entry.item.entityType, [entry]);
  });
  return [...groups.entries()].map(([entityType, grouped]) => ({ entityType, items: grouped }));
}
