import { describe, expect, it } from 'vitest';
import { findSimilarForumQuestions, mergeSimilarSuggestions } from '@/lib/forum-similarity';

/**
 * "Gợi ý câu hỏi tương tự" phải dùng **đúng** cùng chuẩn hoá với Mốc 3
 * (`lib/ai-questions.ts`) — kể cả gõ không dấu.
 */

const CANDIDATES = [
  { id: 'q_1', title: 'Con trỏ trong C dùng để làm gì?', courseId: 'crs_dsa', solved: true },
  { id: 'q_2', title: 'So sánh mảng và con trỏ trong C++', courseId: 'crs_dsa', solved: false },
  { id: 'q_3', title: 'Cách cài đặt ecosystem Spring Boot', courseId: 'crs_web', solved: true },
  { id: 'q_4', title: 'Con trỏ this hoạt động thế nào?', courseId: 'crs_dsa', teacherVerified: true },
];

describe('forum-similarity · chuẩn hoá dùng chung với Mốc 3', () => {
  it('gõ không dấu "con tro" vẫn tìm ra câu hỏi có dấu', () => {
    const similar = findSimilarForumQuestions('Con trỏ trong C dùng để làm gì vậy?', CANDIDATES);
    expect(similar[0]!.id).toBe('q_1');
    expect(similar[0]!.score).toBeGreaterThan(0.5);
  });

  it('gõ thiếu dấu vẫn khớp (similarity từ Mốc 3)', () => {
    const similar = findSimilarForumQuestions('con tro la gi', CANDIDATES);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.map((entry) => entry.id)).toContain('q_1');
  });
});

describe('forum-similarity · giới hạn và lọc', () => {
  it('tối đa 5 gợi ý (mặc định)', () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      id: `q_x_${index}`,
      title: `Con trỏ câu hỏi số ${index}`,
      solved: true,
    }));
    expect(findSimilarForumQuestions('con tro', many)).toHaveLength(5);
  });

  it('chỉ lấy bài đã có đáp án / giảng viên xác nhận khi yêu cầu', () => {
    const similar = findSimilarForumQuestions('con tro trong c', CANDIDATES, { solvedOnly: true });
    expect(similar.every((entry) => ['q_1', 'q_3', 'q_4'].includes(entry.id))).toBe(true);
  });

  it('cắt gợi ý quá ngắn hoặc khác hoàn toàn', () => {
    expect(findSimilarForumQuestions('a', CANDIDATES)).toHaveLength(0);
    expect(findSimilarForumQuestions('học an ninh mạng và AI như thế nào', CANDIDATES)).toHaveLength(0);
  });

  it('ưu tiên cùng môn (cùng courseId)', () => {
    const similar = findSimilarForumQuestions('cách cài đặt thư viện java', CANDIDATES, { courseId: 'crs_web' });
    expect(similar[0]!.id).toBe('q_3');
  });
});

describe('forum-similarity · gộp từ nhiều nguồn', () => {
  it('loại gợi ý trùng tiêu đề khi gộp', () => {
    const merged = mergeSimilarSuggestions([
      [{ id: 'a', title: 'Con trỏ trong C dùng để làm gì?', score: 0.8 }],
      [{ id: 'b', title: 'Con Trỏ Trong C DÙNG ĐỂ LÀM GÌ?', score: 0.7 }],
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.id).toBe('a');
  });

  it('giới hạn khi gộp nhiều nguồn', () => {
    const groups = Array.from({ length: 6 }, (_, index) => [
      { id: `x_${index}`, title: `Câu hỏi khác nhau ${index}`, score: 0.5 },
    ]);
    expect(mergeSimilarSuggestions(groups, 5)).toHaveLength(5);
  });
});
