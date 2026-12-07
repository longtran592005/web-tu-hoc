import { beforeEach, describe, expect, it } from 'vitest';
import { resetMockDb, db } from '../db';
import {
  buildLeaderboard,
  buildQuests,
  claimQuest,
  ensureGamificationHydrated,
  freezeDayTarget,
  gamificationStateOf,
  processPendingEvents,
  resetGamificationForUser,
  setLeaderboardAnonymous,
  currentStreak,
} from '../gamification-store';
import { dayOffset } from '../mock-utils';
import { vnDateKey } from '@/lib/vn-date';
import { mockAuthUsers } from '../data/users';
import type { LearningEvent } from '@/types';

/**
 * Kiểm thử **động cơ trò chơi hoá** (mốc 6, mục 1):
 *  - tiêu thụ sự kiện học tập chỉ MỘT lần (idempotent);
 *  - chống lạm dụng (xem lời giải ⇒ 0 XP; trần theo nguồn);
 *  - **cách ly dữ liệu giữa hai tài khoản** (yêu cầu bắt buộc của mốc 6);
 *  - đóng băng streak; bảng xếp hạng loại giảng viên + ẩn danh;
 *  - nhiệm vụ chỉ nhận thưởng một lần.
 */

let eventSeq = 0;

function emit(type: LearningEvent['type'], payload: Record<string, string | number | boolean>, daysAgo = 0, userId = 'usr_student_01'): LearningEvent {
  eventSeq += 1;
  return {
    id: `levT_${eventSeq}`,
    type,
    userId,
    conceptIds: [],
    payload,
    /* Hôm nay: lùi 5 phút (luôn online ở quá khứ, kể cả khi test chạy buổi sáng sớm);
       ngày trước đó: 10:00 của ngày đó */
    occurredAt:
      daysAgo > 0
        ? dayOffset(-daysAgo, 10, 0).toISOString()
        : new Date(Date.now() - 5 * 60_000).toISOString(),
    processed: false,
  };
}

/** Trạng thái trắng: không sự kiện, không phiên học, không trạng thái gamification */
function cleanSlate(): void {
  resetMockDb();
  db.gamificationByUser = {};
  db.gamification = null;
  db.learningEvents = [];
  db.studySessions = [];
  db.codeProblemStates = {};
}

beforeEach(() => {
  cleanSlate();
});

