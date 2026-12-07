import { describe, expect, it } from 'vitest';
import { groupByEntityType, normalizeSearchText, rankResults, titleScore, type RankableItem } from '@/lib/search-rank';

/**
 * Kiểm thử xếp hạng tìm kiếm toàn cục (mốc 6, mục 7 & mục 10).
 * Bắt buộc: gõ không dấu "con tro" vẫn tìm ra "Con trỏ".
 */

const NOW_ISO = '2026-10-19T02:00:00.000Z';

function item(overrides: Partial<RankableItem> = {}): RankableItem {
  return {
    id: 'doc_1',
    title: 'Con trỏ trong Cấu trúc dữ liệu',
    content: 'Con trỏ(pointer) là biến lưu địa chỉ bộ nhớ của biến khác.',
    entityType: 'document',
    updatedAt: NOW_ISO,
    popularity: 0.5,
    ...overrides,
  };
}

describe('search-rank · chuẩn hoá không dấu', () => {
  it('gõ "con tro" khớp "Con trỏ"', () => {
    expect(normalizeSearchText('Con trỏ')).toBe('con tro');
    expect(normalizeSearchText('con tro')).toBe('con tro');
    const results = rankResults('con tro', [item()], { semantic: false });
    expect(results).toHaveLength(1);
    expect(results[0]!.matchType).toBe('title');
  });

  it('gõ "huaanho" (từ hỏa) vẫn khớp "hoán vị"', () => {
    const results = rankResults('hoan vi', [item({ title: 'Hoán vị và tổ hợp', content: '', popularity: 0 })], { semantic: false });
    expect(results).toHaveLength(1);
  });

  it('truy vấn rỗng thì không có kết quả', () => {
    expect(rankResults('  ', [item()])).toHaveLength(0);
    expect(normalizeSearchText('   ')).toBe('');
  });
});

describe('search-rank · thang điểm', () => {
  it('khớp tiêu đề (đặc biệt là prefix) xếp trên khớp nội dung', () => {
    const titleMatch = item({ title: 'Con trỏ trong C', content: 'Một bài khác nói về con trỏ nâng cao' });
    const contentMatch = item({ id: 'doc_2', title: 'Câu hỏi ôn tập', content: 'con tro' });
    const ranked = rankResults('con tro', [titleMatch, contentMatch], { semantic: false });
    expect(ranked[0]!.item.id).toBe('doc_1');
    expect(ranked[0]!.matchType).toBe('title');
    expect(ranked[0]!.score).toBeGreaterThan(ranked[1]!.score);
  });

  it('độ phổ biến và độ mới cộng thêm điểm', () => {
    const fresh = rankResults('con tro', [item({ popularity: 1, updatedAt: NOW_ISO })], { semantic: false })[0]!;
    const stale = rankResults('con tro', [item({ popularity: 0, updatedAt: '2026-01-01T00:00:00.000Z' })], { semantic: false })[0]!;
    expect(fresh.score).toBeGreaterThan(stale.score);
  });

  it('khớp tiêu đề tốt hơn khi nhiều từ cùng khớp', () => {
    expect(titleScore('con tro trong c', 'con tro')).toBeGreaterThan(
      titleScore('con tro trong c', 'tro như'),
    );
  });

  it('chỉ lọc ra các kết quả có điểm', () => {
    const ranked = rankResults('thuat toan tim kiem nhi phan', [item({ title: 'Học bù', content: '' })], { semantic: false });
    expect(ranked).toHaveLength(0);
  });
});

describe('search-rank · chế độ ngữ nghĩa (không gọi AI)', () => {
  it('khớp theo token/trigram khi không khớp nguyên văn', () => {
    const results = rankResults(
      'cách dùng con trỏ mảng động',
      [item({ title: 'Cấp phát bộ nhớ bằng con trỏ', content: 'Mảng động cấp phát bằng malloc' })],
      { semantic: true },
    );
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.matchType).toBe('semantic');
  });

  it('giới hạn số kết quả', () => {
    const items = Array.from({ length: 20 }, (_, index) => item({ id: `doc_${index}`, title: `Con trỏ ${index}` }));
    const ranked = rankResults('con tro', items, { limit: 5 });
    expect(ranked).toHaveLength(5);
  });

  it('nhóm kết quả theo loại thực thể', () => {
    const grouped = groupByEntityType(
      rankResults('con tro', [item(), item({ id: 'doc_9', entityType: 'note', title: 'Con trỏ — ghi chú' })]),
    );
    expect(grouped.length).toBe(2);
    expect(grouped.map((group) => group.entityType).sort()).toEqual(['document', 'note']);
  });
});
