import type { AntiCheatFlags, StudySession } from '@/types';
import { dayOffset, seeded } from '../mock-utils';
import { mockDocuments } from './documents';

/**
 * Nhật ký phiên học mẫu trong 90 ngày gần nhất.
 * Sinh theo seed cố định để biểu đồ và heatmap luôn ổn định giữa các lần gọi API.
 */
interface RawSession {
  daysAgo: number;
  startHour: number;
  startMinute: number;
  activeSeconds: number;
  pausedSeconds: number;
  documentIndex: number;
  completionPercent: number;
  suspicious?: boolean;
}

function buildRawSessions(): RawSession[] {
  const raw: RawSession[] = [];
  const rand = seeded(20_261_017);
  const documentPool = mockDocuments.filter(
    (doc) => doc.resourceType === 'pdf' || doc.resourceType === 'slide' || doc.resourceType === 'youtube' || doc.resourceType === 'video',
  );
  const poolSize = documentPool.length;

  for (let daysAgo = 0; daysAgo < 90; daysAgo += 1) {
    const date = dayOffset(-daysAgo);
    const weekday = date.getDay();
    // Tần suất học cao hơn vào các ngày trong tuần
    const isWeekend = weekday === 0 || weekday === 6;
    const studyProbability = isWeekend ? 0.55 : 0.85;
    // Giai đoạn gần đây chăm hơn (mô phỏng tiến bộ)
    const recentBoost = daysAgo < 21 ? 0.2 : 0;
    if (rand.next() > studyProbability + recentBoost) continue;

    const sessionCount = rand.int(1, daysAgo < 21 ? 3 : 2);
    let hour = rand.int(8, 10);
    for (let i = 0; i < sessionCount; i += 1) {
      const minutes = rand.int(25, 95);
      const minute = rand.int(0, 55);
      raw.push({
        daysAgo,
        startHour: hour,
        startMinute: minute,
        activeSeconds: minutes * 60 + rand.int(0, 55),
        pausedSeconds: rand.int(60, 900),
        documentIndex: rand.int(0, poolSize - 1),
        completionPercent: rand.int(15, 100),
        suspicious: daysAgo < 30 && rand.next() > 0.94,
      });
      hour = Math.min(22, hour + rand.int(2, 4));
    }
  }

  // Bổ sung phiên học hôm nay để đồng hồ và mục tiêu ngày có dữ liệu
  raw.push(
    {
      daysAgo: 0,
      startHour: 7,
      startMinute: 45,
      activeSeconds: 2_940,
      pausedSeconds: 420,
      documentIndex: 12, // giáo trình Lập trình Web
      completionPercent: 62,
    },
    {
      daysAgo: 0,
      startHour: 9,
      startMinute: 30,
      activeSeconds: 1_860,
      pausedSeconds: 300,
      documentIndex: 2, // video danh sách liên kết
      completionPercent: 64,
    },
  );

  return raw.sort((a, b) => b.daysAgo - a.daysAgo || a.startHour - b.startHour);
}

export const mockStudySessions: StudySession[] = buildRawSessions().map((item, index) => {
  const document = mockDocuments[item.documentIndex % mockDocuments.length]!;
  const start = dayOffset(-item.daysAgo);
  start.setHours(item.startHour, item.startMinute, 0, 0);
  const end = new Date(start.getTime() + (item.activeSeconds + item.pausedSeconds) * 1000);
  const xp = Math.round((item.activeSeconds / 60) * 2);

  return {
    id: `ses_${String(index + 1).padStart(4, '0')}`,
    userId: 'usr_student_01',
    resourceId: document.id,
    resourceTitle: document.title,
    resourceType:
      document.resourceType === 'youtube' || document.resourceType === 'video'
        ? 'video'
        : document.resourceType === 'article'
          ? 'other'
          : 'document',
    courseId: document.courseId,
    courseName: document.courseShortName,
    startedAt: start.toISOString(),
    endedAt: end.toISOString(),
    activeSeconds: item.activeSeconds,
    pausedSeconds: item.pausedSeconds,
    positionStart: 0,
    positionEnd: Math.round((item.completionPercent / 100) * (document.durationSeconds ?? document.pageCount ?? 100)),
    xpEarned: xp,
    device: index % 7 === 0 ? 'tablet' : index % 11 === 0 ? 'mobile' : 'desktop',
    completionPercent: item.completionPercent,
  };
});

export const mockAntiCheatFlags: AntiCheatFlags[] = [
  {
    tabSwitchCount: 0,
    idleEvents: 0,
    seekCount: 3,
    playbackRateAbuse: 0,
    multipleTabDetected: false,
    suspicious: false,
    reasons: [],
  },
  {
    tabSwitchCount: 11,
    idleEvents: 4,
    seekCount: 38,
    playbackRateAbuse: 2,
    multipleTabDetected: true,
    suspicious: true,
    reasons: [
      'Chuyển tab 11 lần trong phiên 62 phút',
      'Tua 38 lần, phần lớn vượt qua nội dung chưa xem',
      'Phát ở tốc độ 2x trong 18 phút liên tục',
      'Phát hiện cùng tài khoản học ở 2 tab',
    ],
  },
];