describe('gamification-store · tiêu thụ sự kiện học tập', () => {
  it('bài code đạt KHÔNG xem lời giải ⇒ +60 XP và chỉ cộng một lần (idempotent)', () => {
    db.learningEvents = [emit('code-solved', { problemId: 'cp_01', difficulty: 'medium', solutionViewed: false })];

    const first = processPendingEvents(new Date());
    expect(first.xpGained).toBe(60);
    expect(first.totalXp).toBe(60);

    /* Gọi lại: sự kiện đã processed ⇒ không cộng lặp */
    const second = processPendingEvents(new Date());
    expect(second.xpGained).toBe(0);
    expect(gamificationStateOf().totalXp).toBe(60);
  });

  it('bài code đạt NHƯNG đã xem lời giải ⇒ 0 XP (chống gian lận)', () => {
    db.learningEvents = [emit('code-solved', { problemId: 'cp_02', difficulty: 'hard', solutionViewed: true })];

    const result = processPendingEvents(new Date());
    expect(result.xpGained).toBe(0);
    expect(gamificationStateOf().totalXp).toBe(0);
  });

  it('trần XP theo nguồn: 6 bài code trong một ngày chỉ được 180 XP', () => {
    db.learningEvents = Array.from({ length: 6 }, (_, index) =>
      emit('code-solved', { problemId: `cp_cap_${index}`, difficulty: 'medium', solutionViewed: false }),
    );

    const result = processPendingEvents(new Date());
    expect(result.xpGained).toBe(180);
  });

  it('quiz điểm tuyệt đối ⇒ thưởng quiz-perfect (30 XP), mỗi bài một lần', () => {
    db.learningEvents = [
      emit('quiz-submit', { attemptId: 'qa_1', scorePercent: 100, passed: true, title: 'Kiểm tra khái niệm' }),
    ];

    const result = processPendingEvents(new Date());
    expect(result.xpGained).toBe(30);
    expect(gamificationStateOf().recentXpEvents[0]?.source).toBe('quiz-perfect');
  });

  it('phiên học hiệu quả 45 phút ⇒ XP học liệu theo phút (trần 240 phút/ngày)', () => {
    db.studySessions = [
      {
        id: 'ss_engine_1',
        userId: 'usr_student_01',
        resourceId: 'doc_dsa_textbook',
        resourceTitle: 'Giáo trình CTDL&GT',
        resourceType: 'document',
        startedAt: dayOffset(0, 8).toISOString(),
        activeSeconds: 45 * 60,
        pausedSeconds: 0,
        positionStart: 1,
        positionEnd: 20,
        xpEarned: 0,
        device: 'desktop',
        completionPercent: 12,
      },
    ];

    const result = processPendingEvents(new Date());
    expect(result.xpGained).toBe(90); /* 45 phút × 2 XP/phút (study-document) */
    /* Lần sau không cộng lại */
    expect(processPendingEvents(new Date()).xpGained).toBe(0);
  });

  it('code-run / code-hint không có XP (chống spam chạy code)', () => {
    db.learningEvents = [
      emit('code-run', { problemId: 'cp_03' }),
      emit('code-hint', { problemId: 'cp_03' }),
    ];
    const result = processPendingEvents(new Date());
    expect(result.xpGained).toBe(0);
    expect(db.learningEvents.every((event) => event.processed)).toBe(true);
  });

  it('pomodoro-complete KHÔNG cộng XP và KHÔNG lẫn vào phút hiệu quả (tránh đếm kép với video/PDF)', () => {
    /* Phiên xem video chỉ 3 phút — dưới ngưỡng hiệu quả 5 phút ⇒ đặc tả cho 0 XP.
       Nếu Pomodoro 45 phút bị gộp vào "phút học hiệu quả" thì 3 + 45 ≥ 5 và
       video bất nhiệm được cộng XP ⇒ kiểm nghiệm loại trừ bằng kết quả 0. */
    db.studySessions = [
      {
        id: 'ss_video_3',
        userId: 'usr_student_01',
        resourceId: 'vid_ub',
        resourceTitle: 'Video bài giảng Đệ quy',
        resourceType: 'video',
        startedAt: dayOffset(0, 8).toISOString(),
        activeSeconds: 3 * 60,
        pausedSeconds: 0,
        positionStart: 1,
        positionEnd: 2,
        xpEarned: 0,
        device: 'desktop',
        completionPercent: 8,
      },
    ];
    db.learningEvents = [emit('pomodoro-complete', { minutes: 45, completed: true })];

    const result = processPendingEvents(new Date());
    expect(result.xpGained).toBe(0);
    /* Isolation: hết hàng sự kiện + phiên đều đã processed — thử lại vẫn 0 */
    expect(processPendingEvents(new Date()).xpGained).toBe(0);
  });
});

describe('gamification-store · cách ly dữ liệu giữa tài khoản', () => {
  it('tài khoản A cộng XP ⇒ tài khoản B bắt đầu từ 0 và không thấy XP của A', () => {
    /* AExam: sinh viên 01 giải bài code được 60 XP */
    db.learningEvents = [emit('code-solved', { problemId: 'cp_a1', solutionViewed: false }, 0, 'usr_student_01')];
    db.currentUserId = 'usr_student_01';
    const result = processPendingEvents(new Date());
    expect(result.totalXp).toBe(60);

    /* Đổi sang tài khoản B (mô phỏng nút "mở vai trò demo khác") */
    db.currentUserId = 'usr_student_02';
    ensureGamificationHydrated();
    const resultB = processPendingEvents(new Date());
    expect(resultB.totalXp).toBe(0);
    expect(gamificationStateOf().totalXp).toBe(0);

    /* Đổi lại A: XP của A vẫn còn nguyên */
    db.currentUserId = 'usr_student_01';
    ensureGamificationHydrated();
    expect(gamificationStateOf().totalXp).toBe(60);
  });

  it('trạng thái theo tài khoản lưu riêng trong gamificationByUser', () => {
    db.learningEvents = [
      emit('code-solved', { problemId: 'cp_iso_1', solutionViewed: false }, 0, 'usr_student_01'),
      emit('code-solved', { problemId: 'cp_iso_2', solutionViewed: false }, 0, 'usr_student_09'),
    ];
    db.currentUserId = 'usr_student_01';
    processPendingEvents(new Date());
    db.currentUserId = 'usr_student_09';
    processPendingEvents(new Date());

    expect(db.gamificationByUser['usr_student_01']?.totalXp).toBe(60);
    expect(db.gamificationByUser['usr_student_09']?.totalXp).toBe(60);
    expect(Object.keys(db.gamificationByUser)).toHaveLength(2);
  });
});

