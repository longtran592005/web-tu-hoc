import { XP_CODE_DIFFICULTY_MULTIPLIER, XP_LEVELS, XP_RULES } from './constants';
import { vnDateKey } from './vn-date';
import type { DateString, ID, XpComputation, XpEvent, XpRule, XpSource } from '@/types';

/**
 * **Máy tính XP và chống lạm dụng** (mốc 6, mục 1).
 *
 * Nguyên tắc cốt lõi — XP **chỉ** đến từ **hoạt động học hợp lệ**, không phải từ số lần bấm:
 *
 * 1. **Idempotent**: một sự kiện (cùng `id`) chỉ được cộng **một lần**.
 * 2. **Chỉ thời gian học hiệu quả**: nguồn `study-*` chỉ cộng khi ngày đó có đủ
 *    `minEffectiveMinutes` phút học hiệu quả (đếm từ `useStudyTracker`, không đếm từ lượt bấm).
 * 3. **Trần mỗi ngày** (theo ranh giới giờ Việt Nam): `dailyCapUnits` + `dailyCapXp`.
 * 4. **Ôn flashcard theo thẻ**: cùng một thẻ mỗi ngày chỉ tính một lần
 *    (`uniquePerItemPerDay`) ⇒ không ôn lặp lại cùng thẻ cho tối đa.
 * 5. **Bài code đạt**: cùng một bài chỉ cộng **một lần tổng cộng** (`uniquePerItemTotal`),
 *    XP theo độ khó, và **không có thưởng nếu đã xem lời giải** (quy ước Mốc 5).
 * 6. **Trắc nghiệm/kiểm tra đầu vào**: cùng một bài chỉ cộng một lần, không cộng lặp.
 * 7. **Ưu tiên nguồn**: khi nhiều nguồn cùng lúc, chỉ nguồn `priority` cao nhất trong ngày
 *    được tính ⇒ không cộng đôi (ví dụ phiên Pomodoro đang học tài liệu).
 *
 * Toàn bộ quy tắc đọc từ `XP_RULES` (cấu hình), nên thêm/quy tắc mới chỉ cần sửa bảng ở
 * `src/lib/constants.ts` và bổ sung unit test.
 */

export interface XpComputationOptions {
  /** Thời điểm hiện tại (mặc định: bây giờ) */
  now?: Date;
  /** Số phút học hiệu quả theo ngày (khoá = `vnDateKey`) */
  effectiveMinutesByDay?: Record<DateString, number>;
  /** Quy tắc XP thay thế (dùng cho test) */
  rules?: Record<XpSource, XpRule>;
  /** Tập id sự kiện đã xử lý trước đó (từ mock) */
  alreadyProcessedIds?: Iterable<ID>;
  /** Tổng XP đã có trước khi xử lý (để tính mốc lên cấp) */
  baseXp?: number;
}

