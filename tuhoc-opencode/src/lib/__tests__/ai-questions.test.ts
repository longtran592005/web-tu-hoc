import { describe, expect, it } from 'vitest';
import {
  bestSimilarity,
  clampQuestion,
  classifyQuestion,
  countCodeLines,
  keywords,
  normalizeQuestion,
  questionCacheKey,
  similarity,
  tokenize,
  trigrams,
} from '../ai-questions';

/**
 * Chuẩn hoá câu hỏi là nền của mọi bước tiết kiệm lượt AI (FAQ → cache → diễn
 * đàn → tài liệu). Test chốt: bỏ dấu, bỏ từ dừng, khoá cache tất định và cách
 * chọn model nhỏ/model mạnh.
 */
describe('ai-questions · chuẩn hoá câu hỏi', () => {
  it('bỏ dấu, viết thường, gọn khoảng trắng và bỏ dấu hỏi cuối câu', () => {
    expect(normalizeQuestion('  Vì sao   EFFECT trong useEffect chạy HAI lần?  ')).toBe(
      'vi sao effect trong useeffect chay hai lan',
    );
  });

  it('đổi đ/Đ sang d', () => {
    expect(normalizeQuestion('Độ phức tạp của đệ quy')).toBe('do phuc tap cua de quy');
  });

  it('loại từ dừng tiếng Việt (đã bỏ dấu) khỏi tập token', () => {
    const tokens = tokenize('Vì sao effect chạy hai lần trong useEffect?');
    expect(tokens.has('vi')).toBe(false);
    expect(tokens.has('sao')).toBe(false);
    expect(tokens.has('trong')).toBe(false);
    expect(tokens.has('effect')).toBe(true);
    expect(tokens.has('useeffect')).toBe(true);
  });

  it('sinh tri-gram ký tự cho câu ngắn', () => {
    expect([...trigrams('abc')].sort()).toEqual(['abc']);
    expect(trigrams('ab').size).toBe(1);
    expect(trigrams('').size).toBe(0);
  });
});

describe('ai-questions · độ tương đồng', () => {
  it('câu gần giống nhau cho điểm cao hơn câu khác chủ đề', () => {
    const same = similarity('Cây nhị phân tìm kiếm là gì?', 'Cây nhị phân tìm kiếm là gì ??');
    const different = similarity('Cây nhị phân tìm kiếm là gì?', 'Thời tiết Hà Nội hôm nay thế nào?');
    expect(same).toBeGreaterThan(different);
    expect(same).toBeGreaterThan(0.9);
  });

  it('bestSimilarity lấy điểm cao nhất trong danh sách ứng viên', () => {
    const score = bestSimilarity('Cây nhị phân tìm kiếm là gì?', [
      'Không liên quan gì cả',
      'Cây nhị phân tìm kiếm là gì',
    ]);
    expect(score).toBeGreaterThan(0.8);
  });

  it('trả về 0 khi một trong hai phía rỗng', () => {
    expect(similarity('', 'cây nhị phân')).toBe(0);
    expect(similarity('cây nhị phân', '')).toBe(0);
  });
});

describe('ai-questions · khoá cache theo câu hỏi + phạm vi + chế độ', () => {
  it('cùng câu hỏi và cùng ngữ cảnh cho cùng khoá', () => {
    const first = questionCacheKey({ question: 'Cây nhị phân tìm kiếm là gì?', mode: 'rag', scope: 'all' });
    const second = questionCacheKey({ question: '  cây NHỊ PHÂN tìm kiếm là gì  ', mode: 'rag', scope: 'all' });
    expect(first).toBe(second);
  });

  it('khác chế độ, khác phạm vi hoặc khác tài liệu thì khác khoá', () => {
    const base = questionCacheKey({ question: 'Hàm là gì?', mode: 'rag', scope: 'all' });
    expect(questionCacheKey({ question: 'Hàm là gì?', mode: 'socratic', scope: 'all' })).not.toBe(base);
    expect(questionCacheKey({ question: 'Hàm là gì?', mode: 'rag', scope: 'school-only' })).not.toBe(base);
    expect(
      questionCacheKey({ question: 'Hàm là gì?', mode: 'rag', scope: 'document', documentId: 'doc_dsa_textbook' }),
    ).not.toBe(base);
  });
});

describe('ai-questions · chọn model và giới hạn đầu vào', () => {
  it('câu tra cứu/định nghĩa dùng model nhỏ', () => {
    expect(classifyQuestion('Cây nhị phân tìm kiếm là gì?')).toBe('lookup');
    expect(classifyQuestion('Định nghĩa đệ quy')).toBe('lookup');
  });

  it('câu cần suy luận/gỡ lỗi dùng model mạnh', () => {
    expect(classifyQuestion('Vì sao effect chạy hai lần?')).toBe('reasoning');
    expect(classifyQuestion('So sánh mảng và danh sách liên kết')).toBe('reasoning');
    expect(classifyQuestion('Đoạn code này bị lỗi ở đâu?')).toBe('reasoning');
  });

  it('câu rất dài cũng được coi là cần suy luận', () => {
    const long = Array.from({ length: 26 }, (_, index) => `tukhoa${index}`).join(' ');
    expect(classifyQuestion(long)).toBe('reasoning');
  });

  it('cắt câu hỏi theo giới hạn ký tự cấu hình', () => {
    expect(clampQuestion('  ngắn  ', 1_500)).toBe('ngắn');
    const long = 'x'.repeat(2_000);
    expect(clampQuestion(long, 1_500)).toHaveLength(1_500);
  });

  it('đếm số dòng code và lấy từ khoá dài hơn 2 ký tự', () => {
    expect(countCodeLines('a\nb\nc')).toBe(3);
    expect(countCodeLines('')).toBe(1);
    expect(keywords('Cây nhị phân tìm kiếm').every((word) => word.length > 2)).toBe(true);
  });
});