describe('gamification-store · streak và đóng băng (giờ Việt Nam)', () => {
  it('streak vẫn còn khi hôm qua bỏ lỡ một ngày ⇒ được đóng băng', () => {
    /* Học 30 phút vào hôm kia; hôm qua và hôm nay chưa học */
    db.studySessions = [
      {
        id: 'ss_streak_1',
        userId: 'usr_student_01',
        resourceId: 'doc_c_textbook',
        resourceTitle: 'Giáo trình Lập trình C',
        resourceType: 'document',
        startedAt: dayOffset(-2, 15).toISOString(),
        activeSeconds: 30 * 60,
        pausedSeconds: 0,
        positionStart: 0,
        positionEnd: 3,
        xpEarned: 0,
        device: 'desktop',
        completionPercent: 15,
      },
    ];

    const before = currentStreak(new Date());
    expect(before.current).toBe(0);

    const freeze = freezeDayTarget(new Date());
    expect(freeze.ok).toBe(true);
    expect(freeze.date).toBe(vnDateKey(dayOffset(-1, 12)));

    /* Sau khi đóng băng: hôm qua được tính là đã học */
    const after = currentStreak(new Date());
    expect(after.current).toBeGreaterThan(0);
  });

  it('hết lượt đóng băng trong tháng thì từ chối', () => {
    const month = vnDateKey(new Date()).slice(0, 7);
    db.gamificationByUser = {
      usr_student_01: {
        version: 1,
        processedEventIds: [],
        processedSessionIds: [],
        totalXp: 0,
        xpByDay: {},
        claimedQuestIds: [],
        earnedBadgeCodes: {},
        recentXpEvents: [],
        leaderboardAnonymous: null,
        freezeUsedByMonth: { [month]: 2 },
        userId: 'usr_student_01',
      },
    };
    db.studySessions = [
      {
        id: 'ss_streak_2',
        userId: 'usr_student_01',
        resourceId: 'doc_c_textbook',
        resourceTitle: 'Giáo trình Lập trình C',
        resourceType: 'document',
        startedAt: dayOffset(-2, 15).toISOString(),
        activeSeconds: 30 * 60,
        pausedSeconds: 0,
        positionStart: 0,
        positionEnd: 3,
        xpEarned: 0,
        device: 'desktop',
        completionPercent: 15,
      },
    ];

    const freeze = freezeDayTarget(new Date());
    expect(freeze.ok).toBe(false);
    expect(freeze.message).toContain('hết lượt');
  });
});

