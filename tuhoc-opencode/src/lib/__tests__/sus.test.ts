import { describe, expect, it } from 'vitest';
import { isValidSusResponses, scoreSus } from '../sus';

/**
 * **ĐIỂM SUS** chuẩn Brooke (1986) — mục lẻ: đáp án − 1; mục chẵn: 5 − đáp án;
 * tổng × 2,5. Test chốt các trường hợp kinh điển.
 */
describe('scoreSus · chuẩn SUS', () => {
  it('mọi câu thuận tối đa (5) và câu chẵn tối ưu (1) → 100 điểm', () => {
    expect(scoreSus([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
  });

  it('trung lập toàn 3 → 50 điểm', () => {
    expect(scoreSus([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
  });

  it('tệ nhất (1 cho câu thuận, 5 cho câu chẵn) → 0 điểm', () => {
    expect(scoreSus([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
  });

  it('bộ đáp án ví dụ lẫn lộn → đúng điểm tính tay (70)', () => {
    /* (4−1)+(5−5)+(4−1)+(5−2)+(4−1)+(5−2)+(5−1)+(5−1)+(3−1)+(5−2) = 28 → 70 */
    expect(scoreSus([4, 5, 4, 2, 4, 2, 5, 1, 3, 2])).toBe(70);
  });
});

describe('isValidSusResponses', () => {
  it('đủ 10 mục, mỗi mục nguyên 1..5 → đúng', () => {
    expect(isValidSusResponses([1, 2, 3, 4, 5, 4, 3, 2, 1, 5])).toBe(true);
  });

  it('thiếu mục / ngoài khoảng / không nguyên → sai', () => {
    expect(isValidSusResponses([1, 2, 3, 4, 5])).toBe(false);
    expect(isValidSusResponses([0, 2, 3, 4, 5, 4, 3, 2, 1, 5])).toBe(false);
    expect(isValidSusResponses([6, 2, 3, 4, 5, 4, 3, 2, 1, 5])).toBe(false);
    expect(isValidSusResponses([2.5, 2, 3, 4, 5, 4, 3, 2, 1, 5])).toBe(false);
  });
});
