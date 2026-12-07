import type { AuthUser } from '@/types';
import { mockAuthUsers } from './data/users';
import { buildSimulatedAiUsageArchive, SIMULATED_AI_ARCHIVE_META } from './data/ai-logs-sim';
import { mockForumAnswers, mockForumQuestions, mockStudyGroups } from './data/community';
import { mockDemoCodeSubmissions } from './data/demo-submissions';

/**
 * Tổng hợp seed demo Mốc 8c.
 *
 * Hàm này không tạo thêm dữ liệu ngẫu nhiên: nó đọc đúng các seed cố định đang
 * dùng trong ứng dụng, kiểm tra các yêu cầu tối thiểu và trả về một snapshot để
 * `scripts/seed-demo-data.mjs` ghi ra `docs/perf/demo-seed.json`.
 */

export interface DemoSeedSummary {
  generatedFrom: 'fixed-seed';
  students: Array<{
    id: string;
    code: string;
    fullName: string;
    cohort: string;
    className: string;
  }>;
  cohorts: string[];
  ai: {
    seed: number;
    marker: string;
    rangeDays: number;
    totalLogs: number;
    perStudent: Array<{ userId: string; days: number; logs: number }>;
  };
  forum: {
    questions: number;
    answers: number;
    groups: number;
  };
  submissions: {
    total: number;
    simulated: number;
    students: number;
  };
}

function studentsOf(users: AuthUser[]) {
  return users
    .filter((user) => user.role === 'student')
    .map((user) => ({
      id: user.id,
      code: user.code,
      fullName: user.fullName,
      cohort: user.studentProfile?.cohort ?? '',
      className: user.studentProfile?.className ?? '',
      createdAt: user.createdAt,
    }));
}

export function buildDemoSeedSummary(): DemoSeedSummary {
  const students = studentsOf(mockAuthUsers);
  const archive = buildSimulatedAiUsageArchive(students);
  const perStudent = students.map((student) => {
    const logs = archive.filter((log) => log.userId === student.id);
    const days = new Set(logs.map((log) => log.createdAt.slice(0, 10)));
    return { userId: student.id, days: days.size, logs: logs.length };
  });

  const cohorts = [...new Set(students.map((student) => student.cohort).filter(Boolean))].sort();
  const simulatedSubmissions = mockDemoCodeSubmissions.filter((submission) => submission.simulated);

  return {
    generatedFrom: 'fixed-seed',
    students: students.map(({ createdAt: _createdAt, ...student }) => student),
    cohorts,
    ai: {
      seed: SIMULATED_AI_ARCHIVE_META.seed,
      marker: SIMULATED_AI_ARCHIVE_META.marker,
      rangeDays: SIMULATED_AI_ARCHIVE_META.rangeDaysMax,
      totalLogs: archive.length,
      perStudent,
    },
    forum: {
      questions: mockForumQuestions.length,
      answers: mockForumAnswers.length,
      groups: mockStudyGroups.length,
    },
    submissions: {
      total: mockDemoCodeSubmissions.length,
      simulated: simulatedSubmissions.length,
      students: new Set(mockDemoCodeSubmissions.map((submission) => submission.userId)).size,
    },
  };
}

export function assertDemoSeed(summary: DemoSeedSummary): void {
  if (summary.students.length < 12) {
    throw new Error(`Seed demo cần ít nhất 12 sinh viên, hiện có ${summary.students.length}.`);
  }
  for (const cohort of ['DH12', 'DH13', 'DH14', 'DH15']) {
    if (!summary.cohorts.includes(cohort)) {
      throw new Error(`Seed demo thiếu khoá ${cohort}.`);
    }
  }
  if (summary.ai.rangeDays !== 60) {
    throw new Error(`Nhật ký AI phải mô phỏng 60 ngày, hiện là ${summary.ai.rangeDays}.`);
  }
  for (const student of summary.ai.perStudent) {
    if (student.days !== 60) {
      throw new Error(`Sinh viên ${student.userId} chỉ có ${student.days} ngày nhật ký AI, cần 60.`);
    }
  }
  if (summary.forum.questions <= 0 || summary.forum.answers <= 0 || summary.forum.groups <= 0) {
    throw new Error('Seed demo thiếu diễn đàn hoặc nhóm học tập.');
  }
  if (summary.submissions.total <= 0 || summary.submissions.simulated !== summary.submissions.total) {
    throw new Error('Seed demo thiếu bài nộp mô phỏng.');
  }
}