describe('gamification-store · bảng xếp hạng', () => {
  it('loại giảng viên & admin; luôn có hạng của chính mình', () => {
    const leaderboard = buildLeaderboard('class', 'week', new Date());
    const teacherIds = new Set(mockAuthUsers.filter((user) => user.role !== 'student').map((user) => user.id));

    expect(leaderboard.entries.length).toBe(mockAuthUsers.filter((user) => user.role === 'student').length);
    expect(leaderboard.entries.some((entry) => teacherIds.has(entry.userId))).toBe(false);
    expect(leaderboard.currentUserEntry?.isCurrentUser).toBe(true);
  });

  it('người chọn ẩn danh thì người khác chỉ thấy tên che, nhưng hạng của mình vẫn hiện', () => {
    setLeaderboardAnonymous(true);
    const leaderboard = buildLeaderboard('class', 'week', new Date());
    const mine = leaderboard.currentUserEntry;
    expect(mine?.anonymous).toBe(true);
    /* Hạng của chính mình dùng LƯỚC trong src không phải tên che */
    expect(leaderboard.entries.filter((entry) => entry.anonymous && !entry.isCurrentUser).length).toBeGreaterThan(0);
    /* Tuỳ chọn được ghi nhớ */
    const snapshot = gamificationStateOf();
    expect(snapshot.leaderboardAnonymous).toBe(true);
  });

  /* ---- Mốc 6.1: tuỳ chọn ẩn danh PHẢI sống sót khi người khác mở trang mới ---- */
  it('A bật ẩn danh ⇒ B ở phiên khác (in-memory trống) vẫn thấy A bị che; A tắt lại thì thấy tên thật', () => {
    /* A bật ẩn danh (ghi vào kho dùng chung theo tài khoản) */
    setLeaderboardAnonymous(true);
    expect(gamificationStateOf().leaderboardAnonymous).toBe(true);

    /* Giả lập "B mở trang mới": xoá sạch in-memory (hydration + map) nhưng
       GIỮ nguyên localStorage — tuỳ chọn của A nằm ở kho dùng chung. */
    resetGamificationForUser('usr_student_01');
    db.gamificationByUser = {};
    db.currentUserId = 'usr_student_02';
    resetGamificationForUser('usr_student_02');

    let leaderboard = buildLeaderboard('class', 'week', new Date());
    const peerA = leaderboard.entries.find((entry) => entry.userId === 'usr_student_01');
    expect(peerA?.anonymous).toBe(true); // A bị che dù B chưa từng lưu dữ liệu gì
    const mineRow = leaderboard.entries.find((entry) => entry.userId === 'usr_student_02');
    expect(mineRow?.anonymous).toBe(false);

    /* A tắt ẩn danh lại ⇒ B thấy tên thật của A quay về */
    db.currentUserId = 'usr_student_01';
    resetGamificationForUser('usr_student_02');
    setLeaderboardAnonymous(false);
    db.currentUserId = 'usr_student_02';
    resetGamificationForUser('usr_student_01');
    db.gamificationByUser = {};
    leaderboard = buildLeaderboard('class', 'week', new Date());
    const peerAVisible = leaderboard.entries.find((entry) => entry.userId === 'usr_student_01');
    expect(peerAVisible?.anonymous).toBe(false);
    expect(peerAVisible?.fullName).toContain('Tr'); // tên thật của A xuất hiện lại

    /* Khôi phục người dùng mặc định của test file (các test sau đọc với A);
       bật lại hydration của A để test kế tiếp không bị nạp đè db.learningEvents */
    db.currentUserId = 'usr_student_01';
    resetGamificationForUser('usr_student_02');
    ensureGamificationHydrated();
  });

  it('hạng theo XP tuần: XP của chính mình được tính đúng từ sự kiện', () => {
    /* Sinh viên 01 đạt 3 bài code = 180 XP trong tuần này */
    db.learningEvents = Array.from({ length: 3 }, (_, index) =>
      emit('code-solved', { problemId: `cp_rank_${index}`, solutionViewed: false }),
    );
    processPendingEvents(new Date());

    const leaderboard = buildLeaderboard('class', 'week', new Date());
    const mine = leaderboard.currentUserEntry;
    expect(mine?.xp).toBe(180);
    /* Có ít nhất một bạn học; hạng tính theo XP giảm dần */
    const higher = leaderboard.entries.filter((entry) => !entry.isCurrentUser && entry.xp > 180).length;
    expect(mine?.rank).toBe(higher + 1);
  });
});

describe('gamification-store · nhiệm vụ', () => {
  it('nhiệm vụ ngày hoàn thành và chỉ nhận thưởng một lần', () => {
    db.learningEvents = [
      emit('code-submit', { problemId: 'cp_q1' }),
      emit('code-submit', { problemId: 'cp_q1' }),
    ];
    processPendingEvents(new Date());

    const board = buildQuests(new Date());
    const todayKey = vnDateKey(new Date());
    const codeQuest = board.daily.find((quest) => quest.id === `daily-code:${todayKey}`);
    expect(codeQuest?.completed).toBe(true);

    const claim = claimQuest(codeQuest!.id, new Date());
    expect(claim.questId).toBe(`daily-code:${todayKey}`);
    expect(claim.xpEarned).toBe(20);
    expect(gamificationStateOf().claimedQuestIds).toContain(`daily-code:${todayKey}`);

    /* Nhận lần 2: từ chối với lỗi 409 */
    expect(() => claimQuest(codeQuest!.id, new Date())).toThrow();
  });
});
