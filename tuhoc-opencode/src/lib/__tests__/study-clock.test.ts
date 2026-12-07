import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IDLE_PROMPT_SECONDS,
  READING_INTERACTION_WINDOW_MS,
  decideTick,
  type StudyClockInput,
} from '@/lib/study-clock';
import { appendSegment, computeEffectiveSeconds, coveragePercent, mergeSegments, sumSegments } from '@/lib/segments';
import type { StudyPauseReason, StudySessionState, WatchSegment } from '@/types';

/**
 * Kiểm thử lõi tính thời gian học hiệu quả bằng **fake timers** (mục 7).
 *
 * Bộ mô phỏng dưới đây chạy lại đúng vòng lặp 1 giây của `useStudyTracker`
 * (gọi `decideTick`, cộng giây, dựng đoạn đã xem) nhưng không cần DOM, nên ta
 * kiểm chứng được hành vi chống gian lận: không tính trùng khi tua lại, dừng khi
 * tab ẩn / mất focus, hỏi "Bạn còn đang học không?" rồi tự tạm dừng, và với tài
 * liệu đọc thì chỉ tính khi có tương tác trong 60 giây gần nhất.
 */

interface Simulation {
  state: StudySessionState;
  idleCountdown: number | null;
  lastActivityAt: number;
  /** Số giây được cộng vào "thời gian học" (đồng hồ thực tế lúc đang học) */
  countedSeconds: number;
  /** Vùng đã xem/đã đọc, chưa gộp */
  segments: WatchSegment[];
  reason: StudyPauseReason | null;
  /** Vị trí phát hiện tại trong media (giây, hoặc số trang với tài liệu đọc) */
  position: number;
  /** Thời lượng để cắt vùng đã xem (0 = chưa biết) */
  durationSeconds: number;
}

type TickEnv = Omit<StudyClockInput, 'now' | 'state' | 'lastActivityAt' | 'idleCountdown'>;

const BASE_ENV: TickEnv = {
  visible: true,
  focused: true,
  trackOnlyWhenFocused: false,
  playing: true,
  requireInteraction: false,
  idleTimeoutMs: 5 * 60_000,
};

function createSimulation(durationSeconds = 0): Simulation {
  return {
    state: 'active',
    idleCountdown: null,
    lastActivityAt: Date.now(),
    countedSeconds: 0,
    segments: [],
    reason: null,
    position: 0,
    durationSeconds,
  };
}

/** Thời gian thực sự đã học/đã xem, cắt theo thời lượng nội dung. */
function effectiveOf(sim: Simulation): number {
  return computeEffectiveSeconds(sim.segments, sim.durationSeconds);
}

/** Chạy đúng một nhịp 1 giây: đồng hồ hệ thống nhảy 1s rồi mới quyết định. */
function tick(sim: Simulation, env: TickEnv): void {
  vi.advanceTimersByTime(1_000);
  const now = Date.now();

  const decision = decideTick({
    now,
    state: sim.state,
    lastActivityAt: sim.lastActivityAt,
    idleCountdown: sim.idleCountdown,
    ...env,
  });

  if (decision.nextState) sim.state = decision.nextState;
  if (decision.nextCountdown !== undefined) sim.idleCountdown = decision.nextCountdown;
  sim.reason = decision.count ? null : decision.reason ?? null;

  if (!decision.count) return;

  sim.countedSeconds += 1;
  if (decision.resetActivity) sim.lastActivityAt = now;

  // Media tiến thêm 1 giây, ghi lại vùng đã xem (như tracker vẫn làm)
  if (env.playing) {
    sim.position += 1;
    sim.segments = appendSegment(sim.segments, { start: sim.position - 1, end: sim.position });
  }
}

function run(sim: Simulation, seconds: number, env: TickEnv = BASE_ENV): void {
  for (let index = 0; index < seconds; index += 1) tick(sim, env);
}

/** Người học bấm "Vẫn đang học", hoặc cuộn / lật trang / bôi đen (tài liệu đọc) */
function interact(sim: Simulation): void {
  sim.lastActivityAt = Date.now();
  if (sim.state === 'idle-warning') sim.state = 'active';
}

/** Chạy sẵn với fake timers cho mọi nhóm test có mô phỏng theo thời gian */
function useDeterministicClock(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-05T08:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });
}

