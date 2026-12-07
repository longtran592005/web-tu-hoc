import type { AiUsageLog, StudentRiskMetrics, SimulatedDataMeta } from '@/types';
import { dayOffset, seeded } from '../mock-utils';
import { AI_MOCK_PRICING } from '@/lib/constants';

/**
 * **NHẬT KÝ AI MÔ PHỎNG — SEED CỐ ĐỊNH** (mốc 7a).
 *
 * ⚠️ DỮ LIỆU NÀY LÀ MÔ PHỎNG, do seed LCG cố định sinh ra, dùng để phân tích AI
 * ở mốc 7b/7c (dashboard chi phí, tiết kiệm ước tính, cảnh báo sớm). Mọi bản ghi
 * đều mang `simulated: true` + `simulatedSeed` — UI **phải** hiển thị nhãn
 * "Mô phỏng — seed cố định" (khoá i18n `simulatedData.*`).
 *
 * - Nơi lưu: được sinh lại bằng seed cố định mỗi phiên (song song `data/*.ts`
 *   của mốc trước) → cùng seed ⇒ cùng dữ liệu; KHÔNG ghi localStorage để tránh
 *   phình kho bản ghi dùng chung.
 * - Khoảng thời gian: 60 ngày gần nhất cho mỗi sinh viên (đủ dài để minh hoạ
 *   xu hướng tuần/tháng trong demo).
 */

export const SIMULATED_AI_ARCHIVE_META: SimulatedDataMeta = {
  marker: 'MÔ PHỎNG — SEED CỐ ĐỊNH',
  seed: 202_710_14,
  descriptionKey: 'simulatedData.description',
  rangeDaysMin: 60,
  rangeDaysMax: 60,
  /** Mốc khai báo bộ seed (hiển thị ở UI kèm nhãn mô phỏng) */
  generatedAt: '2026-10-14T00:00:00.000Z',
};

const SIM_SEED = SIMULATED_AI_ARCHIVE_META.seed;

function seedOf(userId: string): number {
  let h = SIM_SEED;
  for (let index = 0; index < userId.length; index += 1) {
    h = (h * 31 + userId.charCodeAt(index)) % 2_147_483_646;
  }
  if (h <= 0) h += 2_147_483_000;
  return h;
}

interface StudentSimProfile {
  userId: string;
  /** Số lượt AI mỗi ngày theo archetype */
  aiPerDay: [min: number, max: number];
  /** Phần trăm lượt đi model mạnh (câu suy luận) */
  strongShare: number;
  /** Số ngày có hoạt động trong 14 ngày gần nhất */
  activeDays14: number;
  /** Sự kiện học tổng cộng (toàn kỳ mô phỏng) */
  totalEvents: number;
  /** Phút học 7 ngày gần nhất / 7 ngày trước đó */
  minutes7d: number;
  minutes7dBefore: number;
  /** Điểm quiz trung bình gần nhất / đoạn trước */
  quizAvg5: number | null;
  quizAvg5Before: number | null;
  quizAttempts14: number;
  codeSubmissions14: number;
  overdueCount: number;
  daysSinceLastActive: number;
}

/**
 * Hồ sơ cố định vài sinh viên để cảnh báo sớm có dữ liệu mức `high` và trường
 * "sinh viên mới vào" đủ báo cáo cho test; còn lại sinh bằng rng theo seed.
 */
const OVERRIDEN_PROFILES: Record<string, Partial<StudentSimProfile>> = {
  /* Cường: 9 ngày không hoạt động + học ít → mức cao */
  usr_student_07: { daysSinceLastActive: 9, activeDays14: 0, minutes7d: 0, minutes7dBefore: 140, quizAttempts14: 0, codeSubmissions14: 0, overdueCount: 1, quizAvg5: 42, quizAvg5Before: 61, totalEvents: 62, strongShare: 0.3, aiPerDay: [0, 1] },
  /* Tân: hoạt động đều nhưng bỏ bớt gần đây → mức trung bình */
  usr_student_11: { daysSinceLastActive: 1, activeDays14: 8, minutes7d: 25, minutes7dBefore: 120, quizAttempts14: 2, codeSubmissions14: 1, quizAvg5: 58, quizAvg5Before: 74, totalEvents: 41, overdueCount: 1 },
  /* Gia Bảo: sinh viên mới vào (mô phỏng) — KHÔNG đủ dữ liệu ⇒ không đánh rủi ro */
  usr_student_13: { activeDays14: 2, totalEvents: 4, minutes7d: 40, minutes7dBefore: 0, quizAttempts14: 1, codeSubmissions14: 0, quizAvg5: 64, quizAvg5Before: null, overdueCount: 0, daysSinceLastActive: 1 },
};

/** Sinh viên 1..13 + hồ sơ mô phỏng cố định theo seed */
function buildProfile(userId: string): StudentSimProfile {
  const override = OVERRIDEN_PROFILES[userId] ?? {};
  const rand = seeded(seedOf(userId));
  const base: StudentSimProfile = {
    userId,
    aiPerDay: [rand.int(0, 2), rand.int(3, 8)],
    strongShare: Number((rand.next() * 0.24 + 0.06).toFixed(2)),
    activeDays14: rand.int(6, 14),
    totalEvents: rand.int(30, 180),
    minutes7d: rand.int(40, 190),
    minutes7dBefore: rand.int(40, 200),
    quizAvg5: rand.int(55, 92),
    quizAvg5Before: rand.int(52, 94),
    quizAttempts14: rand.int(1, 6),
    codeSubmissions14: rand.int(0, 5),
    overdueCount: rand.bool(0.14) ? rand.int(1, 2) : 0,
    daysSinceLastActive: rand.int(0, 2),
  };
  return {
    ...base,
    ...override,
    userId,
  };
}

