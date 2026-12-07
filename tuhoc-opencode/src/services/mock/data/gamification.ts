import type {
  ActivityHeatmap,
  Badge,
  Leaderboard,
  LeaderboardEntry,
  LevelDefinition,
  Quest,
  StreakInfo,
  UserBadge,
  XpAntiAbuseRule,
  XpEvent,
  XpSource,
} from '@/types';
import { dayOffset, seeded } from '../mock-utils';
import { mockStudySessions } from './study';

/** Bảng cấp độ: mỗi cấp cần nhiều XP hơn cấp trước */
export const mockLevels: LevelDefinition[] = [
  { level: 1, name: 'Tân binh', minXp: 0, maxXp: 300, icon: 'sprout', colorHex: '#0891b2', perks: ['Truy cập thư viện nhà trường'] },
  { level: 2, name: 'Người học tập sự', minXp: 300, maxXp: 800, icon: 'book-open', colorHex: '#0d9488', perks: ['Mở khoá flashcard AI dùng chung'] },
  { level: 3, name: 'Người học chăm chỉ', minXp: 800, maxXp: 1_500, icon: 'flame', colorHex: '#2563eb', perks: ['+2 lượt AI mỗi ngày'] },
  { level: 4, name: 'Chiến binh giải thuật', minXp: 1_500, maxXp: 2_600, icon: 'swords', colorHex: '#4f46e5', perks: ['Mở khoá bài luyện code nâng cao'] },
  { level: 5, name: 'Kiến trúc sư', minXp: 2_600, maxXp: 4_200, icon: 'blocks', colorHex: '#7c3aed', perks: ['+5 lượt AI mỗi ngày', 'Huy hiệu đặc biệt'] },
  { level: 6, name: 'Chuyên gia', minXp: 4_200, maxXp: 6_500, icon: 'brain-circuit', colorHex: '#9333ea', perks: ['Tạo nhóm học tập riêng'] },
  { level: 7, name: 'Bậc thầy', minXp: 6_500, maxXp: 9_500, icon: 'crown', colorHex: '#c026d3', perks: ['Ưu tiên model mạnh cho AI'] },
  { level: 8, name: 'Huyền thoại', minXp: 9_500, maxXp: 14_000, icon: 'trophy', colorHex: '#db2777', perks: ['Huy hiệu huyền thoại'] },
];

export const MOCK_TOTAL_XP = 1_240;

const xpEventSeeds: Array<{ source: XpSource; label: string; amount: number; hoursAgo: number; validated: boolean }> = [
  { source: 'study-video', label: 'Xem video "Danh sách liên kết" 31 phút', amount: 62, hoursAgo: 3, validated: true },
  { source: 'flashcard-review', label: 'Ôn 24 flashcard môn CSDL', amount: 72, hoursAgo: 5, validated: true },
  { source: 'daily-quest', label: 'Hoàn thành nhiệm vụ "Học 45 phút"', amount: 30, hoursAgo: 6, validated: false },
  { source: 'study-document', label: 'Đọc giáo trình Lập trình Web trang 195-215', amount: 49, hoursAgo: 9, validated: true },
  { source: 'quiz-pass', label: 'Đạt bài trắc nghiệm "Chuẩn hoá dữ liệu" 8/10', amount: 40, hoursAgo: 26, validated: true },
  { source: 'code-solved', label: 'Giải bài "Đảo danh sách liên kết" (C)', amount: 60, hoursAgo: 28, validated: true },
  { source: 'streak-bonus', label: 'Thưởng streak 10 ngày', amount: 50, hoursAgo: 30, validated: false },
  { source: 'community-answer-accepted', label: 'Câu trả lời được chấp nhận trên diễn đàn', amount: 25, hoursAgo: 34, validated: false },
  { source: 'study-video', label: 'Xem video "React hooks" 28 phút', amount: 56, hoursAgo: 40, validated: true },
  { source: 'flashcard-review', label: 'Ôn 18 flashcard môn CTDL&GT', amount: 54, hoursAgo: 46, validated: true },
  { source: 'quiz-perfect', label: 'Điểm tuyệt đối bài "SQL JOIN"', amount: 60, hoursAgo: 52, validated: true },
  { source: 'study-document', label: 'Đọc slide Đồ thị và giải thuật đồ thị', amount: 38, hoursAgo: 58, validated: true },
  { source: 'roadmap-item', label: 'Hoàn thành mốc "Ôn tập ngăn xếp, hàng đợi"', amount: 35, hoursAgo: 64, validated: true },
  { source: 'daily-quest', label: 'Hoàn thành nhiệm vụ "Ôn 20 flashcard"', amount: 25, hoursAgo: 70, validated: false },
  { source: 'study-document', label: 'Đọc giáo trình CSDL trang 142-175', amount: 44, hoursAgo: 76, validated: true },
];