/** Đối tượng tham chiếu của một sự kiện (dùng cho trần theo thẻ/bài) */
function itemIdOf(event: XpEvent): string | null {
  const value = event.metadata?.itemId;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Số "đơn vị" mà một sự kiện chiếm trong ngày (phút học, hoặc 1 cho mục/sự kiện) */
function unitsOf(rule: XpRule, event: XpEvent): number {
  if (rule.unit === 'minute') {
    const minutes = typeof event.metadata?.minutes === 'number' ? event.metadata.minutes : 0;
    return Math.max(1, Math.round(minutes));
  }
  return 1;
}

/** Giá trị XP của **một** sự kiện theo đúng quy tắc nguồn (chưa áp trần ngày) */
export function xpForEvent(rule: XpRule, event: XpEvent): number {
  if (!rule.enabled) return 0;

  switch (rule.unit) {
    case 'minute': {
      const minutes = typeof event.metadata?.minutes === 'number' ? event.metadata.minutes : 0;
      return minutes * rule.xpPerUnit;
    }
    case 'percentage': {
      const percentage = typeof event.metadata?.percentage === 'number' ? event.metadata.percentage : 0;
      return (percentage / 100) * rule.xpPerUnit;
    }
    case 'item':
      return rule.xpPerUnit;
    case 'event':
    default: {
      if (event.source === 'code-solved') {
        const difficulty = event.metadata?.difficulty;
        const multiplier =
          difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard'
            ? XP_CODE_DIFFICULTY_MULTIPLIER[difficulty]
            : 1;
        /* Mốc 5: đã xem lời giải ⇒ KHÔNG có thưởng */
        if (event.metadata?.solutionViewed === true) return 0;
        return rule.xpPerUnit * multiplier;
      }
      return rule.xpPerUnit;
    }
  }
}

/** Làm tròn XP về số nguyên, tối thiểu 0 */
export function roundXp(value: number): number {
  return Math.max(0, Math.round(value));
}

/** Xếp cấp độ từ tổng XP (đọc từ `XP_LEVELS`) */
export function levelOf(xp: number): number {
  let level: number = XP_LEVELS[0]?.level ?? 1;
  for (const entry of XP_LEVELS) {
    if (xp >= entry.minXp) level = entry.level;
  }
  return level;
}

/**
 * Tính XP từ một tập sự kiện **chưa xử lý**, trả về tổng XP và danh sách id đã xử lý.
 *
 * Sự kiện có `processed: true` hoặc nằm trong `alreadyProcessedIds` sẽ bị **bỏ qua**
 * (đây chính là cơ chế idempotent — mốc 6 gọi hàm này mỗi lần "đốt" sự kiện mới).
 */
export function computeXpFromEvents(
  events: XpEvent[],
  options: XpComputationOptions = {},
): XpComputation {
  const now = options.now ?? new Date();
  const rules = options.rules ?? XP_RULES;
  const effectiveMinutes = options.effectiveMinutesByDay ?? {};
  const processed = new Set<ID>(options.alreadyProcessedIds ?? []);
  const baseXp = Math.max(0, options.baseXp ?? 0);

  const skippedEventIds: ID[] = [];
  const processedEventIds: ID[] = [];
  const bySource = new Map<XpSource, { xp: number; capped: boolean; skipped: number }>();

  /** Số lần đã tính cho từng (nguồn, ngày, đối tượng) */
  const itemSeen = new Map<string, number>();
  /** Đối tượng đã tính tổng cộng (cho `uniquePerItemTotal`) */
  const countedItems = new Set<string>();

  /* Nhóm sự kiện theo ngày (giờ Việt Nam) để áp trần/ngày */
  const byDay = new Map<DateString, XpEvent[]>();
  for (const event of events) {
    if (!event) continue;
    const isProcessed = event.processed || processed.has(event.id);
    if (isProcessed) {
      skippedEventIds.push(event.id);
      continue;
    }
    const day = vnDateKey(new Date(event.createdAt || now));
    const bucket = byDay.get(day);
    if (bucket) bucket.push(event);
    else byDay.set(day, [event]);
  }

  const sortedDays = [...byDay.keys()].sort();
  let totalXp = 0;
  let runningXp = baseXp;
  const levelUps: XpComputation['levelUps'] = [];

  for (const day of sortedDays) {
    const dayEvents = byDay.get(day)!;
    /* Mức ưu tiên cao nhất trong ngày: chỉ nguồn đó được tính (chống cộng đôi). */
    const bestPriority = dayEvents.reduce((best, event) => {
      const rule = rules[event.source];
      return rule ? Math.max(best, rule.priority) : best;
    }, -1);

    for (const event of dayEvents) {
      const rule = rules[event.source];
      if (!rule) {
        skippedEventIds.push(event.id);
        continue;
      }

      const itemId = itemIdOf(event);
      const itemKey = `${event.source}:${itemId ?? ''}`;
      const fail = () => skippedEventIds.push(event.id);

      /* (1) Cùng đối tượng chỉ cộng một lần tổng cộng */
      if (rule.uniquePerItemTotal && itemId) {
        if (countedItems.has(itemKey)) {
          fail();
          continue;
        }
        countedItems.add(itemKey);
      }

      /* (2) Cùng đối tượng mỗi ngày chỉ cộng một lần */
      if (rule.uniquePerItemPerDay && itemId) {
        const key = `${day}:${itemKey}`;
        const seen = itemSeen.get(key) ?? 0;
        if (seen >= 1) {
          fail();
          continue;
        }
        itemSeen.set(key, seen + 1);
      }

      /* (3) Phải có đủ thời gian học hiệu quả trong ngày */
      if (rule.requireEffectiveStudyTime) {
        const minutes = effectiveMinutes[day] ?? 0;
        if (minutes < rule.minEffectiveMinutes) {
          fail();
          continue;
        }
      }

      /* (4) Nguồn không ưu tiên trong ngày này ⇒ bỏ qua */
      if (rule.priority < bestPriority) {
        fail();
        continue;
      }

      /* (5) Trần số đơn vị trong ngày */
      const unitsKey = `units:${event.source}:${day}`;
      const unitsSoFar = itemSeen.get(unitsKey) ?? 0;
      const units = unitsOf(rule, event);
      let value = xpForEvent(rule, event);
      let cappedByUnits = false;
      if (unitsSoFar + units > rule.dailyCapUnits) {
        const remaining = Math.max(0, rule.dailyCapUnits - unitsSoFar);
        value = rule.unit === 'minute' ? remaining * rule.xpPerUnit : 0;
        itemSeen.set(unitsKey, unitsSoFar + remaining);
        cappedByUnits = true;
        if (value <= 0) {
          fail();
          continue;
        }
      } else {
        itemSeen.set(unitsKey, unitsSoFar + units);
      }

      const rounded = roundXp(value);
      if (rounded <= 0) {
        fail();
        continue;
      }

      /* Trần XP theo nguồn + ngày (dailyCapXp): phần vượt trần không được trả */
      const bucket = bySource.get(event.source) ?? { xp: 0, capped: false, skipped: 0 };
      const remainingXp = rule.dailyCapXp - bucket.xp;
      if (remainingXp <= 0) {
        bucket.capped = true;
        fail();
        continue;
      }
      const payout = Math.min(rounded, remainingXp);
      if (payout < rounded || cappedByUnits) bucket.capped = true;
      bucket.xp += payout;
      bucket.xp = Math.min(bucket.xp, rule.dailyCapXp);
      bySource.set(event.source, bucket);

      totalXp += payout;
      runningXp += payout;
      processedEventIds.push(event.id);

      const fromLevel = levelOf(runningXp - payout);
      const toLevel = levelOf(runningXp);
      if (toLevel > fromLevel) levelUps.push({ fromLevel, toLevel, atXp: runningXp });
    }
  }

  return {
    totalXp,
    bySource: [...bySource.entries()].map(([source, value]) => ({ source, ...value })),
    skippedEventIds,
    processedEventIds,
    levelUps,
  };
}
