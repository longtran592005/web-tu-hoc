import { describe, expect, it } from 'vitest';
import { SM2 } from '@/lib/constants';
import {
  RATING_QUALITY,
  applyReview,
  describeInterval,
  initialSm2State,
  isDue,
  isMasteredCard,
  isNewCard,
  nextDueDate,
  nextEaseFactor,
  nextIntervalDays,
  previewReviews,
  retentionRate,
} from '@/lib/sm2';
import { vnDateKey } from '@/lib/vn-date';

/** Mốc thời gian cố định để test tái lập: 08:00 ngày 14/03/2026 giờ Việt Nam */
const NOW = new Date('2026-03-14T01:00:00.000Z');

describe('sm2 — hằng số chất lượng', () => {
  it('ánh xạ đúng bốn nút đánh giá sang điểm chất lượng SM-2', () => {
    expect(RATING_QUALITY[0]).toBe(1); // Quên
    expect(RATING_QUALITY[1]).toBe(3); // Khó
    expect(RATING_QUALITY[2]).toBe(4); // Được
    expect(RATING_QUALITY[3]).toBe(5); // Dễ
  });
});

describe('sm2 — hệ số dễ (EF)', () => {
  it('giữ nguyên EF khi chấm "Được" (q = 4)', () => {
    expect(nextEaseFactor(2.5, 2)).toBeCloseTo(2.5, 4);
  });

  it('tăng EF khi chấm "Dễ" (q = 5)', () => {
    expect(nextEaseFactor(2.5, 3)).toBeCloseTo(2.6, 4);
  });

  it('giảm EF khi chấm "Khó" (q = 3)', () => {
    expect(nextEaseFactor(2.5, 1)).toBeCloseTo(2.36, 4);
  });

  it('giảm mạnh EF khi chấm "Quên" (q = 1)', () => {
    expect(nextEaseFactor(2.5, 0)).toBeCloseTo(1.96, 4);
  });

  it('không bao giờ hạ EF xuống dưới sàn 1.3', () => {
    let ef: number = SM2.initialEaseFactor;
    for (let index = 0; index < 25; index += 1) {
      ef = nextEaseFactor(ef, 0);
    }
    expect(ef).toBe(SM2.minEaseFactor);
    expect(nextEaseFactor(SM2.minEaseFactor, 0)).toBe(SM2.minEaseFactor);
  });
});

describe('sm2 — chuỗi lịch ôn chuẩn', () => {
  it('đi đúng chuỗi 1 → 6 → 15 → 38 ngày khi luôn chấm "Được"', () => {
    let state = initialSm2State(NOW);
    expect(state.dueDate).toBe('2026-03-14');

    state = applyReview(state, 2, NOW);
    expect(state.repetitions).toBe(1);
    expect(state.intervalDays).toBe(1);
    expect(state.dueDate).toBe('2026-03-15');

    state = applyReview(state, 2, NOW);
    expect(state.repetitions).toBe(2);
    expect(state.intervalDays).toBe(6);
    expect(state.dueDate).toBe('2026-03-20');

    state = applyReview(state, 2, NOW);
    expect(state.repetitions).toBe(3);
    expect(state.intervalDays).toBe(15);
    expect(state.dueDate).toBe('2026-03-29');

    state = applyReview(state, 2, NOW);
    expect(state.repetitions).toBe(4);
    expect(state.intervalDays).toBe(38); // round(15 × 2.5)
    expect(state.totalReviews).toBe(4);
    expect(state.correctReviews).toBe(4);
    expect(state.lapses).toBe(0);
  });

  it('nút "Dễ" cho khoảng cách dài hơn nút "Được"', () => {
    const state = { ...initialSm2State(NOW), repetitions: 3, intervalDays: 15, easeFactor: 2.5 };
    const good = nextIntervalDays(state, 2);
    const easy = nextIntervalDays(state, 3);
    expect(good).toBe(38);
    expect(easy).toBe(49); // round(38 × 1.3)
  });

  it('nút "Khó" ngay sau lần ôn đầu vẫn lên 6 ngày ở lần thứ hai', () => {
    let state = applyReview(initialSm2State(NOW), 1, NOW);
    expect(state.intervalDays).toBe(1);
    state = applyReview(state, 1, NOW);
    expect(state.intervalDays).toBe(6);
    expect(state.repetitions).toBe(2);
  });
});

describe('sm2 — quên bài (lapse)', () => {
  it('reset repetitions, đặt interval 1 ngày và tăng lapses', () => {
    const learned = { ...initialSm2State(NOW), repetitions: 4, intervalDays: 38, easeFactor: 2.5, totalReviews: 4, correctReviews: 4 };
    const lapsed = applyReview(learned, 0, NOW);

    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(SM2.lapseIntervalDays);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.totalReviews).toBe(5);
    expect(lapsed.correctReviews).toBe(4);
    expect(lapsed.dueDate).toBe('2026-03-15');
  });

  it('sau khi quên, chuỗi lịch bắt đầu lại từ 1 ngày', () => {
    const lapsed = applyReview(
      { ...initialSm2State(NOW), repetitions: 3, intervalDays: 15, easeFactor: 2.5 },
      0,
      NOW,
    );
    const again = applyReview(lapsed, 2, NOW);
    expect(again.intervalDays).toBe(1);
    expect(again.repetitions).toBe(1);
  });
});

