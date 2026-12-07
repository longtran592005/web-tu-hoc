import { describe, expect, it } from 'vitest';
import { XP_RULES } from '@/lib/constants';
import { computeXpFromEvents, levelOf, roundXp, xpForEvent } from '@/lib/xp';
import type { XpEvent } from '@/types';

/**
 * Kiểm thử **mọi quy tắc chống lạm dụng** của XP (mốc 6, mục 1 & mục 10).
 */

function event(overrides: Partial<XpEvent> & Pick<XpEvent, 'id' | 'source'>): XpEvent {
  return {
    userId: 'usr_student_01',
    label: 'Sự kiện',
    amount: 0,
    validatedByStudyTime: false,
    createdAt: '2026-10-19T02:00:00.000Z',
    ...overrides,
  };
}

const DAY = '2026-10-19';

describe('xp · idempotent', () => {
  it('cùng một sự kiện chỉ được cộng một lần', () => {
    const events = [
      event({ id: 'ev1', source: 'code-solved', metadata: { itemId: 'cp_c_01' } }),
      event({ id: 'ev1', source: 'code-solved', metadata: { itemId: 'cp_c_01' } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.processedEventIds).toEqual(['ev1']);
    expect(result.totalXp).toBe(XP_RULES['code-solved'].xpPerUnit);
  });

  it('bỏ qua sự kiện đã nằm trong alreadyProcessedIds', () => {
    const events = [event({ id: 'ev1', source: 'code-solved', metadata: { itemId: 'cp_c_01' } })];
    const result = computeXpFromEvents(events, {
      now: new Date('2026-10-19T02:00:00Z'),
      alreadyProcessedIds: ['ev1'],
    });
    expect(result.totalXp).toBe(0);
    expect(result.skippedEventIds).toContain('ev1');
  });

  it('bỏ qua sự kiện đã có processed: true', () => {
    const events = [event({ id: 'ev1', source: 'code-solved', processed: true, metadata: { itemId: 'cp_c_01' } })];
    expect(computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') }).totalXp).toBe(0);
  });
});

describe('xp · chỉ tính theo thời gian học hiệu quả', () => {
  it('study-video KHÔNG cộng khi ngày đó không có thời gian học hiệu quả', () => {
    const events = [event({ id: 'ev1', source: 'study-video', metadata: { minutes: 30 } })];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.totalXp).toBe(0);
    expect(result.skippedEventIds).toContain('ev1');
  });

  it('study-video cộng đúng khi đủ ngưỡng phút hiệu quả', () => {
    const events = [event({ id: 'ev1', source: 'study-video', metadata: { minutes: 30 } })];
    const result = computeXpFromEvents(events, {
      now: new Date('2026-10-19T02:00:00Z'),
      effectiveMinutesByDay: { [DAY]: 20 },
    });
    expect(result.totalXp).toBe(60);
  });

  it('áp trần số phút/ngày (dailyCapUnits)', () => {
    const events = [event({ id: 'ev1', source: 'study-document', metadata: { minutes: 500 } })];
    const result = computeXpFromEvents(events, {
      now: new Date('2026-10-19T02:00:00Z'),
      effectiveMinutesByDay: { [DAY]: 500 },
    });
    const rule = XP_RULES['study-document'];
    expect(result.totalXp).toBe(rule.dailyCapUnits * rule.xpPerUnit);
    expect(result.bySource[0]?.capped).toBe(true);
  });

  it('không cộng đôi: chỉ nguồn có priority cao nhất trong ngày được tính', () => {
    const events = [
      event({ id: 'ev1', source: 'study-video', metadata: { minutes: 30 } }),
      event({ id: 'ev2', source: 'daily-quest', metadata: { itemId: 'daily-code' } }),
    ];
    const result = computeXpFromEvents(events, {
      now: new Date('2026-10-19T02:00:00Z'),
      effectiveMinutesByDay: { [DAY]: 30 },
    });
    /* daily-quest có priority 1 < study-video (10) nên bị bỏ qua */
    expect(result.totalXp).toBe(60);
    expect(result.skippedEventIds).toContain('ev2');
  });
});

describe('xp · ôn flashcard theo thẻ', () => {
  it('cùng một thẻ mỗi ngày chỉ được tính một lần', () => {
    const events = [
      event({ id: 'ev1', source: 'flashcard-review', metadata: { itemId: 'card_1' } }),
      event({ id: 'ev2', source: 'flashcard-review', metadata: { itemId: 'card_1' } }),
      event({ id: 'ev3', source: 'flashcard-review', metadata: { itemId: 'card_2' } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.totalXp).toBe(XP_RULES['flashcard-review'].xpPerUnit * 2);
    expect(result.skippedEventIds).toEqual(['ev2']);
  });

  it('cùng thẻ ở hai ngày khác nhau thì được tính hai lần', () => {
    const events = [
      event({ id: 'ev1', source: 'flashcard-review', createdAt: '2026-10-18T02:00:00Z', metadata: { itemId: 'card_1' } }),
      event({ id: 'ev2', source: 'flashcard-review', createdAt: '2026-10-19T02:00:00Z', metadata: { itemId: 'card_1' } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.totalXp).toBe(XP_RULES['flashcard-review'].xpPerUnit * 2);
  });
});

describe('xp · bài code', () => {
  it('cùng một bài chỉ cộng một lần dù đạt nhiều lần', () => {
    const events = [
      event({ id: 'ev1', source: 'code-solved', metadata: { itemId: 'cp_c_01' } }),
      event({ id: 'ev2', source: 'code-solved', metadata: { itemId: 'cp_c_01' } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.totalXp).toBe(XP_RULES['code-solved'].xpPerUnit);
  });

  it('XP theo độ khó (khó hơn nhiều XP hơn)', () => {
    const easy = xpForEvent(XP_RULES['code-solved'], event({ id: 'a', source: 'code-solved', metadata: { difficulty: 'easy' } }));
    const hard = xpForEvent(XP_RULES['code-solved'], event({ id: 'b', source: 'code-solved', metadata: { difficulty: 'hard' } }));
    expect(hard).toBeGreaterThan(easy);
  });

  it('KHÔNG có thưởng khi đã xem lời giải', () => {
    const events = [
      event({ id: 'ev1', source: 'code-solved', metadata: { itemId: 'cp_c_01', solutionViewed: true } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.totalXp).toBe(0);
  });
});

describe('xp · trắc nghiệm / nộp lặp', () => {
  it('cùng một bài trắc nghiệm chỉ cộng một lần', () => {
    const events = [
      event({ id: 'ev1', source: 'quiz-pass', metadata: { itemId: 'quiz_1' } }),
      event({ id: 'ev2', source: 'quiz-pass', metadata: { itemId: 'quiz_1' } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    expect(result.totalXp).toBe(XP_RULES['quiz-pass'].xpPerUnit);
  });

  it('trần XP/ngày của cùng một nguồn', () => {
    const events = [
      event({ id: 'ev1', source: 'roadmap-item', metadata: { itemId: 'item_1' } }),
      event({ id: 'ev2', source: 'roadmap-item', metadata: { itemId: 'item_2' } }),
      event({ id: 'ev3', source: 'roadmap-item', metadata: { itemId: 'item_3' } }),
      event({ id: 'ev4', source: 'roadmap-item', metadata: { itemId: 'item_4' } }),
      event({ id: 'ev5', source: 'roadmap-item', metadata: { itemId: 'item_5' } }),
      event({ id: 'ev6', source: 'roadmap-item', metadata: { itemId: 'item_6' } }),
      event({ id: 'ev7', source: 'roadmap-item', metadata: { itemId: 'item_7' } }),
    ];
    const result = computeXpFromEvents(events, { now: new Date('2026-10-19T02:00:00Z') });
    const rule = XP_RULES['roadmap-item'];
    expect(result.totalXp).toBe(rule.dailyCapUnits * rule.xpPerUnit);
  });
});

describe('xp · cấp độ', () => {
  it('xếp cấp đúng theo đường cong', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(99)).toBe(1);
    expect(levelOf(100)).toBe(2);
    expect(levelOf(100_000)).toBe(10);
  });

  it('bắt được mốc lên cấp khi cộng XP', () => {
    const events = [
      event({ id: 'ev1', source: 'code-solved', metadata: { itemId: 'cp_c_01' } }),
      event({ id: 'ev2', source: 'code-solved', metadata: { itemId: 'cp_c_02' } }),
    ];
    const result = computeXpFromEvents(events, {
      now: new Date('2026-10-19T02:00:00Z'),
      baseXp: 60,
    });
    expect(result.totalXp).toBeGreaterThan(0);
    expect(result.levelUps.length).toBeGreaterThan(0);
  });

  it('làm tròn XP và không bao giờ âm', () => {
    expect(roundXp(1.4)).toBe(1);
    expect(roundXp(1.6)).toBe(2);
    expect(roundXp(-5)).toBe(0);
  });
});
