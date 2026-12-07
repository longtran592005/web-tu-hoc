import { describe, expect, it } from 'vitest';
import {
  aggregateCourseProgress,
  analyzeClassDashboard,
  buildScoreHistogram,
  clusterAiQuestions,
  rankTopMissedConcepts,
  type ClassAnalyticsInputStudent,
  type ConceptMistakeInput,
} from '../class-analytics';
import type { AiUsageLog } from '@/types/ai';

function makeStudent(overrides: Partial<ClassAnalyticsInputStudent> = {}): ClassAnalyticsInputStudent {
  return {
    userId: 'usr_test_1',
    fullName: 'Nguyễn Văn A',
    studentCode: '2300001',
    className: 'DH12-CNTT',
    metrics: {
      activeDays14: 8,
      totalEvents: 45,
      daysSinceLastActive: 2,
      minutes7d: 140,
      minutes7dBefore: 120,
      quizAvg5: 75,
      quizAvg5Before: 70,
      quizAttempts14: 4,
      codeSubmissions14: 3,
      overdueCount: 0,
    },
    xp7d: 300,
    xp7dBefore: 250,
    courseProgress: [
      { courseId: 'crs_dsa', courseName: 'Cấu trúc dữ liệu & Giải thuật', completedPercent: 60 },
      { courseId: 'crs_db', courseName: 'Cơ sở dữ liệu', completedPercent: 80 },
    ],
    ...overrides,
  };
}

describe('class-analytics · lớp rỗng và thiếu dữ liệu', () => {
  it('xử lý an toàn lớp rỗng: 0 sinh viên, không log AI, không crash NaN', () => {
    const summary = analyzeClassDashboard({
      students: [],
      aiLogs: [],
      conceptMistakes: [],
    });

    expect(summary.totalStudents).toBe(0);
    expect(summary.activeStudents7d).toBe(0);
    expect(summary.activeStudents14d).toBe(0);
    expect(summary.activeStudents30d).toBe(0);
    expect(summary.averageMinutes7d).toBe(0);
    expect(summary.averageMinutes30d).toBe(0);
    expect(summary.averageQuizScore).toBeNull();
    expect(summary.atRiskCount).toBe(0);
    expect(summary.riskByLevel).toEqual({ none: 0, low: 0, medium: 0, high: 0 });
    expect(summary.courseProgress).toEqual([]);
    expect(summary.topMissedConcepts).toEqual([]);
    expect(summary.aiQuestionClusters).toEqual([]);
    expect(summary.students).toEqual([]);
    expect(summary.scoreHistogram?.every((bin) => bin.count === 0 && bin.percent === 0)).toBe(true);
  });
});

