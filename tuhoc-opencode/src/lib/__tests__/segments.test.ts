import { describe, expect, it } from 'vitest';
import {
  SEGMENT_GAP_TOLERANCE_SECONDS,
  appendSegment,
  computeEffectiveSeconds,
  coveragePercent,
  findSegmentAt,
  isCompletionReached,
  mergeSegments,
  sumSegments,
} from '@/lib/segments';

/**
 * Kiểm thử `lib/segments.ts` — lõi toán học dùng chung cho mọi trình xem
 * (video YouTube, video tệp và PDF). Bao gồm: gộp đoạn, % bao phủ, cắt theo
 * thời lượng, và điều kiện "hoàn thành".
 */
describe('segments: gộp và tính thời gian hiệu quả', () => {
  it('gộp các đoạn chồng lấn/kề nhau trong dung sai', () => {
    expect(
      mergeSegments([
        { start: 0, end: 10 },
        { start: 10 + SEGMENT_GAP_TOLERANCE_SECONDS, end: 18 },
        { start: 40, end: 50 },
      ]),
    ).toEqual([
      { start: 0, end: 18 },
      { start: 40, end: 50 },
    ]);
  });

  it('thời gian hiệu quả không đếm trùng khi xem lại cùng một vùng', () => {
    const segments = [
      { start: 100, end: 160 },
      { start: 120, end: 140 },
      { start: 0, end: 20 },
    ];
    expect(sumSegments(segments)).toBe(80);
    expect(computeEffectiveSeconds(segments, 600)).toBe(80);
  });

  it('cắt mọi đoạn theo thời lượng thật của nội dung', () => {
    expect(computeEffectiveSeconds([{ start: 0, end: 10_000 }], 300)).toBe(300);
  });

  it('bỏ qua đoạn nằm hoàn toàn ngoài thời lượng', () => {
    expect(computeEffectiveSeconds([{ start: 320, end: 400 }], 300)).toBe(0);
  });
});

describe('segments: phần trăm bao phủ', () => {
  it('làm tròn và giới hạn tối đa 100%', () => {
    expect(coveragePercent([{ start: 0, end: 82.5 }], 100)).toBe(83);
    expect(coveragePercent([{ start: 0, end: 200 }], 100)).toBe(100);
  });

  it('trả về 0 khi chưa biết thời lượng', () => {
    expect(coveragePercent([{ start: 0, end: 30 }], 0)).toBe(0);
  });

  it('dùng được cho tài liệu đọc: 12/30 trang đã mở là 40%', () => {
    expect(coveragePercent([{ start: 1, end: 13 }], 30)).toBe(40);
  });
});

describe('segments: điều kiện hoàn thành', () => {
  it('mặc định cần 80%', () => {
    expect(isCompletionReached(79)).toBe(false);
    expect(isCompletionReached(80)).toBe(true);
    expect(isCompletionReached(95)).toBe(true);
  });

  it('ngưỡng cấu hình được từ cài đặt', () => {
    expect(isCompletionReached(60, 60)).toBe(true);
    expect(isCompletionReached(59, 60)).toBe(false);
  });
});

describe('segments: tra cứu mốc thời gian', () => {
  it('tìm được đoạn chứa mốc thời gian', () => {
    expect(findSegmentAt([{ start: 0, end: 10 }, { start: 30, end: 40 }], 35)).toEqual({ start: 30, end: 40 });
  });

  it('trả về null khi mốc thời gian nằm ngoài vùng đã xem (tua nhanh)', () => {
    expect(findSegmentAt([{ start: 0, end: 10 }, { start: 30, end: 40 }], 20)).toBeNull();
  });
});

describe('segments: dựng đoạn theo từng tick phát', () => {
  it('mở rộng đoạn khi phát liên tục', () => {
    let segments = appendSegment([], { start: 0, end: 1 });
    for (let second = 1; second < 10; second += 1) {
      segments = appendSegment(segments, { start: second, end: second + 1 });
    }
    expect(segments).toEqual([{ start: 0, end: 10 }]);
  });

  it('tạo đoạn mới sau khi tua và không nối vào đoạn cũ', () => {
    const segments = appendSegment([{ start: 0, end: 60 }], { start: 300, end: 301 });
    expect(segments).toEqual([
      { start: 0, end: 60 },
      { start: 300, end: 301 },
    ]);
  });
});
