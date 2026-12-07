import { AppError } from '@/lib/errors';
import { POMODORO } from '@/lib/constants';
import { STREAK_MIN_MINUTES, computeStreak, canFreeze } from '@/lib/streak';
import { levelProgress } from '@/lib/levels';
import { badgePercent, evaluateBadges, emptyBadgeStats, type BadgeStats } from '@/lib/badges';
import { buildQuestBoard, questRewards, type QuestMetrics } from '@/lib/quests';
import { BADGE_CATALOG, XP_LEVELS, XP_RULES } from '@/lib/constants';
import { computeXpFromEvents, levelOf, xpForEvent } from '@/lib/xp';
import { addVnDays, diffVnDays, vnDateKey } from '@/lib/vn-date';
import type {
  BadgeCollection,
  ID,
  Leaderboard,
  LeaderboardEntry,
  LeaderboardScope,
  LearningEvent,
  Quest,
  QuestBoard,
  StreakInfo,
  StudySession,
  UserBadge,
  UserProgress,
  XpEvent,
  XpSource,
} from '@/types';
import { db } from './db';
import { mockHeatmap } from './data/gamification';
import { mockAuthUsers } from './data/users';
import { ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import {
  emptyGamificationState,
  loadLeaderboardAnonymityByUser,
  saveLeaderboardAnonymityForUser,
  type PersistedGamificationState,
} from './persistence';

/**
 * **Động cơ trò chơi hoá** (mốc 6, mục 1).
 *
 * Trách nhiệm duy nhất: **tiêu thụ nhật ký sự kiện học tập** (`db.learningEvents`
 * với `processed: false`) cùng **phiên học hiệu quả** của useStudyTracker, đổi
 * thành XP / streak / huy hiệu / nhiệm vụ cho người dùng hiện tại, rồi đánh dấu
 * `processed: true` ⇒ **không bao giờ cộng lặp**.
 *
 * Mọi luật chống lạm dụng nằm trong `lib/xp.ts` + bảng `XP_RULES`; tầng này chỉ
 * đổ dữ liệu vào máy tính thuần và ghi kết quả lại theo `userId`.
 */

/** Tên cấp hiển thị tiếng Việt (đúng thứ tự của XP_LEVELS) */
export const LEVEL_NAMES_VN = [
  'Tân binh',
  'Người học tập sự',
  'Người học chăm chỉ',
  'Người bền bỉ',
  'Người tập trung cao',
  'Kỷ luật thép',
  'Người học nâng cao',
  'Chuyên gia',
  'Bậc thầy',
  'Huyền thoại',
] as const;

/** Số lượt "đóng băng streak" tối đa trong một tháng */
export const STREAK_FREEZE_LIMIT_PER_MONTH = 2;

/* ============================ NẠP / LƯU TRẠNG THÁI ============================ */

let hydratedUserId: string | null = null;

/** Nạp trạng thái của tài khoản hiện tại (an toàn khi đổi tài khoản) */
export function ensureGamificationHydrated(): void {
  ensureLearningHydrated();
  const userId = db.currentUserId;
  if (hydratedUserId === userId && db.gamification) return;
  hydratedUserId = userId;
  const existing = db.gamificationByUser[userId];
  db.gamification = existing ? { ...emptyGamificationState(), ...existing } : { ...emptyGamificationState(), userId };
}

function state(): PersistedGamificationState {
  ensureGamificationHydrated();
  return db.gamification!;
}

/** Ghi trạng thái xuống snapshot học tập per-user */
export function persistGamification(): void {
  ensureGamificationHydrated();
  const merged = { ...db.gamification!, savedAt: new Date().toISOString() };
  db.gamification = merged;
  db.gamificationByUser[db.currentUserId] = merged;
  persistLearning();
}

/** Đọc trạng thái trò chơi hoá hiện tại (bản mock dùng cho hiển thị & test) */
export function gamificationStateOf(): PersistedGamificationState {
  return state();
}

/** Cho unit test làm mới trạng thái sau khi đổi tài khoản/đặt lại dữ liệu */
export function resetGamificationForUser(userId: ID): void {
  delete db.gamificationByUser[userId];
  if (db.currentUserId === userId) db.gamification = { ...emptyGamificationState(), userId };
  hydratedUserId = null;
}

/* ============================ BẰNG CHỨNG THỜI GIAN HỌC ============================ */

/** Phút học hiệu quả theo ngày (giờ Việt Nam) — nguồn: useStudyTracker (mốc 2) */
export function effectiveMinutesByDay(sessions: StudySession[]): Record<string, number> {
  const minutes: Record<string, number> = {};
  sessions.forEach((session) => {
    const day = vnDateKey(new Date(session.startedAt));
    minutes[day] = (minutes[day] ?? 0) + session.activeSeconds / 60;
  });
  return minutes;
}

export function userStudySessions(userId: ID): StudySession[] {
  return db.studySessions.filter((session) => session.userId === userId);
}

/* ============================ ĐỔI SỰ KIỆN HỌC → SỰ KIỆN XP ============================ */

/**
 * Loại sự kiện học tập → nguồn XP. Các loại KHÔNG có trong bảng (code-run,
 * code-hint, essay-precheck…) cố ý **không có XP** — chống lạm dụng.
 */
export function xpSourceOfLearningEvent(type: LearningEvent['type']): XpSource | null {
  switch (type) {
    case 'flashcard-review':
      return 'flashcard-review';
    case 'quiz-submit':
      return 'quiz-pass';
    case 'placement-complete':
      return 'placement-test';
    case 'roadmap-item-complete':
      return 'roadmap-item';
    case 'essay-submit':
      return 'essay-submitted';
    case 'code-solved':
      return 'code-solved';
    case 'forum-accepted':
      return 'community-answer-accepted';
    case 'contribution-approved':
      return 'document-contribution';
    default:
      return null;
  }
}

export const XP_SOURCE_LABELS: Record<XpSource, string> = {  'study-video': 'Xem video',
  'study-document': 'Đọc tài liệu',
  'flashcard-review': 'Ôn flashcard',
  'quiz-pass': 'Đạt bài trắc nghiệm',
  'quiz-perfect': 'Điểm tuyệt đối',
  'code-solved': 'Giải bài luyện code',
  'essay-submitted': 'Nộp bài tự luận',
  'roadmap-item': 'Hoàn thành mốc lộ trình',
  'daily-quest': 'Nhiệm vụ ngày',
  'weekly-quest': 'Nhiệm vụ tuần',
  'streak-bonus': 'Thưởng streak',
  'community-answer-accepted': 'Câu trả lời được chấp nhận',
  'document-contribution': 'Tài liệu đóng góp được duyệt',
  'placement-test': 'Kiểm tra đầu vào',
};

function labelOfXpSource(source: XpSource, detail = ''): string {
  return `${XP_SOURCE_LABELS[source]}${detail ? ` — ${detail}` : ''}`;
}

/** id "đối tượng" của một sự kiện (dùng cho trần theo thẻ/bài) */
export function itemIdOfLearningEvent(event: LearningEvent): string | undefined {
  const payload = event.payload ?? {};
  const candidates = ['cardId', 'attemptId', 'problemId', 'assignmentId', 'testId', 'itemId', 'answerId', 'contributionId'] as const;
  for (const key of candidates) {
    const value = payload[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

/** Đổi **một** sự kiện học tập thành sự kiện XP (null nếu loại không có thưởng) */
export function xpEventOfLearningEvent(event: LearningEvent): XpEvent | null {
  const source = xpSourceOfLearningEvent(event.type);
  if (!source) return null;

  const payload = event.payload ?? {};
  const metadata: XpEvent['metadata'] = {};
  const itemId = itemIdOfLearningEvent(event);
  if (itemId) metadata.itemId = itemId;

  if (typeof payload.percentage === 'number') metadata.percentage = payload.percentage;
  else if (typeof payload.scorePercent === 'number') metadata.percentage = payload.scorePercent;

  /* Bài code: xem lời giải ⇒ KHÔNG có thưởng (quy ước mốc 5) */
  if (source === 'code-solved' && payload.solutionViewed === true) metadata.solutionViewed = true;

  /* Nộp lặp bài trắc nghiệm chưa đạt ⇒ không có XP */
  if (source === 'quiz-pass' && payload.passed === false) return null;

  /* Điểm tuyệt đối → nguồn quiz-perfect (cộng thêm, mỗi bài một lần) */
  if (source === 'quiz-pass' && payload.scorePercent === 100) {
    return {
      id: `lev_${event.id}_perfect`,
      userId: event.userId,
      source: 'quiz-perfect',
      label: labelOfXpSource('quiz-perfect', typeof payload.title === 'string' ? payload.title : ''),
      amount: XP_RULES['quiz-perfect'].xpPerUnit,
      validatedByStudyTime: false,
      metadata: { itemId: itemId ?? event.id },
      createdAt: event.occurredAt,
    };
  }

  return {
    id: `lev_${event.id}`,
    userId: event.userId,
    source,
    label: labelOfXpSource(source, typeof payload.title === 'string' ? payload.title : ''),
    amount: 0,
    validatedByStudyTime: source === 'study-video' || source === 'study-document',
    metadata: { ...metadata, itemId: metadata.itemId ?? event.id },
    createdAt: event.occurredAt,
  };
}

/** XP học liệu của **một** phiên học — chỉ tính theo phút hiệu quả */
export function xpEventsOfStudySession(session: StudySession): XpEvent | null {
  const minutes = session.activeSeconds / 60;
  if (minutes < 1) return null;
  const source: XpSource = session.resourceType === 'video' ? 'study-video' : 'study-document';
  return {
    id: `ssxp_${session.id}`,
    userId: session.userId,
    source,
    label: labelOfXpSource(source, `${session.resourceTitle} (${Math.round(minutes)} phút)`),
    amount: 0,
    validatedByStudyTime: true,
    metadata: { itemId: session.id, minutes: Math.round(minutes * 10) / 10 },
    createdAt: session.startedAt,
  };
}

/* ============================ QUÁ TRÌNH TIÊU THỤ SỰ KIỆN ============================ */

export interface ProcessXpResult {
  xpGained: number;
  totalXp: number;
  levelBefore: number;
  levelAfter: number;
  newBadgeCodes: string[];
  skippedCount: number;
}

/**
 * Tiêu thụ mọi sự kiện **chưa xử lý** của người dùng hiện tại và cộng XP.
 * An toàn khi gọi nhiều lần (idempotent): chỉ sự kiện chưa nằm trong
 * `processedEventIds`/`processedSessionIds` mới được cộng.
 */
export function processPendingEvents(now: Date = new Date()): ProcessXpResult {
  ensureGamificationHydrated();
  const snapshot = state();
  const userId = db.currentUserId;

  const sessions = userStudySessions(userId);
  const effective = effectiveMinutesByDay(sessions);

  /* 1) Sự kiện học tập chưa xử lý */
  const xpEvents: XpEvent[] = [];
  const pendingEvents: LearningEvent[] = [];

  db.learningEvents
    .filter((event) => event.userId === userId && !event.processed)
    .filter((event) => new Date(event.occurredAt).getTime() <= now.getTime())
    .forEach((event) => {
      const converted = xpEventOfLearningEvent(event);
      if (!converted) {
        event.processed = true;
        return;
      }
      xpEvents.push(converted);
      pendingEvents.push(event);
    });

  /* 2) Phiên học chưa được cộng */
  sessions.forEach((session) => {
    if (snapshot.processedSessionIds.includes(session.id)) return;
    const converted = xpEventsOfStudySession(session);
    if (converted) xpEvents.push(converted);
  });

  /* 3) Bộ tính XP áp trần/chống lạm dụng + idempotence theo id */
  const alreadyProcessedIds = new Set(snapshot.processedEventIds.map((id) => `lev_${id}`));
  const computation = computeXpFromEvents(xpEvents, {
    now,
    effectiveMinutesByDay: effective,
    alreadyProcessedIds,
    baseXp: snapshot.totalXp,
  });

  const acceptedIds = new Set(computation.processedEventIds);
  const processedEventIds = new Set(snapshot.processedEventIds);
  const processedSessionIds = new Set(snapshot.processedSessionIds);
  xpEvents.forEach((converted) => {
    /* Mọi sự kiện đã đem tính đều coi là "đã xử lý" — kể cả bị bỏ qua vì trần
       hay do ưu tiên, để **không bị tính lại lần sau** (chống lạm dụng). */
    if (converted.id.startsWith('ssxp_')) {
      const sessionId = String(converted.metadata?.itemId ?? '');
      if (sessionId) processedSessionIds.add(sessionId);
    } else {
      processedEventIds.add(converted.id.slice('lev_'.length));
    }
  });

  /* Chốt sự kiện gốc `processed: true` (tránh quét lại lần sau) */
  pendingEvents.forEach((event) => {
    event.processed = true;
  });

  /* 4) Ghi trạng thái */
  const xpGained = computation.totalXp;
  const day = vnDateKey(now);
  const xpByDay = { ...snapshot.xpByDay, [day]: (snapshot.xpByDay[day] ?? 0) + xpGained };
  const totalXp = snapshot.totalXp + xpGained;
  const levelBefore = levelOf(snapshot.totalXp);
  const levelAfter = levelOf(totalXp);

  const recentXpEvents = [
    ...xpEvents
      .filter((event) => acceptedIds.has(event.id))
      .map((event) => ({ ...event, amount: displayAmountOf(event) })),
    ...snapshot.recentXpEvents,
  ].slice(0, 30);

  snapshot.processedEventIds = [...processedEventIds].slice(-500);
  snapshot.processedSessionIds = [...processedSessionIds].slice(-500);
  snapshot.totalXp = totalXp;
  snapshot.xpByDay = xpByDay;
  snapshot.recentXpEvents = recentXpEvents;

  /* 5) Huy hiệu mới */
  const beforeEarned = new Set(Object.keys(snapshot.earnedBadgeCodes));
  const evaluation = evaluateBadges(badgeStatsFor(now), {
    now: now.toISOString(),
    earnedCodes: Object.keys(snapshot.earnedBadgeCodes),
  });
  const freshBadges = evaluation.earned
    .filter((item) => !beforeEarned.has(item.badge.code))
    .map((item) => item.badge.code);
  freshBadges.forEach((code) => {
    snapshot.earnedBadgeCodes[code] = now.toISOString();
  });

  persistGamification();
  return { xpGained, totalXp, levelBefore, levelAfter, newBadgeCodes: freshBadges, skippedCount: computation.skippedEventIds.length };
}

/** XP hiển thị cho một sự kiện (dùng `xpForEvent` của lib để nhất quán) */
function displayAmountOf(event: XpEvent): number {
  const rule = XP_RULES[event.source];
  if (!rule) return 0;
  const amount = Math.round(xpForEvent(rule, event));
  return amount > 0 ? amount : Math.round(rule.xpPerUnit);
}

/* ============================ STREAK (giờ Việt Nam) ============================ */

/** Streak hiện tại tính từ phút học hiệu quả + lượt đóng băng trong tháng */
export function currentStreak(now: Date = new Date()): ReturnType<typeof computeStreak> {
  const snapshot = state();
  const minutesByDay = effectiveMinutesByDay(userStudySessions(db.currentUserId));
  const month = vnDateKey(now).slice(0, 7);
  const freezeUsed = snapshot.freezeUsedByMonth[month] ?? 0;
  return computeStreak({
    minutesByDay,
    now,
    freezeAvailable: Math.max(0, STREAK_FREEZE_LIMIT_PER_MONTH - freezeUsed),
  });
}

export function buildStreak(now: Date = new Date()): StreakInfo {
  const result = currentStreak(now);
  return {
    current: result.current,
    longest: result.longest,
    lastStudyDate: result.lastStudyDate,
    studiedToday: result.studiedToday,
    todayMinutes: result.todayMinutes,
    todayTargetMinutes: STREAK_MIN_MINUTES,
    hoursUntilLose: result.hoursUntilLose,
    weekMap: result.weekMap.map((item) => ({
      date: item.date,
      studied: item.studied,
      minutes: Math.round(item.minutes),
    })),
    atRisk: result.atRisk,
    freezeAvailable: result.freezeAvailable,
  };
}

/** Đóng băng một ngày bị bỏ lỡ — chèn phiên học ảo tối thiểu cho ngày đó */
export function freezeDayTarget(now: Date = new Date()): {
  ok: boolean;
  message?: string;
  date?: string;
} {
  const snapshot = state();
  const month = vnDateKey(now).slice(0, 7);
  const freezeUsed = snapshot.freezeUsedByMonth[month] ?? 0;
  if (freezeUsed >= STREAK_FREEZE_LIMIT_PER_MONTH) {
    return { ok: false, message: 'Bạn đã dùng hết lượt đóng băng streak trong tháng này.' };
  }
  const minutesByDay = effectiveMinutesByDay(userStudySessions(db.currentUserId));
  const check = canFreeze(minutesByDay, now, STREAK_FREEZE_LIMIT_PER_MONTH - freezeUsed);
  if (!check.allowed || !check.gapDate) {
    return { ok: false, message: 'Chưa có ngày nào bị bỏ lỡ để đóng băng.' };
  }

  /* Ghi một phiên học ảo tối thiểu cho ngày bị bỏ lỡ: nhờ vậy `computeStreak`
     (tính lại từ `effectiveMinutesByDay`) sẽ "nhìn thấy" ngày đó đã học. */
  const gapDate = check.gapDate;
  if (!db.studySessions.some((session) => session.id === `freeze_${gapDate}`)) {
    const noon = new Date(`${gapDate}T12:00:00+07:00`);
    db.studySessions = [
      ...db.studySessions,
      {
        id: `freeze_${gapDate}`,
        userId: db.currentUserId,
        resourceId: 'streak-freeze',
        resourceTitle: 'Đóng băng streak (ngày được cứu)',
        resourceType: 'document',
        startedAt: noon.toISOString(),
        endedAt: new Date(noon.getTime() + STREAK_MIN_MINUTES * 60_000).toISOString(),
        activeSeconds: STREAK_MIN_MINUTES * 60,
        pausedSeconds: 0,
        positionStart: 0,
        positionEnd: 0,
        xpEarned: 0,
        device: 'desktop',
        completionPercent: 100,
      },
    ];
    /* Phiên ảo không được cộng XP lần sau (chống lặp) */
    if (!snapshot.processedSessionIds.includes(`freeze_${gapDate}`)) {
      snapshot.processedSessionIds = [...snapshot.processedSessionIds, `freeze_${gapDate}`];
    }
  }
  snapshot.freezeUsedByMonth = { ...snapshot.freezeUsedByMonth, [month]: freezeUsed + 1 };
  persistLearning();
  persistGamification();
  return { ok: true, date: gapDate };
}

/* ============================ XP / CẤP ĐỘ ============================ */

function xpForDays(days: number, xpByDay: Record<string, number>, now: Date): number {
  const today = vnDateKey(now);
  let sum = 0;
  for (let index = 0; index < days; index += 1) {
    sum += xpByDay[addVnDays(today, -index)] ?? 0;
  }
  return sum;
}

export function buildProgress(now: Date = new Date()): UserProgress {
  const snapshot = state();
  const progress = levelProgress(snapshot.totalXp);
  const sessionsMinutes = effectiveMinutesByDay(userStudySessions(db.currentUserId));
  const day = vnDateKey(now);

  return {
    userId: db.currentUserId,
    xp: snapshot.totalXp,
    level: progress.level,
    levelName: LEVEL_NAMES_VN[Math.min(LEVEL_NAMES_VN.length - 1, progress.level - 1)] ?? 'Tân binh',
    xpInLevel: progress.xpIntoLevel,
    xpForNextLevel: progress.xpForNextLevel,
    progressPercent: progress.progressPercent,
    totalStudyMinutes: Math.round(Object.values(sessionsMinutes).reduce((sum, value) => sum + value, 0)),
    todayXp: Math.round(snapshot.xpByDay[day] ?? 0),
    weekXp: Math.round(xpForDays(7, snapshot.xpByDay, now)),
    xpHistory: Array.from({ length: 30 }, (_, index) => {
      const date = addVnDays(day, -(29 - index));
      return { date, xp: Math.round(snapshot.xpByDay[date] ?? 0) };
    }),
  };
}

/** Định nghĩa cấp cho trang Thành tựu (dùng bảng XP_LEVELS của mốc 6) */
export function buildLevels() {
  return XP_LEVELS.map((entry, index) => ({
    level: entry.level,
    name: LEVEL_NAMES_VN[Math.min(LEVEL_NAMES_VN.length - 1, index)] ?? `Cấp ${entry.level}`,
    minXp: entry.minXp,
    maxXp: XP_LEVELS[index + 1] ? XP_LEVELS[index + 1].minXp : Number.POSITIVE_INFINITY,
    icon: entry.icon,
    colorHex: '#2563eb',
    perks: [] as string[],
  }));
}

/* ============================ HUY HIỆU ============================ */

function firstPayloadIdOf(event: LearningEvent): string {
  return (
    itemIdOfLearningEvent(event) ??
    (typeof event.payload?.title === 'string' ? event.payload.title : event.id)
  );
}

/** Túi chỉ số huy hiệu — tổng hợp từ trạng thái THẬT */
export function badgeStatsFor(now: Date = new Date()): BadgeStats {
  ensureGamificationHydrated();
  const snapshot = state();
  const userId = db.currentUserId;
  const userEvents = db.learningEvents.filter((event) => event.userId === userId);

  const sessionsMinutes = effectiveMinutesByDay(userStudySessions(userId));
  const studyDays = Object.values(sessionsMinutes).filter((value) => value >= STREAK_MIN_MINUTES).length;
  const totalMinutes = Object.values(sessionsMinutes).reduce((sum, value) => sum + value, 0);

  const quizPassedIds = new Set(
    userEvents
      .filter((event) => event.type === 'quiz-submit' && event.payload?.passed === true)
      .map(firstPayloadIdOf),
  );
  const perfectIds = new Set(
    userEvents
      .filter((event) => event.type === 'quiz-submit' && event.payload?.scorePercent === 100)
      .map(firstPayloadIdOf),
  );

  const codeSolved = new Set(
    Object.values(db.codeProblemStates)
      .filter((problemState) => problemState.status === 'solved')
      .map((problemState) => problemState.problemId),
  ).size;

  return {
    ...emptyBadgeStats(),
    studyDays,
    streak: currentStreak(now).current,
    totalMinutes: Math.round(totalMinutes),
    cardsReviewed: new Set(
      userEvents.filter((event) => event.type === 'flashcard-review').map(firstPayloadIdOf),
    ).size,
    codeSolved,
    quizPassed: quizPassedIds.size,
    perfectScores: perfectIds.size,
    essaysGraded: new Set(userEvents.filter((event) => event.type === 'essay-graded').map(firstPayloadIdOf)).size,
    forumAccepted: db.forumAnswers.filter(
      (answer) => answer.author.id === userId && (answer.isAccepted || answer.isTeacherVerified),
    ).length,
    forumVerified: db.forumAnswers.filter(
      (answer) => answer.author.id === userId && answer.isTeacherVerified,
    ).length,
    contributionsApproved: db.contributions.filter(
      (item) => item.contributor.id === userId && item.status === 'approved',
    ).length,
    leaderboardRank: weeklyRankOf(xpForDays(7, snapshot.xpByDay, now), userId, now),
    level: levelOf(snapshot.totalXp),
    questsCompleted: snapshot.claimedQuestIds.length,
    pomodoroSessions: db.pomodoroSessions.filter(
      (session) => session.userId === userId && session.completed,
    ).length,
    notesCreated: db.notes.filter((note) => note.userId === userId).length,
  };
}

export function buildBadges(now: Date = new Date()): BadgeCollection {
  const snapshot = state();
  const stats = badgeStatsFor(now);
  const evaluation = evaluateBadges(stats, {
    now: now.toISOString(),
    earnedCodes: Object.keys(snapshot.earnedBadgeCodes),
  });

  const earned: UserBadge[] = evaluation.earned.map((item) => ({
    ...item,
    earnedAt: snapshot.earnedBadgeCodes[item.badge.code] ?? now.toISOString(),
  }));
  const sortedEarned = [...earned].sort((a, b) => b.earnedAt.localeCompare(a.earnedAt));

  return {
    earned: sortedEarned,
    inProgress: evaluation.inProgress,
    locked: evaluation.locked,
    totalEarned: sortedEarned.length,
    totalBadges: BADGE_CATALOG.length,
    recentEarned: sortedEarned[0],
  };
}

/** Tiến độ chi tiết một huy hiệu (trang bộ sưu tập dùng khi cần) */
export function badgeProgressOf(code: string, stats: BadgeStats): number {
  const definition = BADGE_CATALOG.find((item) => item.code === code);
  return definition ? badgePercent(definition, stats) : 0;
}

/* ============================ NHIỆM VỤ ============================ */

export function questMetricsFor(now: Date = new Date()): QuestMetrics {
  const userId = db.currentUserId;
  const day = vnDateKey(now);
  const weekStart = addVnDays(day, -6);
  const weekStartIso = new Date(vnDateKey(new Date(`${weekStart}T00:00:00Z`)).valueOf()).toISOString();

  const userEvents = db.learningEvents.filter((event) => event.userId === userId);
  const occurredDayOf = (event: LearningEvent) => vnDateKey(new Date(event.occurredAt));
  const inDay = (event: LearningEvent) => occurredDayOf(event) === day;
  const inWeek = (event: LearningEvent) => occurredDayOf(event) >= weekStart;

  const minutesByDay = effectiveMinutesByDay(userStudySessions(userId));

  return {
    dueCardsReviewed: new Set(
      userEvents
        .filter((event) => event.type === 'flashcard-review' && inDay(event))
        .map(firstPayloadIdOf),
    ).size,
    codeAttemptsToday: userEvents.filter((event) => event.type === 'code-submit' && inDay(event)).length,
    studyMinutesToday: Math.round(minutesByDay[day] ?? 0),
    quizAnsweredToday: userEvents.filter((event) => event.type === 'quiz-submit' && inDay(event)).length,
    codeSolvedThisWeek: new Set(
      userEvents.filter((event) => event.type === 'code-solved' && inWeek(event)).map(firstPayloadIdOf),
    ).size,
    cardsReviewedThisWeek: new Set(
      userEvents.filter((event) => event.type === 'flashcard-review' && inWeek(event)).map(firstPayloadIdOf),
    ).size,
    forumAnswersThisWeek: db.forumAnswers.filter(
      (answer) => answer.author.id === userId && answer.createdAt >= weekStartIso,
    ).length,
    studyMinutesThisWeek: Math.round(
      Object.entries(minutesByDay)
        .filter(([date]) => date >= weekStart)
        .reduce((sum, [, value]) => sum + value, 0),
    ),
  };
}

export function buildQuests(now: Date = new Date()): QuestBoard {
  const snapshot = state();
  const board = buildQuestBoard(questMetricsFor(now), {
    now,
    claimedIds: snapshot.claimedQuestIds,
  });
  return { ...board, streakDays: currentStreak(now).current };
}

/** Nhận thưởng nhiệm vụ — mỗi nhiệm vụ chỉ nhận **một lần** */
export function claimQuest(questId: string, now: Date = new Date()): { questId: string; xpEarned: number; quotaEarned: number; newLevel?: number } {
  ensureGamificationHydrated();
  const snapshot = state();
  const board = buildQuests(now);
  const quest: Quest | undefined = [...board.daily, ...board.weekly].find((item) => item.id === questId);
  if (!quest) throw AppError.notFound('Không tìm thấy nhiệm vụ.');
  if (!quest.completed) {
    throw new AppError('VALIDATION_ERROR', 'Bạn chưa hoàn thành nhiệm vụ này.', 422);
  }
  if (snapshot.claimedQuestIds.includes(questId)) {
    throw new AppError('CONFLICT', 'Bạn đã nhận thưởng cho nhiệm vụ này rồi.', 409);
  }

  const levelBefore = levelOf(snapshot.totalXp);
  snapshot.claimedQuestIds = [...snapshot.claimedQuestIds, questId];
  const day = vnDateKey(now);
  snapshot.totalXp += quest.xpReward;
  snapshot.xpByDay = { ...snapshot.xpByDay, [day]: (snapshot.xpByDay[day] ?? 0) + quest.xpReward };
  const claimedSystemXpSource: XpSource = quest.period === 'daily' ? 'daily-quest' : 'weekly-quest';
  const claimedEvent: XpEvent = {
    id: makeId('xp'),
    userId: db.currentUserId,
    source: claimedSystemXpSource,
    label: labelOfXpSource(claimedSystemXpSource, quest.title),
    amount: quest.xpReward,
    validatedByStudyTime: false,
    metadata: { itemId: questId },
    createdAt: now.toISOString(),
  };
  snapshot.recentXpEvents = [claimedEvent, ...snapshot.recentXpEvents].slice(0, 30);
  const levelAfter = levelOf(snapshot.totalXp);
  persistGamification();

  return {
    questId,
    xpEarned: quest.xpReward,
    quotaEarned: quest.quotaReward,
    newLevel: levelAfter > levelBefore ? levelAfter : undefined,
  };
}

/* ============================ BẢNG XẾP HẠNG ============================ */

function userSeedNumber(id: string): number {
  return id.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function seededNum(seed: number): () => number {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/** Chỉ bảng xếp hạng sinh viên (DH12–DH15-CNTT); giảng viên & admin KHÔNG có mặt */
function studentUsers() {
  return mockAuthUsers.filter((user) => user.role === 'student');
}

/** XP tuần của một bạn học: mô phỏng ổn định theo seed (thay bằng API thật sau) */
function peerWeeklyXp(userId: ID): number {
  const rng = seededNum(userSeedNumber(userId));
  return 120 + Math.floor(rng() * 640);
}

/** Xếp hạng tuần trong lớp của một XP (dùng cho huy hiệu "top bảng xếp hạng") */
export function weeklyRankOf(myWeeklyXp: number, userId: ID, now: Date = new Date()): number {
  void now;
  let rank = 1;
  studentUsers()
    .filter((user) => user.id !== userId)
    .forEach((user) => {
      if (peerWeeklyXp(user.id) > myWeeklyXp) rank += 1;
    });
  return rank;
}

/**
 * Bảng xếp hạng (mốc 6, mục 1):
 *  - lọc theo lớp/khóa; giảng viên & admin không xuất hiện;
 *  - xếp theo **XP của khoảng thời gian** (đã có trần chống lạm dụng), không phải tổng thời gian thô;
 *  - học sinh chọn "ẩn danh" bị ẩn tên khi người khác xem; hạng của chính mình vẫn hiển thị.
 */
export function buildLeaderboard(scope: LeaderboardScope, period: Leaderboard['period'], now: Date = new Date()): Leaderboard {
  const snapshot = state();
  const me = mockAuthUsers.find((user) => user.id === db.currentUserId);
  const days = period === 'all-time' ? 365 : period === 'semester' ? 100 : period === 'month' ? 30 : 7;

  const myXp = period === 'all-time' ? snapshot.totalXp : xpForDays(days, snapshot.xpByDay, now);
  const myMinutes = Math.round(
    Object.entries(effectiveMinutesByDay(userStudySessions(db.currentUserId)))
      .filter(([date]) => diffVnDays(vnDateKey(now), date) < days)
      .reduce((sum, [, value]) => sum + value, 0),
  );
  const myStreak = currentStreak(now).current;
  const myLevel = levelOf(snapshot.totalXp);
  const myBadges = Object.keys(snapshot.earnedBadgeCodes).length;
  const myAnonymous = snapshot.leaderboardAnonymous === true;

  const entries: LeaderboardEntry[] = studentUsers().map((user) => {
    const isMe = user.id === db.currentUserId;
    const rng = seededNum(userSeedNumber(user.id) + days);
    const randomHidden = rng() < 0.34;
    /* Mốc 6.1: tuỳ chọn ẩn danh của **bạn học** phải được tôn trọng bởi mọi người
       xem. Nguồn sự thật: kho DÙNG CHUNG theo tài khoản (sống sót khi reload/đổi
       tài khoản); fallback: trạng thái in-memory của snapshot; Null (chưa từng
       chọn) ⇒ giữ hiệu ứng ẩn danh ngẫu nhiên của dữ liệu demo. */
    const peerPref =
      db.gamificationByUser[user.id]?.leaderboardAnonymous ??
      loadLeaderboardAnonymityByUser()[user.id] ??
      null;
    const peerAnonymized =
      isMe ? false : peerPref === true ? true : peerPref === false ? false : randomHidden;
    return {
      userId: user.id,
      rank: 0,
      fullName: isMe ? (me?.fullName ?? 'Bạn') : peerAnonymized ? `Sinh viên ẩn danh ${user.id.slice(-3)}` : user.fullName,
      className: user.studentProfile?.className ?? 'DH12-CNTT',
      xp: isMe ? myXp : days === 7 ? peerWeeklyXp(user.id) : 300 + Math.floor(rng() * 1_800),
      studyMinutes: isMe ? myMinutes : 20 + Math.floor(rng() * 320),
      streakDays: isMe ? myStreak : Math.floor(rng() * 14),
      badges: isMe ? myBadges : Math.floor(rng() * 7),
      level: isMe ? myLevel : 1 + Math.floor(rng() * 8),
      isCurrentUser: isMe,
      anonymous: isMe ? myAnonymous : peerAnonymized,
    };
  });

  const sorted = [...entries].sort((a, b) => b.xp - a.xp || a.userId.localeCompare(b.userId));
  sorted.forEach((entry, index) => {
    entry.rank = index + 1;
  });

  return {
    scope,
    period,
    entries: sorted,
    /* Hạng của chính mình luôn hiển thị, kể cả khi đang ẩn danh với người khác */
    currentUserEntry: sorted.find((entry) => entry.isCurrentUser),
    myAnonymous: myAnonymous,
    updatedAt: now.toISOString(),
  };
}

/** Tuỳ chọn ẩn danh (null = chưa chọn lần đầu — lần đầu UI phải hỏi) */
export function leaderboardAnonymousSetting(): boolean | null {
  return state().leaderboardAnonymous;
}

export function setLeaderboardAnonymous(anonymous: boolean): void {
  const snapshot = state();
  snapshot.leaderboardAnonymous = anonymous;
  /* Mốc 6.1: ghi thêm vào kho DÙNG CHUNG theo tài khoản — người xem khác nạp
     trang mới vẫn phải tôn trọng tuỳ chọn này (snapshot per-user của họ không
     chứa trạng thái của người bật ẩn danh). */
  saveLeaderboardAnonymityForUser(db.currentUserId, anonymous);
  persistGamification();
}

/* ============================ HEATMAP ============================ */

export function buildHeatmap(): typeof mockHeatmap {
  return mockHeatmap;
}

/* ============================ TIỆN ÍCH ============================ */

/** Ghi trực tiếp một sự kiện XP do hệ thống trao thưởng (nhiệm vụ/huy hiệu/thử thách nhóm) */
export function grantSystemXp(source: XpSource, amount: number, label: string, itemId?: string, now: Date = new Date()): void {
  const snapshot = state();
  const day = vnDateKey(now);
  snapshot.totalXp += Math.max(0, Math.round(amount));
  snapshot.xpByDay = { ...snapshot.xpByDay, [day]: (snapshot.xpByDay[day] ?? 0) + Math.round(amount) };
  snapshot.recentXpEvents = [
    {
      id: makeId('xp'),
      userId: db.currentUserId,
      source,
      label,
      amount: Math.round(amount),
      validatedByStudyTime: false,
      metadata: itemId ? { itemId } : undefined,
      createdAt: now.toISOString(),
    },
    ...snapshot.recentXpEvents,
  ].slice(0, 30);
  persistGamification();
}

/** Tổng kết phần thưởng nhiệm vụ còn có thể nhận (Dashboard) */
export function claimableQuestRewards(now: Date = new Date()): { xp: number; quota: number; remaining: number } {
  return questRewards(buildQuests(now));
}

/** Cài đặt Pomodoro gợi ý (đọc hằng số, dịch vụ Pomodoro dùng riêng) */
export const pomodoroDefaultSettings = POMODORO.defaults;