describe('sm2 — ranh giới ngày giờ Việt Nam (UTC+7)', () => {
  it('23:30 giờ Việt Nam vẫn thuộc ngày hôm nay', () => {
    // 2026-03-14T16:30Z = 23:30 ngày 14/03/2026 giờ Việt Nam
    const lateNight = new Date('2026-03-14T16:30:00.000Z');
    expect(vnDateKey(lateNight)).toBe('2026-03-14');
    const state = applyReview(initialSm2State(lateNight), 2, lateNight);
    expect(state.dueDate).toBe('2026-03-15');
  });

  it('00:30 giờ Việt Nam đã sang ngày mới (hạn tính về ngày kế)', () => {
    // 2026-03-14T17:30Z = 00:30 ngày 15/03/2026 giờ Việt Nam
    const afterMidnight = new Date('2026-03-14T17:30:00.000Z');
    expect(vnDateKey(afterMidnight)).toBe('2026-03-15');
    const state = applyReview(initialSm2State(afterMidnight), 2, afterMidnight);
    expect(state.dueDate).toBe('2026-03-16');
  });

  it('thẻ đến hạn đúng tại ngày đến hạn, chưa đến hạn thì không tính', () => {
    const dueTomorrow = { ...initialSm2State(NOW), dueDate: '2026-03-15', totalReviews: 1 };
    expect(isDue(dueTomorrow, NOW)).toBe(false);
    expect(isDue(dueTomorrow, new Date('2026-03-15T01:00:00.000Z'))).toBe(true);
    // 00:30 ngày 15/03 giờ VN đã là ngày 15 ⇒ đến hạn
    expect(isDue(dueTomorrow, new Date('2026-03-14T17:30:00.000Z'))).toBe(true);
  });
});

describe('sm2 — hàm thuần và không sửa tham số', () => {
  it('applyReview không thay đổi trạng thái đầu vào', () => {
    const state = initialSm2State(NOW);
    const snapshot = JSON.parse(JSON.stringify(state));
    applyReview(state, 3, NOW);
    applyReview(state, 0, NOW);
    expect(state).toEqual(snapshot);
  });

  it('initialSm2State trả về bản ghi mới mỗi lần gọi', () => {
    const first = initialSm2State(NOW);
    const second = initialSm2State(NOW);
    expect(first).not.toBe(second);
    expect(first).toEqual(second);
  });

  it('previewReviews không thay đổi trạng thái đầu vào', () => {
    const state = { ...initialSm2State(NOW), repetitions: 2, intervalDays: 6, easeFactor: 2.5 };
    const snapshot = JSON.parse(JSON.stringify(state));
    previewReviews(state, NOW);
    expect(state).toEqual(snapshot);
  });
});

describe('sm2 — xem trước lịch ôn cho 4 nút', () => {
  it('trả về 4 mục đúng thứ tự Quên, Khó, Được, Dễ', () => {
    const state = { ...initialSm2State(NOW), repetitions: 3, intervalDays: 15, easeFactor: 2.5 };
    const preview = previewReviews(state, NOW);
    expect(preview.map((item) => item.rating)).toEqual([0, 1, 2, 3]);
    expect(preview[0].label).toBe('< 1 ngày');
    expect(preview.map((item) => item.intervalDays)).toEqual([1, 38, 38, 49]);
  });

  it('với thẻ mới, các khoảng cách tuân theo luật SM-2', () => {
    const preview = previewReviews(initialSm2State(NOW), NOW);
    expect(preview.map((item) => item.intervalDays)).toEqual([1, 1, 1, 1]);
    expect(preview[0].dueDate).toBe('2026-03-15');
    expect(preview[3].dueDate).toBe('2026-03-15');
  });

  it('mô tả khoảng thời gian bằng tiếng Việt', () => {
    expect(describeInterval(0)).toBe('< 1 ngày');
    expect(describeInterval(1)).toBe('1 ngày');
    expect(describeInterval(15)).toBe('15 ngày');
    expect(describeInterval(60)).toBe('2 tháng');
  });
});

describe('sm2 — phân loại thẻ và tổng hợp', () => {
  it('phân biệt thẻ mới, thẻ đã vững và tỉ lệ ghi nhớ', () => {
    const fresh = initialSm2State(NOW);
    expect(isNewCard(fresh)).toBe(true);
    expect(retentionRate(fresh)).toBeNull();

    const mastered = { ...fresh, repetitions: 4, intervalDays: 38, totalReviews: 5, correctReviews: 4 };
    expect(isMasteredCard(mastered)).toBe(true);
    expect(retentionRate(mastered)).toBeCloseTo(0.8, 4);
  });

  it('nextDueDate trả về ngày sớm nhất trong tập thẻ', () => {
    const states = [
      { ...initialSm2State(NOW), dueDate: '2026-03-20' },
      { ...initialSm2State(NOW), dueDate: '2026-03-16' },
      { ...initialSm2State(NOW), dueDate: '2026-03-18' },
    ];
    expect(nextDueDate(states)).toBe('2026-03-16');
    expect(nextDueDate([])).toBeNull();
  });
});