describe('decideTick: các trường hợp cơ bản', () => {
  const now = 1_000_000;

  it('không tính khi chưa có phiên học', () => {
    expect(decideTick({ now, state: 'idle', lastActivityAt: now, idleCountdown: null, ...BASE_ENV }).count).toBe(
      false,
    );
  });

  it('không tính khi video đang tạm dừng, lý do là video-paused', () => {
    const decision = decideTick({
      now,
      state: 'active',
      lastActivityAt: now,
      idleCountdown: null,
      ...BASE_ENV,
      playing: false,
    });
    expect(decision.count).toBe(false);
    expect(decision.reason).toBe('video-paused');
  });

  it('không tính khi tab bị ẩn', () => {
    const decision = decideTick({
      now,
      state: 'active',
      lastActivityAt: now,
      idleCountdown: null,
      ...BASE_ENV,
      visible: false,
    });
    expect(decision.count).toBe(false);
    expect(decision.reason).toBe('hidden-tab');
  });

  it('không tính khi mất focus và bật chế độ chỉ tính tab đang chọn', () => {
    const decision = decideTick({
      now,
      state: 'active',
      lastActivityAt: now,
      idleCountdown: null,
      ...BASE_ENV,
      trackOnlyWhenFocused: true,
      focused: false,
    });
    expect(decision.count).toBe(false);
    expect(decision.reason).toBe('window-blur');
  });

  it('vẫn tính khi mất focus nếu không bật chế độ chỉ tính tab đang chọn', () => {
    const decision = decideTick({
      now,
      state: 'active',
      lastActivityAt: now,
      idleCountdown: null,
      ...BASE_ENV,
      trackOnlyWhenFocused: false,
      focused: false,
    });
    expect(decision.count).toBe(true);
  });
});

describe('đếm thời gian học theo từng giây', () => {
  useDeterministicClock();

  it('60 nhịp phát liên tục = 60 giây, gộp thành một đoạn', () => {
    const sim = createSimulation(600);
    run(sim, 60);

    expect(sim.countedSeconds).toBe(60);
    expect(sim.segments).toEqual([{ start: 0, end: 60 }]);
    expect(effectiveOf(sim)).toBe(60);
    expect(sim.reason).toBeNull();
  });

  it('tua lại: vẫn tính thời gian bỏ ra, nhưng phần xem lại không tăng độ phủ', () => {
    const sim = createSimulation(600);
    run(sim, 60);
    // Tua về giây 20 rồi xem tiếp
    sim.position = 20;
    run(sim, 60);

    // Đồng hồ học: 120 giây bỏ ra thật
    expect(sim.countedSeconds).toBe(120);
    // Độ phủ duy nhất: 0–60 ∪ 20–80 = 0–80
    expect(sumSegments(sim.segments)).toBe(80);
    expect(mergeSegments(sim.segments)).toEqual([{ start: 0, end: 80 }]);
    expect(effectiveOf(sim)).toBe(80);
  });

  it('tua nhanh không được tính là đã xem', () => {
    const sim = createSimulation(1_000);
    run(sim, 10);
    // Tua tới giây 900 rồi xem tiếp 10 giây
    sim.position = 900;
    run(sim, 10);

    expect(sim.countedSeconds).toBe(20);
    expect(sumSegments(sim.segments)).toBe(20);
    expect(coveragePercent(sim.segments, sim.durationSeconds)).toBe(2);
  });

  it('không tính giây nào khi tab bị ẩn và tính lại khi quay lại tab', () => {
    const sim = createSimulation(600);
    run(sim, 10);
    run(sim, 30, { ...BASE_ENV, visible: false });
    expect(sim.countedSeconds).toBe(10);
    expect(sim.reason).toBe('hidden-tab');

    run(sim, 5);
    expect(sim.countedSeconds).toBe(15);
    expect(sim.reason).toBeNull();
  });

  it('không tính khi mất focus (nếu bật cài đặt chỉ tính tab đang chọn)', () => {
    const sim = createSimulation(600);
    const env: TickEnv = { ...BASE_ENV, trackOnlyWhenFocused: true };

    run(sim, 10, env);
    run(sim, 20, { ...env, focused: false });
    expect(sim.countedSeconds).toBe(10);
    expect(sim.reason).toBe('window-blur');

    run(sim, 5, env);
    expect(sim.countedSeconds).toBe(15);
  });

  it('chỉ đạt 80% độ phủ khi đã xem đủ thời lượng (không tính khoảng tua qua)', () => {
    const sim = createSimulation(100);
    run(sim, 50);
    expect(coveragePercent(sim.segments, sim.durationSeconds)).toBe(50);

    // Tua thẳng tới cuối và xem 30 giây cuối
    sim.position = 70;
    run(sim, 30);
    expect(coveragePercent(sim.segments, sim.durationSeconds)).toBe(80);
  });
});