export interface SimulatedStudentProfile extends StudentRiskMetrics {
  userId: string;
  xp7d: number;
  xp7dBefore: number;
}

/** Hồ sơ dữ liệu học tập mô phỏng của một sinh viên (cố định theo seed) */
export function simulatedStudentProfile(userId: string): SimulatedStudentProfile {
  const profile = buildProfile(userId);
  const rand = seeded(seedOf(`${userId}:xp`));
  return {
    userId,
    activeDays14: profile.activeDays14,
    totalEvents: profile.totalEvents,
    daysSinceLastActive: profile.daysSinceLastActive,
    minutes7d: profile.minutes7d,
    minutes7dBefore: profile.minutes7dBefore,
    quizAvg5: profile.quizAvg5,
    quizAvg5Before: profile.quizAvg5Before,
    quizAttempts14: profile.quizAttempts14,
    codeSubmissions14: profile.codeSubmissions14,
    overdueCount: profile.overdueCount,
    xp7d: Math.round(profile.minutes7d * (0.5 + rand.next() * 0.4)),
    xp7dBefore: Math.round(profile.minutes7dBefore * (0.55 + rand.next() * 0.4)),
  };
}

const COURSES = [
  { id: 'crs_dsa', name: 'CTDL & GT' },
  { id: 'crs_db', name: 'CSDL' },
  { id: 'crs_web', name: 'Web' },
  { id: 'crs_os', name: 'HĐH' },
  { id: 'crs_ai', name: 'AI' },
  { id: 'crs_net', name: 'Tên miền' },
  { id: 'crs_c', name: 'C++' },
];
const FEATURES: AiUsageLog['feature'][] = ['chat', 'chat', 'chat', 'summary', 'flashcard', 'quiz', 'code-explain', 'essay', 'career'];

const PRICE_STRONG = AI_MOCK_PRICING['strong-v3'];
const PRICE_SMALL = AI_MOCK_PRICING['small-rag-v2'];

function costOf(model: string, tokens: number): number {
  const price = model === 'strong-v3' ? PRICE_STRONG : model === 'small-rag-v2' ? PRICE_SMALL : 0;
  return Number(((tokens / 1000) * price).toFixed(6));
}

/** Sinh nhật ký AI mô phỏng đúng 60 ngày gần nhất cho một sinh viên */
function buildLogsForStudent(
  student: { id: string; code: string; fullName: string; createdAt: string },
  seqStart: number,
): AiUsageLog[] {
  const profile = buildProfile(student.id);
  const rand = seeded(seedOf(`${student.id}:logs`));
  const logs: AiUsageLog[] = [];
  /* Đúng 60 ngày gần nhất, tính cả hôm nay: daysAgo = 59..0. */
  const rangeDays = SIMULATED_AI_ARCHIVE_META.rangeDaysMax;
  let sequence = seqStart;

  for (let daysAgo = rangeDays - 1; daysAgo >= 0; daysAgo -= 1) {
    /* Ngày hoạt động: hồ sơ inactive thì aiPerDay thấp, nhưng vẫn giữ ít nhất
       một bản ghi mỗi ngày để archive demo luôn phủ đủ 60 ngày. */
    const logCount = Math.max(1, rand.int(profile.aiPerDay[0], profile.aiPerDay[1]));
    for (let index = 0; index < logCount; index += 1) {
      const isStrong = rand.next() < profile.strongShare;
      const isFree = !isStrong && rand.next() < 0.42;
      const tokens = isStrong ? rand.int(1_400, 3_600) : isFree ? 0 : rand.int(600, 1_700);
      const iso = dayOffset(-daysAgo, rand.int(12, 23), rand.int(0, 59));
      const course = rand.pick(COURSES);
      const id = `ailog_sim_${sequence}`;
      sequence += 1;
      logs.push({
        id,
        userId: student.id,
        userName: student.fullName,
        role: 'student',
        courseId: course.id,
        courseName: course.name,
        origin: isStrong ? 'strong-model' : isFree ? 'cache' : 'document-small-model',
        model: isStrong ? 'strong-v3' : isFree ? 'n/a' : 'small-rag-v2',
        promptTokens: isFree ? 0 : Math.round(tokens * 0.6),
        completionTokens: isFree ? 0 : tokens - Math.round(tokens * 0.6),
        totalTokens: tokens,
        costUsd: isFree ? 0 : costOf(isStrong ? 'strong-v3' : 'small-rag-v2', tokens),
        latencyMs: isStrong ? rand.int(1_600, 3_900) : isFree ? rand.int(70, 260) : rand.int(180, 980),
        cacheHit: isFree,
        createdAt: iso.toISOString(),
        feature: rand.pick(FEATURES),
        /* 🏷 NHAN DỮ LIỆU: bản ghi mô phỏng bắt buộc mang cờ + seed để UI nhận biết */
        simulated: true,
        simulatedSeed: SIM_SEED,
      });
    }
  }
  return logs;
}

export function buildSimulatedAiUsageArchive(
  students: Array<{ id: string; code: string; fullName: string; createdAt: string }>,
): AiUsageLog[] {
  let sequence = 1;
  const all: AiUsageLog[] = [];
  students.forEach((student) => {
    const logs = buildLogsForStudent(student, sequence);
    all.push(...logs);
    sequence += logs.length;
  });
  return all;
}
