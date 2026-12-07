import { describe, expect, it } from 'vitest';
import {
  SEGMENT_GAP_TOLERANCE_SECONDS,
  appendSegment,
  computeEffectiveSeconds,
  coveragePercent,
  isPlaybackRateAbusive,
  mergeSegments,
  sumSegments,
} from '@/lib/study-time';

/**
 * Kiểm thử phần toán học của việc ghi nhận thời gian học (mục 7: chống gian lận).
 * Đây là lõi logic nên được kiểm thử kỹ: gộp đoạn, thời gian hiệu quả, % phủ.
 */
describe('mergeSegments', () => {
  it('trả về mảng rỗng khi không có đoạn nào', () => {
    expect(mergeSegments([])).toEqual([]);
  });

  it('giữ nguyên một đoạn đơn lẻ', () => {
    expect(mergeSegments([{ start: 5, end: 12 }])).toEqual([{ start: 5, end: 12 }]);
  });

  it('sắp xếp lại các đoạn theo thời điểm bắt đầu', () => {
    expect(mergeSegments([{ start: 30, end: 40 }, { start: 0, end: 10 }])).toEqual([
      { start: 0, end: 10 },
      { start: 30, end: 40 },
    ]);
  });

  it('gộp hai đoạn chồng lấn', () => {
    expect(mergeSegments([{ start: 0, end: 20 }, { start: 10, end: 35 }])).toEqual([{ start: 0, end: 35 }]);
  });

  it('gộp hai đoạn kề nhau khi khe hở nhỏ hơn ngưỡng cho phép', () => {
    const gap = SEGMENT_GAP_TOLERANCE_SECONDS / 2;
    expect(mergeSegments([{ start: 0, end: 10 }, { start: 10 + gap, end: 20 }])).toEqual([{ start: 0, end: 20 }]);
  });

  it('KHÔNG gộp hai đoạn cách xa nhau (giữ nguyên khoảng trống)', () => {
    expect(mergeSegments([{ start: 0, end: 10 }, { start: 40, end: 50 }])).toEqual([
      { start: 0, end: 10 },
      { start: 40, end: 50 },
    ]);
  });

  it('gộp đoạn nằm hoàn toàn bên trong đoạn khác', () => {
    expect(mergeSegments([{ start: 0, end: 60 }, { start: 20, end: 30 }])).toEqual([{ start: 0, end: 60 }]);
  });

  it('gộp dây chuyền nhiều đoạn liên tiếp', () => {
    expect(
      mergeSegments([
        { start: 0, end: 10 },
        { start: 10, end: 20 },
        { start: 20, end: 30 },
        { start: 45, end: 50 },
      ]),
    ).toEqual([
      { start: 0, end: 30 },
      { start: 45, end: 50 },
    ]);
  });

  it('không làm thay đổi mảng gốc (bất biến)', () => {
    const input = [{ start: 10, end: 20 }, { start: 0, end: 5 }];
    const snapshot = JSON.parse(JSON.stringify(input));
    mergeSegments(input);
    expect(input).toEqual(snapshot);
  });
});

describe('sumSegments', () => {
  it('tính tổng độ dài sau khi gộp, không tính phần chồng lấn hai lần', () => {
    expect(
      sumSegments([
        { start: 0, end: 20 },
        { start: 10, end: 30 }, // chồng 10 giây với đoạn đầu
        { start: 40, end: 45 },
      ]),
    ).toBe(35);
  });

  it('trả về 0 khi không có đoạn', () => {
    expect(sumSegments([])).toBe(0);
  });
});

describe('computeEffectiveSeconds', () => {
  it('bằng tổng độ dài khi không giới hạn thời lượng', () => {
    expect(computeEffectiveSeconds([{ start: 0, end: 30 }, { start: 45, end: 60 }])).toBe(45);
  });

  it('cắt các đoạn vượt quá thời lượng video', () => {
    expect(computeEffectiveSeconds([{ start: 0, end: 50 }, { start: 90, end: 120 }], 100)).toBe(60);
  });

  it('bỏ qua phần nằm ngoài khoảng [0, duration]', () => {
    expect(computeEffectiveSeconds([{ start: -10, end: 10 }], 100)).toBe(10);
  });

  it('bỏ đoạn nằm hoàn toàn sau thời lượng', () => {
    expect(computeEffectiveSeconds([{ start: 150, end: 180 }], 120)).toBe(0);
  });

  it('không cộng trùng khi người học tua lại nhiều lần trong cùng vùng', () => {
    const segments = [
      { start: 0, end: 30 },
      { start: 15, end: 45 }, // tua lại và xem tiếp
      { start: 20, end: 25 }, // tua lại lần nữa trong vùng đã xem
    ];
    expect(computeEffectiveSeconds(segments)).toBe(45);
  });
});

describe('coveragePercent', () => {
  it('trả về 0 khi thời lượng không hợp lệ', () => {
    expect(coveragePercent([{ start: 0, end: 10 }], 0)).toBe(0);
    expect(coveragePercent([{ start: 0, end: 10 }], -5)).toBe(0);
  });

  it('tính đúng % phủ và làm tròn', () => {
    // 45/60 giây = 75%
    expect(coveragePercent([{ start: 0, end: 30 }, { start: 30, end: 45 }], 60)).toBe(75);
  });

  it('không vượt quá 100% dù đoạn vượt thời lượng', () => {
    expect(coveragePercent([{ start: 0, end: 500 }], 100)).toBe(100);
  });

  it('đạt ngưỡng 80% thì được coi là hoàn thành', () => {
    // 80/100 giây
    expect(coveragePercent([{ start: 0, end: 80 }], 100)).toBe(80);
  });
});

describe('appendSegment', () => {
  it('mở rộng đoạn cuối khi con trỏ phát tiếp diễn liên tục', () => {
    const first = appendSegment([], { start: 0, end: 5 });
    const second = appendSegment(first, { start: 5, end: 10 });
    expect(second).toEqual([{ start: 0, end: 10 }]);
  });

  it('bỏ qua đoạn không hợp lệ (end <= start)', () => {
    expect(appendSegment([{ start: 0, end: 5 }], { start: 8, end: 8 })).toEqual([{ start: 0, end: 5 }]);
  });

  it('tạo đoạn mới khi con trỏ nhảy xa (tua)', () => {
    expect(appendSegment([{ start: 0, end: 5 }], { start: 60, end: 65 })).toEqual([
      { start: 0, end: 5 },
      { start: 60, end: 65 },
    ]);
  });
});

describe('isPlaybackRateAbusive', () => {
  it('phát hiện tốc độ phát vượt ngưỡng cho phép', () => {
    expect(isPlaybackRateAbusive(2.5, 2)).toBe(true);
    expect(isPlaybackRateAbusive(2, 2)).toBe(false);
    expect(isPlaybackRateAbusive(1, 2)).toBe(false);
  });
});