describe('phát hiện không tương tác (idle)', () => {
  useDeterministicClock();

  it('đang phát liên tục thì không bao giờ bị coi là bỏ học', () => {
    const sim = createSimulation(600);
    run(sim, 400, { ...BASE_ENV, idleTimeoutMs: 10_000 });

    expect(sim.state).toBe('active');
    expect(sim.countedSeconds).toBe(400);
    expect(sim.reason).toBeNull();
  });

  it('tạm dừng video rồi bỏ đi: sau ngưỡng thì hỏi "Bạn còn đang học không?"', () => {
    const sim = createSimulation(600);
    const env: TickEnv = { ...BASE_ENV, playing: false, idleTimeoutMs: 10_000 };

    run(sim, 10, env);
    expect(sim.state).toBe('active');
    expect(sim.countedSeconds).toBe(0);
    expect(sim.reason).toBe('video-paused');

    run(sim, 1, env);
    expect(sim.state).toBe('idle-warning');
    expect(sim.idleCountdown).toBe(IDLE_PROMPT_SECONDS);
    expect(sim.reason).toBe('no-interaction');
    expect(sim.countedSeconds).toBe(0);
  });

  it('bấm "Vẫn đang học" thì tiếp tục ghi nhận', () => {
    const sim = createSimulation(600);
    const env: TickEnv = { ...BASE_ENV, idleTimeoutMs: 10_000 };

    run(sim, 5, env);
    run(sim, 11, { ...env, playing: false });
    expect(sim.state).toBe('idle-warning');

    interact(sim);
    expect(sim.state).toBe('active');

    run(sim, 5, env);
    expect(sim.countedSeconds).toBe(10);
  });

  it('không phản hồi trong 60 giây thì tự động tạm dừng với lý do idle', () => {
    const sim = createSimulation(600);
    const env: TickEnv = { ...BASE_ENV, playing: false, idleTimeoutMs: 10_000 };

    run(sim, 11, env);
    expect(sim.state).toBe('idle-warning');

    run(sim, IDLE_PROMPT_SECONDS - 1, env);
    expect(sim.state).toBe('idle-warning');
    expect(sim.idleCountdown).toBe(1);

    run(sim, 1, env);
    expect(sim.state).toBe('paused');
    expect(sim.reason).toBe('idle');

    run(sim, 30, env);
    expect(sim.state).toBe('paused');
    expect(sim.countedSeconds).toBe(0);
  });

  it('đang hỏi mà tab bị ẩn thì không ghi nhận thêm', () => {
    const sim = createSimulation(600);
    const env: TickEnv = { ...BASE_ENV, playing: false, idleTimeoutMs: 10_000 };
    run(sim, 11, env);
    expect(sim.state).toBe('idle-warning');

    run(sim, 5, env);
    const before = sim.countedSeconds;
    run(sim, 20, { ...env, visible: false });
    expect(sim.countedSeconds).toBe(before);
    expect(sim.reason).toBe('hidden-tab');
  });
});

describe('tài liệu đọc (PDF): chỉ tính khi có tương tác trong 60 giây gần nhất', () => {
  useDeterministicClock();

  const pdfEnv: TickEnv = { ...BASE_ENV, requireInteraction: true };

  it('trong cửa sổ tương tác thì vẫn tính giờ đọc', () => {
    const sim = createSimulation(30);
    run(sim, 59, pdfEnv);

    expect(sim.countedSeconds).toBe(59);
    expect(sim.reason).toBeNull();
  });

  it('ngừng tính khi bỏ đọc quá 60 giây dù tab vẫn mở', () => {
    const sim = createSimulation(30);
    run(sim, Math.floor(READING_INTERACTION_WINDOW_MS / 1_000) + 2, pdfEnv);

    expect(sim.countedSeconds).toBe(Math.floor(READING_INTERACTION_WINDOW_MS / 1_000));
    expect(sim.reason).toBe('no-interaction');

    const before = sim.countedSeconds;
    run(sim, 10, pdfEnv);
    expect(sim.countedSeconds).toBe(before);

    // Cuộn / lật trang → có tương tác mới → tính tiếp 60 giây nữa
    interact(sim);
    run(sim, 3, pdfEnv);
    expect(sim.countedSeconds).toBe(before + 3);
    expect(sim.reason).toBeNull();
  });

  it('không tự gia hạn cửa sổ: tương tác thật mới là điều kiện đếm', () => {
    const sim = createSimulation(30);
    run(sim, 30, pdfEnv);
    expect(sim.lastActivityAt).toBe(Date.now() - 30_000);
  });

  it('ngưỡng không tương tác của phiên được xét trước cửa sổ đọc', () => {
    const sim = createSimulation(30);
    run(sim, 6, { ...pdfEnv, idleTimeoutMs: 5_000 });

    expect(sim.state).toBe('idle-warning');
    expect(sim.reason).toBe('no-interaction');
  });
});