describe('class-analytics · sinh viên hoạt động 7/14/30 ngày & thời gian học trung bình', () => {
  it('đếm chính xác sinh viên hoạt động theo các cửa sổ 7d, 14d, 30d', () => {
    const s1 = makeStudent({
      userId: 'st1',
      metrics: {
        activeDays14: 6,
        totalEvents: 30,
        daysSinceLastActive: 2, // 7d: yes, 14d: yes, 30d: yes
        minutes7d: 100,
        minutes7dBefore: 80,
        quizAvg5: 80,
        quizAvg5Before: 70,
        quizAttempts14: 3,
        codeSubmissions14: 2,
        overdueCount: 0,
      },
    });

    const s2 = makeStudent({
      userId: 'st2',
      metrics: {
        activeDays14: 2,
        totalEvents: 25,
        daysSinceLastActive: 10, // 7d: no, 14d: yes (days<=14), 30d: yes
        minutes7d: 0,
        minutes7dBefore: 120,
        quizAvg5: 65,
        quizAvg5Before: 70,
        quizAttempts14: 1,
        codeSubmissions14: 0,
        overdueCount: 0,
      },
    });

    const s3 = makeStudent({
      userId: 'st3',
      metrics: {
        activeDays14: 0,
        totalEvents: 15,
        daysSinceLastActive: 22, // 7d: no, 14d: no, 30d: yes
        minutes7d: 0,
        minutes7dBefore: 0,
        quizAvg5: 50,
        quizAvg5Before: 60,
        quizAttempts14: 0,
        codeSubmissions14: 0,
        overdueCount: 1,
      },
    });

    const s4 = makeStudent({
      userId: 'st4',
      metrics: {
        activeDays14: 0,
        totalEvents: 0, // không có hoạt động
        daysSinceLastActive: undefined,
        minutes7d: 0,
        minutes7dBefore: 0,
        quizAvg5: null,
        quizAvg5Before: null,
        quizAttempts14: 0,
        codeSubmissions14: 0,
        overdueCount: 0,
      },
    });

    const summary = analyzeClassDashboard({
      students: [s1, s2, s3, s4],
    });

    expect(summary.totalStudents).toBe(4);
    expect(summary.activeStudents7d).toBe(1); // s1
    expect(summary.activeStudents14d).toBe(2); // s1, s2
    expect(summary.activeStudents30d).toBe(3); // s1, s2, s3

    // Thời gian học trung bình:
    // 7d: (100 + 0 + 0 + 0) / 4 = 25
    expect(summary.averageMinutes7d).toBe(25);
    // 30d (minutes7d + minutes7dBefore): (180 + 120 + 0 + 0) / 4 = 75
    expect(summary.averageMinutes30d).toBe(75);
    // Điểm quiz trung bình: (80 + 65 + 50) / 3 = 65 (s4 là null)
    expect(summary.averageQuizScore).toBe(65);
  });
});

describe('class-analytics · tiến độ môn học', () => {
  it('tổng hợp chính xác tiến độ theo từng môn', () => {
    const s1 = makeStudent({
      courseProgress: [
        { courseId: 'crs_dsa', courseName: 'Cấu trúc dữ liệu', completedPercent: 80 },
        { courseId: 'crs_db', courseName: 'Cơ sở dữ liệu', completedPercent: 100 },
      ],
    });
    const s2 = makeStudent({
      courseProgress: [
        { courseId: 'crs_dsa', courseName: 'Cấu trúc dữ liệu', completedPercent: 40 },
      ],
    });

    const progress = aggregateCourseProgress([s1, s2]);
    expect(progress).toHaveLength(2);

    const dsa = progress.find((p) => p.courseId === 'crs_dsa');
    expect(dsa?.enrolledCount).toBe(2);
    expect(dsa?.averageProgress).toBe(60); // (80 + 40) / 2

    const db = progress.find((p) => p.courseId === 'crs_db');
    expect(db?.enrolledCount).toBe(1);
    expect(db?.averageProgress).toBe(100);
  });
});

describe('class-analytics · histogram điểm', () => {
  it('chia dải điểm thành 4 nhóm chuẩn (<50, 50-69, 70-84, 85-100)', () => {
    const scores = [30, 45, 55, 60, 68, 72, 80, 90, 95, 100]; // 10 điểm
    const histogram = buildScoreHistogram(scores);

    expect(histogram).toHaveLength(4);

    const binLt50 = histogram.find((b) => b.range === '< 50');
    expect(binLt50?.count).toBe(2); // 30, 45
    expect(binLt50?.percent).toBe(20);

    const bin50_69 = histogram.find((b) => b.range === '50 - 69');
    expect(bin50_69?.count).toBe(3); // 55, 60, 68
    expect(bin50_69?.percent).toBe(30);

    const bin70_84 = histogram.find((b) => b.range === '70 - 84');
    expect(bin70_84?.count).toBe(2); // 72, 80
    expect(bin70_84?.percent).toBe(20);

    const bin85_100 = histogram.find((b) => b.range === '85 - 100');
    expect(bin85_100?.count).toBe(3); // 90, 95, 100
    expect(bin85_100?.percent).toBe(30);
  });
});

