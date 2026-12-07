import { describe, expect, it } from 'vitest';
import { addVnDays, vnDateKey } from '@/lib/vn-date';
import { STREAK_MIN_MINUTES, canFreeze, computeStreak, currentWeekMap, freezeDay, longestStreak, streakAtRisk } from '@/lib/streak';

/**
 * Kiểm thử streak theo **giờ Việt Nam** (mốc 6, mục 1).
 *
 * Mọi mốc "hôm nay" tính theo ranh giới UTC+7: 23:30 giờ VN vẫn là hôm đó,
 * 00:30 giờ VN đã sang ngày mới.
 */

/** 02:00 UTC = 09:00 giờ Việt Nam cùng ngày */
const NOW = new Date('2026-10-19T02:00:00.000Z');
const TODAY = vnDateKey(NOW);
const YESTERDAY = addVnDays(TODAY, -1);
const TWO_DAYS_AGO = addVnDays(TODAY, -2);

describe('streak · tính theo giờ Việt Nam', () => {
  it('23:30 giờ Việt Nam vẫn thuộc ngày hôm đó', () => {
    const late = new Date('2026-10-19T16:30:00.000Z'); // 23:30 VN
    expect(vnDateKey(late)).toBe('2026-10-19');
  });

  it('00:30 giờ Việt Nam đã sang ngày mới', () => {
    const afterMidnight = new Date('2026-10-18T17:30:00.000Z'); // 00:30 VN ngày 19
    expect(vnDateKey(afterMidnight)).toBe('2026-10-19');
  });

  it('đếm đúng chuỗi ngày liên tiếp', () => {
    const result = computeStreak({
      now: NOW,
      minutesByDay: {
        [TODAY]: 30,
        [YESTERDAY]: 20,
        [TWO_DAYS_AGO]: 45,
      },
    });
    expect(result.current).toBe(3);
    expect(result.longest).toBe(3);
    expect(result.studiedToday).toBe(true);
  });

  it('bỏ lỡ một ngày thì streak về 0', () => {
    const result = computeStreak({
      now: NOW,
      minutesByDay: {
        [TODAY]: 30,
        [TWO_DAYS_AGO]: 45,
      },
    });
    expect(result.current).toBe(1);
    expect(result.longest).toBe(1);
  });

  it('ngày học dưới ngưỡng thì không tính', () => {
    const result = computeStreak({ now: NOW, minutesByDay: { [TODAY]: 3 }, minMinutes: STREAK_MIN_MINUTES });
    expect(result.current).toBe(0);
    expect(result.studiedToday).toBe(false);
  });

  it('hôm nay chưa học nhưng hôm qua đã học ⇒ streak còn nhưng đang nguy hiểm', () => {
    const result = computeStreak({ now: NOW, minutesByDay: { [YESTERDAY]: 30, [TWO_DAYS_AGO]: 20 } });
    expect(result.current).toBe(2);
    expect(result.studiedToday).toBe(false);
    /* 09:00 giờ Việt Nam chưa tới giờ cảnh báo (20:00) ⇒ atRisk = false, còn 11 giờ */
    expect(result.atRisk).toBe(false);
    expect(result.hoursUntilLose).toBe(11);
  });

  it('sau giờ cảnh báo thì báo sắp mất streak', () => {
    /* 15:30 UTC = 22:30 giờ Việt Nam ⇒ còn đúng 2 tiếng tới nửa đêm */
    const late = new Date('2026-10-19T15:30:00.000Z');
    const risk = streakAtRisk(late, false, true);
    expect(risk.atRisk).toBe(true);
    expect(risk.hoursUntilLose).toBe(2);
  });

  it('dãy dài nhất tính được khi có nhiều chuỗi', () => {
    const keys = [TODAY, YESTERDAY, TWO_DAYS_AGO, addVnDays(TODAY, -5), addVnDays(TODAY, -6)];
    const minutes: Record<string, number> = {};
    keys.forEach((key) => {
      minutes[key] = 30;
    });
    expect(longestStreak(minutes)).toBe(3);
  });
});

describe('streak · đóng băng', () => {
  it('đóng băng một ngày bị bỏ lỡ giữ được streak', () => {
    const minutes = freezeDay({ [YESTERDAY]: 30 }, TODAY);
    expect(minutes[TODAY]).toBe(STREAK_MIN_MINUTES);
    expect(computeStreak({ now: NOW, minutesByDay: minutes }).current).toBe(2);
  });

  it('không đóng băng được khi không có lỗ hổng', () => {
    expect(canFreeze({ [YESTERDAY]: 30, [TWO_DAYS_AGO]: 30 }, NOW, 1).allowed).toBe(false);
  });

  it('chỉ cứu được một ngày bị bỏ lỡ (không cứu khi đã đứt 2 ngày)', () => {
    expect(canFreeze({ [TWO_DAYS_AGO]: 30 }, NOW, 1)).toMatchObject({ allowed: true, gapDate: YESTERDAY });
    expect(canFreeze({}, NOW, 1).allowed).toBe(false);
  });

  it('hết lượt đóng băng thì không cho đóng băng', () => {
    expect(canFreeze({ [TWO_DAYS_AGO]: 30 }, NOW, 0).reason).toBe('no-freeze');
  });
});

describe('streak · bản đồ tuần', () => {
  it('trả 7 ngày từ thứ 2 tới chủ nhật', () => {
    const week = currentWeekMap({}, NOW);
    expect(week).toHaveLength(7);
    /* 2026-10-19 là thứ 2 ⇒ tuần bắt đầu đúng hôm đó */
    expect(week[0]!.date).toBe(TODAY);
  });
});