export const mockXpEvents: XpEvent[] = xpEventSeeds.map((seed, index) => {
  const date = dayOffset(0);
  date.setTime(date.getTime() - seed.hoursAgo * 3_600_000);
  return {
    id: `xp_${index + 1}`,
    userId: 'usr_student_01',
    source: seed.source,
    label: seed.label,
    amount: seed.amount,
    validatedByStudyTime: seed.validated,
    createdAt: date.toISOString(),
  };
});

/** XP theo ngày trong 30 ngày (tính từ nhật ký phiên học) */
export const mockXpHistory = (() => {
  const map = new Map<string, number>();
  mockStudySessions.forEach((session) => {
    const key = session.startedAt.slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + session.xpEarned);
  });
  return Array.from({ length: 30 }, (_, index) => {
    const date = dayOffset(-(29 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return { date: key, xp: map.get(key) ?? 0 };
  });
})();

/** Huy hiệu */
export const mockBadges: Badge[] = [
  { id: 'bdg_1', code: 'first-step', name: 'Bước đầu tiên', description: 'Hoàn thành phiên học đầu tiên trên nền tảng.', icon: 'footprints', rarity: 'common', category: 'study', requirement: 'Học ít nhất 1 phiên', xpReward: 20, quotaReward: 0, totalEarnedBy: 1_842 },
  { id: 'bdg_2', code: 'night-owl', name: 'Cú đêm', description: 'Học sau 23 giờ trong 5 ngày khác nhau.', icon: 'moon', rarity: 'common', category: 'study', requirement: 'Học sau 23h trong 5 ngày', xpReward: 40, quotaReward: 0, totalEarnedBy: 612 },
  { id: 'bdg_3', code: 'streak-7', name: 'Chuỗi 7 ngày', description: 'Duy trì streak 7 ngày liên tiếp.', icon: 'flame', rarity: 'rare', category: 'streak', requirement: 'Streak 7 ngày', xpReward: 60, quotaReward: 2, totalEarnedBy: 428 },
  { id: 'bdg_4', code: 'streak-30', name: 'Bền bỉ 30 ngày', description: 'Duy trì streak 30 ngày liên tiếp.', icon: 'flame-kindling', rarity: 'epic', category: 'streak', requirement: 'Streak 30 ngày', xpReward: 200, quotaReward: 10, totalEarnedBy: 64 },
  { id: 'bdg_5', code: 'algo-slayer', name: 'Sát thủ giải thuật', description: 'Giải 25 bài luyện code độ khó trung bình trở lên.', icon: 'swords', rarity: 'rare', category: 'mastery', requirement: 'Giải 25 bài medium/hard', xpReward: 120, quotaReward: 3, totalEarnedBy: 186 },
  { id: 'bdg_6', code: 'sql-master', name: 'Bậc thầy SQL', description: 'Đạt 90% trở lên trong 5 bài trắc nghiệm SQL.', icon: 'database', rarity: 'rare', category: 'mastery', requirement: '5 bài SQL đạt >= 90%', xpReward: 100, quotaReward: 3, totalEarnedBy: 152 },
  { id: 'bdg_7', code: 'flashcard-hero', name: 'Anh hùng flashcard', description: 'Ôn 500 lượt flashcard.', icon: 'layers', rarity: 'rare', category: 'study', requirement: 'Ôn 500 flashcard', xpReward: 90, quotaReward: 2, totalEarnedBy: 274 },
  { id: 'bdg_8', code: 'helper', name: 'Người giúp đỡ', description: 'Có 10 câu trả lời được chấp nhận trên diễn đàn.', icon: 'hand-heart', rarity: 'epic', category: 'social', requirement: '10 câu trả lời được chấp nhận', xpReward: 150, quotaReward: 5, totalEarnedBy: 98 },
  { id: 'bdg_9', code: 'contributor', name: 'Người đóng góp', description: 'Đóng góp 5 tài liệu được duyệt cho cộng đồng.', icon: 'upload-cloud', rarity: 'epic', category: 'contribution', requirement: '5 tài liệu được duyệt', xpReward: 180, quotaReward: 5, totalEarnedBy: 71 },
  { id: 'bdg_10', code: 'marathon', name: 'Bền bỉ', description: 'Học 300 phút trong một tuần.', icon: 'timer', rarity: 'common', category: 'challenge', requirement: '300 phút trong 1 tuần', xpReward: 70, quotaReward: 1, totalEarnedBy: 520 },
  { id: 'bdg_11', code: 'ai-saver', name: 'Người tiết kiệm AI', description: 'Dùng FAQ hoặc cache thay vì gọi AI 50 lần.', icon: 'leaf', rarity: 'rare', category: 'challenge', requirement: '50 lượt dùng FAQ/cache', xpReward: 80, quotaReward: 4, totalEarnedBy: 233 },
  { id: 'bdg_12', code: 'legend', name: 'Huyền thoại học tập', description: 'Đạt cấp độ 8 và streak 60 ngày.', icon: 'crown', rarity: 'legendary', category: 'mastery', requirement: 'Cấp 8 và streak 60 ngày', xpReward: 500, quotaReward: 30, totalEarnedBy: 7 },
];

const earnedBadgeCodes = ['first-step', 'night-owl', 'streak-7', 'algo-slayer', 'marathon', 'ai-saver'];

export const mockUserBadges: UserBadge[] = mockBadges.map((badge) => {
  const isEarned = earnedBadgeCodes.includes(badge.code);
  const progressSeed: Record<string, { current: number; target: number }> = {
    'streak-30': { current: 12, target: 30 },
    'sql-master': { current: 3, target: 5 },
    'flashcard-hero': { current: 386, target: 500 },
    helper: { current: 4, target: 10 },
    contributor: { current: 1, target: 5 },
    legend: { current: 4, target: 8 },
  };
  const progress = progressSeed[badge.code] ?? { current: 1, target: 1 };
  return {
    badge,
    earnedAt: isEarned ? dayOffset(-(mockBadges.indexOf(badge) * 3 + 2)).toISOString() : '',
    progressPercent: isEarned ? 100 : Math.round((progress.current / progress.target) * 100),
    isEarned,
    current: isEarned ? progress.target : progress.current,
    target: progress.target,
  };
});

/** Nhiệm vụ */
export const mockQuests: Quest[] = [
  { id: 'q_d1', period: 'daily', title: 'Học 45 phút', description: 'Tích luỹ 45 phút học hiệu quả trong hôm nay.', icon: 'clock', target: 45, current: 45, unit: 'phút', xpReward: 30, quotaReward: 0, completed: true, claimed: true, expiresAt: dayOffset(1).toISOString() },
  { id: 'q_d2', period: 'daily', title: 'Ôn 20 flashcard', description: 'Ôn ít nhất 20 thẻ đến hạn.', icon: 'layers', target: 20, current: 12, unit: 'thẻ', xpReward: 25, quotaReward: 0, completed: false, claimed: false, expiresAt: dayOffset(1).toISOString() },
  { id: 'q_d3', period: 'daily', title: 'Hoàn thành 1 video', description: 'Đạt ngưỡng bao phủ để đánh dấu hoàn thành một video.', icon: 'play-circle', target: 1, current: 0, unit: 'video', xpReward: 35, quotaReward: 1, completed: false, claimed: false, expiresAt: dayOffset(1).toISOString() },
  { id: 'q_d4', period: 'daily', title: 'Ghi chú bài học', description: 'Tạo ít nhất 2 ghi chú gắn với tài liệu.', icon: 'notebook-pen', target: 2, current: 1, unit: 'ghi chú', xpReward: 20, quotaReward: 0, completed: false, claimed: false, expiresAt: dayOffset(1).toISOString() },
  { id: 'q_w1', period: 'weekly', title: 'Học 300 phút trong tuần', description: 'Tổng thời gian học hiệu quả từ thứ Hai đến Chủ nhật.', icon: 'calendar-check', target: 300, current: 214, unit: 'phút', xpReward: 120, quotaReward: 3, completed: false, claimed: false, expiresAt: dayOffset(4).toISOString() },
  { id: 'q_w2', period: 'weekly', title: 'Giải 3 bài luyện code', description: 'Nộp và đạt ít nhất 3 bài luyện code.', icon: 'code-2', target: 3, current: 1, unit: 'bài', xpReward: 100, quotaReward: 2, completed: false, claimed: false, expiresAt: dayOffset(4).toISOString() },
  { id: 'q_w3', period: 'weekly', title: 'Đạt 1 bài kiểm tra trên 8 điểm', description: 'Làm bài trắc nghiệm và đạt từ 8 điểm trở lên.', icon: 'list-checks', target: 1, current: 1, unit: 'bài', xpReward: 90, quotaReward: 2, completed: true, claimed: false, expiresAt: dayOffset(4).toISOString() },
];

/** Streak */
export const mockStreak: StreakInfo = {
  current: 12,
  longest: 21,
  lastStudyDate: dayOffset(0).toISOString().slice(0, 10),
  studiedToday: true,
  todayMinutes: 80,
  todayTargetMinutes: 90,
  hoursUntilLose: 5.4,
  weekMap: Array.from({ length: 7 }, (_, index) => {
    const date = dayOffset(-6 + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const minutes = mockStudySessions
      .filter((session) => session.startedAt.slice(0, 10) === key)
      .reduce((total, session) => total + Math.round(session.activeSeconds / 60), 0);
    return { date: key, studied: minutes > 0, minutes };
  }),
  atRisk: computeStreakAtRisk(80, 90),
  freezeAvailable: 1,
};

/** Streak sắp mất khi thời gian học hôm nay chưa đạt một nửa mục tiêu */
function computeStreakAtRisk(todayMinutes: number, target: number): boolean {
  return todayMinutes < target * 0.5;
}

/** Bảng xếp hạng */
function buildLeaderboardEntries(): LeaderboardEntry[] {
  const rand = seeded(7_723);
  const names = [
    { id: 'usr_student_06', name: 'Hoàng Thùy Linh', className: 'DH13-CNTT' },
    { id: 'usr_student_01', name: 'Trần Văn Long', className: 'DH12-CNTT' },
    { id: 'usr_student_04', name: 'Vũ Thị Mai', className: 'DH12-CNTT' },
    { id: 'usr_student_02', name: 'Phạm Thu Hà', className: 'DH13-CNTT' },
    { id: 'usr_student_10', name: 'Lâm Ngọc Trân', className: 'DH15-CNTT' },
    { id: 'usr_student_08', name: 'Ngô Thị Yến', className: 'DH14-CNTT' },
    { id: 'usr_student_09', name: 'Trịnh Quốc Cường', className: 'DH13-CNTT' },
    { id: 'usr_student_05', name: 'Đỗ Minh Quân', className: 'DH15-CNTT' },
    { id: 'usr_student_03', name: 'Nguyễn Đức Huy', className: 'DH14-CNTT' },
    { id: 'usr_student_07', name: 'Bùi Anh Tuấn', className: 'DH12-CNTT' },
  ];
  const xpValues = [1_684, 1_240, 1_128, 986, 874, 742, 638, 512, 386, 244];

  return names.map((entry, index) => ({
    userId: entry.id,
    rank: index + 1,
    fullName: entry.name,
    className: entry.className,
    xp: xpValues[index] ?? 0,
    studyMinutes: Math.round(((xpValues[index] ?? 0) / 2) * 0.92),
    streakDays: rand.int(2, 24),
    badges: rand.int(2, 8),
    level: Math.min(8, Math.max(1, Math.round((xpValues[index] ?? 0) / 220))),
    isCurrentUser: entry.id === 'usr_student_01',
    anonymous: index === 5,
  }));
}

export const mockLeaderboards: Leaderboard[] = [
  {
    scope: 'class',
    period: 'week',
    entries: buildLeaderboardEntries().slice(0, 8),
    updatedAt: new Date().toISOString(),
  },
  {
    scope: 'cohort',
    period: 'week',
    entries: buildLeaderboardEntries(),
    updatedAt: new Date().toISOString(),
  },
  {
    scope: 'course',
    period: 'month',
    entries: buildLeaderboardEntries().slice(1, 9),
    updatedAt: new Date().toISOString(),
  },
];

/** Heatmap hoạt động (kiểu GitHub) - 26 tuần gần nhất */
export const mockHeatmap: ActivityHeatmap = (() => {
  const cells = new Array<ActivityHeatmap['cells'][number]>();
  const minutesByDate = new Map<string, number>();
  const xpByDate = new Map<string, number>();
  mockStudySessions.forEach((session) => {
    const key = session.startedAt.slice(0, 10);
    minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + Math.round(session.activeSeconds / 60));
    xpByDate.set(key, (xpByDate.get(key) ?? 0) + session.xpEarned);
  });

  const totalDays = 26 * 7;
  const maxMinutes = Math.max(...Array.from(minutesByDate.values()), 1);

  for (let index = totalDays - 1; index >= 0; index -= 1) {
    const date = dayOffset(-index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const minutes = minutesByDate.get(key) ?? 0;
    const ratio = minutes / maxMinutes;
    const level: 0 | 1 | 2 | 3 | 4 = minutes === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 0.8 ? 3 : 4;
    cells.push({ date: key, minutes, level, xp: xpByDate.get(key) ?? 0 });
  }

  const activeDays = cells.filter((cell) => cell.minutes > 0).length;
  return {
    cells,
    totalActiveDays: activeDays,
    currentStreak: mockStreak.current,
    longestStreak: mockStreak.longest,
    maxMinutes,
  };
})();

/** Quy tắc chống lạm dụng XP */
export const mockXpAntiAbuseRules: XpAntiAbuseRule[] = [
  { id: 'rule_1', name: 'Giới hạn XP theo thời gian học', description: 'Chỉ cộng XP theo thời gian học hiệu quả đã được xác thực, tối đa 300 phút mỗi ngày.', dailyCapMinutes: 300, minimumEffectiveMinutes: 1, enabled: true },
  { id: 'rule_2', name: 'Không tính thời gian tua nhanh', description: 'Khoảng thời gian tua qua không được tính vào % bao phủ và thời gian học.', dailyCapMinutes: 300, minimumEffectiveMinutes: 1, enabled: true },
  { id: 'rule_3', name: 'Một tab học tại một thời điểm', description: 'Chỉ tab đang giữ khoá phiên học được ghi nhận thời gian.', dailyCapMinutes: 300, minimumEffectiveMinutes: 1, enabled: true },
  { id: 'rule_4', name: 'Tạm dừng khi không tương tác', description: 'Sau 5 phút không tương tác, hệ thống hỏi xác nhận và ngừng cộng thời gian.', dailyCapMinutes: 300, minimumEffectiveMinutes: 1, enabled: true },
];