describe('class-analytics · xếp hạng khái niệm sai nhiều (có số mẫu tối thiểu)', () => {
  it('lọc bỏ khái niệm có số mẫu < minSample và xếp hạng theo tỉ lệ sai', () => {
    const mistakes: ConceptMistakeInput[] = [
      // c1: 4 lần làm, 3 lần sai => wrongRate = 75%
      { conceptId: 'c1', conceptName: 'Cây đỏ đen', isCorrect: false },
      { conceptId: 'c1', conceptName: 'Cây đỏ đen', isCorrect: false },
      { conceptId: 'c1', conceptName: 'Cây đỏ đen', isCorrect: false },
      { conceptId: 'c1', conceptName: 'Cây đỏ đen', isCorrect: true },

      // c2: 5 lần làm, 2 lần sai => wrongRate = 40%
      { conceptId: 'c2', conceptName: 'Khóa ngoại SQL', isCorrect: false },
      { conceptId: 'c2', conceptName: 'Khóa ngoại SQL', isCorrect: false },
      { conceptId: 'c2', conceptName: 'Khóa ngoại SQL', isCorrect: true },
      { conceptId: 'c2', conceptName: 'Khóa ngoại SQL', isCorrect: true },
      { conceptId: 'c2', conceptName: 'Khóa ngoại SQL', isCorrect: true },

      // c3: 2 lần làm, cả 2 đều sai (100%) nhưng tổng mẫu = 2 (< minSample 3) => BỊ LOẠI
      { conceptId: 'c3', conceptName: 'Deadlock Banker', isCorrect: false },
      { conceptId: 'c3', conceptName: 'Deadlock Banker', isCorrect: false },
    ];

    const ranked = rankTopMissedConcepts(mistakes, 3);
    expect(ranked).toHaveLength(2); // c3 bị loại vì total < 3
    expect(ranked[0]?.conceptId).toBe('c1');
    expect(ranked[0]?.wrongRate).toBe(75);
    expect(ranked[0]?.wrongCount).toBe(3);
    expect(ranked[0]?.totalAttempts).toBe(4);

    expect(ranked[1]?.conceptId).toBe('c2');
    expect(ranked[1]?.wrongRate).toBe(40);
  });
});

describe('class-analytics · nhóm câu hỏi AI tương tự', () => {
  it('phân cụm chính xác các câu hỏi theo chủ đề môn học', () => {
    const logs: Partial<AiUsageLog>[] = [
      { id: '1', question: 'Giải thích cú pháp con trỏ trong C++' },
      { id: '2', question: 'Cách khai báo biến và hàm trong Python' },
      { id: '3', question: 'Cú pháp câu lệnh SELECT JOIN trong SQL' },
      { id: '4', question: 'Khóa chính và quan hệ bảng CSDL' },
      { id: '5', question: 'Thuật toán sắp xếp QuickSort và độ phức tạp cây' },
      { id: '6', question: 'Điều kiện xảy ra Deadlock trong Hệ điều hành' },
      { id: '7', question: 'Thời gian thi giữa kỳ là ngày nào?' },
    ];

    const clusters = clusterAiQuestions(logs as AiUsageLog[]);
    expect(clusters.length).toBeGreaterThanOrEqual(3);

    const csdlCluster = clusters.find((c) => c.cluster === 'Cơ sở dữ liệu & SQL');
    expect(csdlCluster).toBeDefined();
    expect(csdlCluster?.count).toBe(2);

    const codeCluster = clusters.find((c) => c.cluster === 'Lập trình & Cú pháp');
    expect(codeCluster).toBeDefined();
    expect(codeCluster?.count).toBe(2);

    const dsaCluster = clusters.find((c) => c.cluster === 'Cấu trúc dữ liệu & Thuật toán');
    expect(dsaCluster).toBeDefined();
    expect(dsaCluster?.count).toBe(1);

    const osCluster = clusters.find((c) => c.cluster === 'Hệ điều hành & Mạng');
    expect(osCluster).toBeDefined();
    expect(osCluster?.count).toBe(1);

    const generalCluster = clusters.find((c) => c.cluster === 'Hỏi đáp chung & Khác');
    expect(generalCluster).toBeDefined();
    expect(generalCluster?.count).toBe(1);
  });
});
