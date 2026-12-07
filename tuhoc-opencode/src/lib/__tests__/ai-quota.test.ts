import { describe, expect, it } from 'vitest';
import {
  addSavedToday,
  applyUsage,
  createQuotaState,
  fromAiQuota,
  isQuotaExhausted,
  nextResetAt,
  quotaDateString,
  quotaLevel,
  quotaUsedRatio,
  refreshQuotaDay,
  secondsUntilReset,
  toVietnamClock,
} from '../ai-quota';
import type { AiQuota } from '@/types';

/**
 * Quota AI phải tính theo NGÀY GIỜ VIỆT NAM (UTC+7) và làm mới lúc 00:00 giờ
 * Việt Nam. Bộ test này chốt đúng các mốc đó để UI, mock service và backend
 * không lệch nhau.
 */
describe('ai-quota · mốc ngày theo giờ Việt Nam (UTC+7)', () => {
  it('dịch sang đồng hồ Việt Nam bằng cách cộng 7 giờ', () => {
    const date = new Date('2026-03-10T01:30:00.000Z');
    expect(toVietnamClock(date).toISOString()).toBe('2026-03-10T08:30:00.000Z');
  });

  it('đổi ngày đúng tại 00:00 giờ Việt Nam (17:00 UTC hôm trước)', () => {
    expect(quotaDateString(new Date('2026-01-01T16:59:59.000Z'))).toBe('2026-01-01');
    expect(quotaDateString(new Date('2026-01-01T17:00:00.000Z'))).toBe('2026-01-02');
  });

  it('thời điểm làm mới là 00:00 giờ Việt Nam ngày kế tiếp', () => {
    expect(nextResetAt(new Date('2026-01-01T10:00:00.000Z')).toISOString()).toBe(
      '2026-01-01T17:00:00.000Z',
    );
    // 23:00 giờ Việt Nam ⇒ còn đúng 1 giờ.
    const state = createQuotaState({
      userId: 'usr_student_01',
      role: 'student',
      dailyLimit: 30,
      now: new Date('2026-01-01T16:00:00.000Z'),
    });
    expect(secondsUntilReset(state, new Date('2026-01-01T16:00:00.000Z'))).toBe(3_600);
  });
});

describe('ai-quota · trạng thái và trừ lượt', () => {
  it('tính số lượt còn lại và cờ hết lượt', () => {
    const state = createQuotaState({
      userId: 'usr_student_01',
      role: 'student',
      dailyLimit: 30,
      usedToday: 12,
      bonusFromBadges: 4,
      savedToday: 6,
    });
    expect(state.remaining).toBe(18);
    expect(state.savedToday).toBe(6);
    expect(state.exhausted).toBe(false);
    expect(isQuotaExhausted(state)).toBe(false);
  });

  it('trừ lượt không bao giờ vượt hạn mức và bật cờ hết lượt', () => {
    const state = createQuotaState({ userId: 'u', role: 'student', dailyLimit: 3, usedToday: 2 });
    const after = applyUsage(state, 5);
    expect(after.usedToday).toBe(3);
    expect(after.remaining).toBe(0);
    expect(after.exhausted).toBe(true);
    expect(isQuotaExhausted(after)).toBe(true);
    // Hàm thuần: trạng thái cũ không bị sửa.
    expect(state.usedToday).toBe(2);
  });

  it('cộng lượt tiết kiệm từ kênh miễn phí', () => {
    const state = createQuotaState({ userId: 'u', role: 'student', dailyLimit: 30, usedToday: 5 });
    expect(addSavedToday(state, 2).savedToday).toBe(2);
  });

  it('làm mới quota khi đã sang ngày mới theo giờ Việt Nam', () => {
    const morning = new Date('2026-01-01T02:00:00.000Z'); // 09:00 giờ VN
    const state = createQuotaState({ userId: 'u', role: 'student', dailyLimit: 30, usedToday: 9, now: morning });
    expect(state.quotaDate).toBe('2026-01-01');

    // 02:00 giờ VN ngày hôm sau ⇒ đã sang ngày mới.
    const nextDay = refreshQuotaDay(state, new Date('2026-01-01T19:00:00.000Z'));
    expect(nextDay.quotaDate).toBe('2026-01-02');
    expect(nextDay.usedToday).toBe(0);
    expect(nextDay.remaining).toBe(30);
    expect(nextDay.savedToday).toBe(0);
  });

  it('không làm mới khi vẫn trong cùng ngày', () => {
    const now = new Date('2026-01-01T02:00:00.000Z');
    const state = createQuotaState({ userId: 'u', role: 'student', dailyLimit: 30, usedToday: 9, now });
    const later = refreshQuotaDay(state, new Date('2026-01-01T10:00:00.000Z')); // 17:00 giờ VN cùng ngày
    expect(later.usedToday).toBe(9);
    expect(later.quotaDate).toBe('2026-01-01');
  });
});

describe('ai-quota · mức cảnh báo và tỉ lệ dùng', () => {
  it('xếp mức theo ngưỡng ≤20% và ≤5 lượt', () => {
    expect(quotaLevel({ remaining: 0, dailyLimit: 30 })).toBe('exhausted');
    expect(quotaLevel({ remaining: 3, dailyLimit: 30 })).toBe('critical');
    expect(quotaLevel({ remaining: 6, dailyLimit: 100 })).toBe('low');
    expect(quotaLevel({ remaining: 25, dailyLimit: 100 })).toBe('ok');
  });

  it('tính tỉ lệ đã dùng (0-1)', () => {
    expect(quotaUsedRatio({ usedToday: 15, dailyLimit: 30 })).toBe(0.5);
    expect(quotaUsedRatio({ usedToday: 40, dailyLimit: 30 })).toBe(1);
    expect(quotaUsedRatio({ usedToday: 3, dailyLimit: 0 })).toBe(0);
  });
});

describe('ai-quota · chuyển từ hợp đồng API', () => {
  const baseQuota: AiQuota = {
    userId: 'usr_student_01',
    role: 'student',
    dailyLimit: 30,
    usedToday: 12,
    remaining: 18,
    bonusFromBadges: 4,
    savedToday: 6,
    resetsAt: '2026-01-01T17:00:00.000Z',
    monthlyCostUsd: 0.42,
    monthlyCostLimitUsd: 5,
    freeChannelsAvailable: { faq: 17, cache: 25, forum: 10 },
  };

  it('giữ nguyên số lượt khi còn trong cùng ngày quota', () => {
    const state = fromAiQuota(baseQuota, new Date('2026-01-01T10:00:00.000Z'));
    expect(state.quotaDate).toBe('2026-01-01');
    expect(state.usedToday).toBe(12);
    expect(state.savedToday).toBe(6);
  });

  it('coi như đã làm mới khi hợp đồng API thuộc ngày trước', () => {
    const state = fromAiQuota(baseQuota, new Date('2026-01-02T10:00:00.000Z'));
    expect(state.usedToday).toBe(0);
    expect(state.savedToday).toBe(0);
    expect(state.remaining).toBe(30);
  });
});
