import { describe, expect, it } from 'vitest';
import { containsKeyword, countReferences, countWords, hasCodeExample, runEssayPrecheck } from '@/lib/essay-precheck';

/**
 * Kiểm thử **tự kiểm tra bài tự luận** (mốc 5, mục 5.1) — tầng miễn phí, KHÔNG gọi AI.
 *
 * Kết quả ở đây chỉ là checklist đạt/chưa đạt + điểm gợi ý, tuyệt đối không phải điểm
 * chính thức (điểm chính thức do giảng viên chốt).
 */

const baseInput = {
  content: '',
  wordLimitMin: 5,
  wordLimitMax: 50,
  requiredKeywords: [] as string[],
  requiredSections: ['mở bài', 'kết luận'],
  minReferences: 1,
  maxScore: 10,
};

describe('essay-precheck · tiện ích văn bản', () => {
  it('đếm từ bỏ khoảng trắng thừa', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   ')).toBe(0);
    expect(countWords('  một   hai ba ')).toBe(3);
  });

  it('nhận diện ví dụ code', () => {
    expect(hasCodeExample('```js\nconst a = 1;\n```')).toBe(true);
    expect(hasCodeExample('const a = 1;\nlet b = 2;\nreturn a + b;\n')).toBe(true);
    expect(hasCodeExample('Chỉ là văn xuôi bình thường, không có mã.')).toBe(false);
  });

  it('đếm trích dẫn từ nhiều dạng khác nhau', () => {
    expect(countReferences('Theo [1] và [2].')).toBe(2);
    expect(countReferences('[Tài liệu](https://example.com/a)')).toBe(1);
    expect(countReferences('Xem Tài liệu tham khảo ở cuối bài.')).toBe(1);
    expect(countReferences('(Nguyễn, 2023) đã chỉ ra điều này.')).toBe(1);
  });

  it('so khớp từ khoá bỏ dấu, không phân biệt hoa thường', () => {
    expect(containsKeyword('Cây nhị phân tìm kiếm', 'cay nhi phan')).toBe(true);
    expect(containsKeyword('Cây nhị phân tìm kiếm', 'đồ thị')).toBe(false);
  });
});

describe('essay-precheck · chạy kiểm tra', () => {
  it('bài quá ngắn: tiêu chí độ dài không đạt và gợi ý thêm từ', () => {
    const result = runEssayPrecheck({ ...baseInput, content: 'một hai' });
    const length = result.checks.find((check) => check.category === 'length');
    expect(length?.passed).toBe(false);
    expect(length?.detail).toContain('cần thêm');
  });

  it('bài quá dài: báo vượt giới hạn', () => {
    const content = new Array(60).fill('từ').join(' ');
    const result = runEssayPrecheck({ ...baseInput, content });
    const length = result.checks.find((check) => check.category === 'length');
    expect(length?.passed).toBe(false);
    expect(length?.detail).toContain('vượt giới hạn');
  });

  it('đủ từ khoá, bố cục và trích dẫn thì đạt hết', () => {
    const content = [
      'Mở bài: cây nhị phân tìm kiếm là cấu trúc dữ liệu quan trọng.',
      'Thân bài: độ phức tạp trung bình là O(log n) [1].',
      'Kết luận: nên luyện tập thêm.',
    ].join('\n');
    const result = runEssayPrecheck({
      ...baseInput,
      content,
      requiredKeywords: ['cây nhị phân tìm kiếm', 'độ phức tạp'],
    });
    expect(result.passedCount).toBe(result.totalCount);
    expect(result.score).toBe(100);
    expect(result.suggestedScore).toBe(10);
    expect(result.wordCount).toBeGreaterThan(0);
    expect(result.ranAt).toBeTruthy();
  });

  it('thiếu bố cục bắt buộc thì mất điểm tương ứng', () => {
    const result = runEssayPrecheck({ ...baseInput, content: 'Mở bài đây rồi, nhưng chưa có phần cuối.' });
    const structure = result.checks.filter((check) => check.category === 'structure');
    expect(structure).toHaveLength(2);
    expect(structure.some((check) => !check.passed)).toBe(true);
  });

  it('yêu cầu "ví dụ code" dùng chính bộ dò code', () => {
    const withCode = runEssayPrecheck({
      ...baseInput,
      content: 'Mở bài.\n```java\nint a = 1;\n```\nKết luận.',
      requiredSections: ['mở bài', 'ví dụ code', 'kết luận'],
    });
    const codeCheck = withCode.checks.find((check) => check.category === 'structure' && check.label.includes('code'));
    expect(codeCheck?.passed).toBe(true);
  });

  it('điểm gợi ý quy đổi theo thang điểm của đề', () => {
    const content = ['Mở bài.', 'Kết luận.', '[1]'].join('\n');
    const result = runEssayPrecheck({ ...baseInput, content, maxScore: 20 });
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.suggestedScore).toBeLessThanOrEqual(20);
    expect(result.suggestedScore).toBe(Math.round((result.score / 100) * 20 * 10) / 10);
  });

  it('mặc định dùng bố cục mở bài/kết luận khi đề không khai báo', () => {
    const result = runEssayPrecheck({ ...baseInput, content: 'Mở bài và kết luận.', requiredSections: [] });
    const structure = result.checks.filter((check) => check.category === 'structure');
    expect(structure).toHaveLength(2);
  });

  it('không có từ khoá bắt buộc thì bỏ hẳn nhóm kiểm tra từ khoá', () => {
    const result = runEssayPrecheck({ ...baseInput, content: 'Mở bài. Kết luận. [1]' });
    expect(result.checks.some((check) => check.category === 'keywords')).toBe(false);
  });
});
