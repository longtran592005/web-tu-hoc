import type {
  AiQuestionCluster,
  AiSavingsBreakdown,
  ClassAnalyticsStudentRow,
  ClassAnalyticsSummary,
  CourseProgressSummaryMetric,
  MissedConceptMetric,
  RiskLevel,
  RiskReasonDetail,
  ScoreHistogramBin,
  StudentRiskMetrics,
} from '@/types';
import type { AiUsageLog } from '@/types/ai';
import { assessStudentRisk } from './early-warning';
import { estimateSavings } from './ai-savings';

/**
 * **PHÂN TÍCH LỚP HỌC THUẦN TÚY** (Pure class analytics logic)
 *
 * Hàm thuần không phụ thuộc cơ sở dữ liệu, mock hay mạng.
 * Nhận dữ liệu sinh viên, nhật ký AI và dữ liệu bài tập/khái niệm,
 * trả về cấu trúc phân tích tổng quan cho dashboard giảng viên.
 */

export interface ClassAnalyticsInputStudent {
  userId: string;
  fullName: string;
  studentCode: string;
  className: string;
  metrics: StudentRiskMetrics;
  xp7d: number;
  xp7dBefore: number;
  dataSource?: 'real' | 'simulated';
  courseProgress?: Array<{
    courseId: string;
    courseName: string;
    completedPercent: number;
  }>;
}

export interface ConceptMistakeInput {
  conceptId: string;
  conceptName: string;
  isCorrect: boolean;
  studentId?: string;
}

export interface ClassAnalyticsOptions {
  classNameFilter?: string;
  simulatedMarker?: string;
  /** Số mẫu tối thiểu để xếp hạng khái niệm sai nhiều (mặc định 3) */
  minSampleForConcept?: number;
}

export interface ClassAnalyticsInput {
  students: ClassAnalyticsInputStudent[];
  aiLogs?: AiUsageLog[];
  conceptMistakes?: ConceptMistakeInput[];
  options?: ClassAnalyticsOptions;
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}

/** Tạo histogram điểm số từ danh sách điểm trung bình của sinh viên */
export function buildScoreHistogram(scores: number[]): ScoreHistogramBin[] {
  const bins: Array<{ range: string; min: number; max: number }> = [
    { range: '< 50', min: 0, max: 49 },
    { range: '50 - 69', min: 50, max: 69 },
    { range: '70 - 84', min: 70, max: 84 },
    { range: '85 - 100', min: 85, max: 100 },
  ];

  const total = scores.length;
  return bins.map((bin) => {
    const count = scores.filter((s) => s >= bin.min && s <= bin.max).length;
    const percent = total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;
    return {
      range: bin.range,
      min: bin.min,
      max: bin.max,
      count,
      percent,
    };
  });
}

/** Xếp hạng các khái niệm sai nhiều với ngưỡng số mẫu tối thiểu */
export function rankTopMissedConcepts(
  mistakes: ConceptMistakeInput[] = [],
  minSample = 3,
): MissedConceptMetric[] {
  if (mistakes.length === 0) return [];

  const grouped = new Map<string, { conceptName: string; total: number; wrong: number }>();

  for (const item of mistakes) {
    const existing = grouped.get(item.conceptId) ?? {
      conceptName: item.conceptName,
      total: 0,
      wrong: 0,
    };
    existing.total += 1;
    if (!item.isCorrect) {
      existing.wrong += 1;
    }
    grouped.set(item.conceptId, existing);
  }

  const results: MissedConceptMetric[] = [];
  for (const [conceptId, data] of grouped.entries()) {
    if (data.total >= minSample) {
      const wrongRate = Number(((data.wrong / data.total) * 100).toFixed(1));
      results.push({
        conceptId,
        conceptName: data.conceptName,
        wrongCount: data.wrong,
        totalAttempts: data.total,
        wrongRate,
      });
    }
  }

  // Sắp xếp theo tỉ lệ sai giảm dần, rồi đến số câu sai
  return results.sort((a, b) => b.wrongRate - a.wrongRate || b.wrongCount - a.wrongCount);
}

/** Nhóm câu hỏi AI tương tự theo chủ đề */
export function clusterAiQuestions(logs: AiUsageLog[] = []): AiQuestionCluster[] {
  if (logs.length === 0) return [];

  const clusters: Record<string, { keywords: RegExp; questions: string[] }> = {
    'Cơ sở dữ liệu & SQL': {
      keywords: /(sql|csdl|database|select|join|khóa|khoá|table|bảng|quan hệ|transaction|acid)/i,
      questions: [],
    },
    'Cấu trúc dữ liệu & Thuật toán': {
      keywords: /(thuật toán|giải thuật|cây|tree|đồ thị|graph|sort|sắp xếp|search|tìm kiếm|stack|queue|ngăn xếp|hàng đợi|băm|hash)/i,
      questions: [],
    },
    'Lập trình & Cú pháp': {
      keywords: /(cú pháp|syntax|hàm|function|biến|con trỏ|pointer|class|lớp|oop|python|c\+\+|java|javascript|mảng|array)/i,
      questions: [],
    },
    'Hệ điều hành & Mạng': {
      keywords: /(hđh|hệ điều hành|tiến trình|process|thread|luồng|deadlock|mạng|network|tcp|ip|bộ nhớ|memory|phân trang)/i,
      questions: [],
    },
  };

  const otherQuestions: string[] = [];

  for (const log of logs) {
    const text = (log.promptPreview || log.question || '').trim();
    if (!text) continue;

    let matched = false;
    for (const cluster of Object.values(clusters)) {
      if (cluster.keywords.test(text)) {
        cluster.questions.push(text);
        matched = true;
        break;
      }
    }
    if (!matched) {
      otherQuestions.push(text);
    }
  }

  const result: AiQuestionCluster[] = [];
  for (const [name, cluster] of Object.entries(clusters)) {
    if (cluster.questions.length > 0) {
      result.push({
        cluster: name,
        count: cluster.questions.length,
        sampleQuestions: Array.from(new Set(cluster.questions)).slice(0, 3),
      });
    }
  }

  if (otherQuestions.length > 0) {
    result.push({
      cluster: 'Hỏi đáp chung & Khác',
      count: otherQuestions.length,
      sampleQuestions: Array.from(new Set(otherQuestions)).slice(0, 3),
    });
  }

  return result.sort((a, b) => b.count - a.count);
}

/** Tổng hợp tiến độ môn học của các sinh viên */
export function aggregateCourseProgress(
  students: ClassAnalyticsInputStudent[],
): CourseProgressSummaryMetric[] {
  const map = new Map<string, { courseName: string; totalProgress: number; count: number }>();

  for (const student of students) {
    if (!student.courseProgress) continue;
    for (const cp of student.courseProgress) {
      const existing = map.get(cp.courseId) ?? {
        courseName: cp.courseName,
        totalProgress: 0,
        count: 0,
      };
      existing.totalProgress += cp.completedPercent;
      existing.count += 1;
      map.set(cp.courseId, existing);
    }
  }

  const result: CourseProgressSummaryMetric[] = [];
  for (const [courseId, val] of map.entries()) {
    result.push({
      courseId,
      courseName: val.courseName,
      averageProgress: val.count > 0 ? Number((val.totalProgress / val.count).toFixed(1)) : 0,
      enrolledCount: val.count,
    });
  }

  return result.sort((a, b) => b.enrolledCount - a.enrolledCount);
}

/**
 * Hàm thuần tính toán toàn bộ Dashboard phân tích lớp học
 */
export function analyzeClassDashboard(input: ClassAnalyticsInput): ClassAnalyticsSummary {
  const { students = [], aiLogs = [], conceptMistakes = [], options = {} } = input;
  const minSample = options.minSampleForConcept ?? 3;
  const simMarker = options.simulatedMarker ?? 'Mô phỏng — seed cố định';

  // Lớp rỗng / thiếu dữ liệu: trả về cấu trúc chuẩn mặc định an toàn không crash
  if (students.length === 0) {
    const emptySavings: AiSavingsBreakdown = estimateSavings([]);
    return {
      simulatedDataNote: simMarker,
      classNameFilter: options.classNameFilter,
      generatedAt: new Date().toISOString(),
      totalStudents: 0,
      activeStudents7d: 0,
      activeStudents14d: 0,
      activeStudents30d: 0,
      averageMinutes7d: 0,
      averageMinutes30d: 0,
      averageQuizScore: null,
      scoreHistogram: buildScoreHistogram([]),
      courseProgress: [],
      topMissedConcepts: [],
      aiQuestionClusters: clusterAiQuestions(aiLogs),
      totalXp: 0,
      aiRequests30d: aiLogs.length,
      aiCostUsd30d: Number(aiLogs.reduce((sum, log) => sum + (log.costUsd || 0), 0).toFixed(4)),
      atRiskCount: 0,
      riskByLevel: { none: 0, low: 0, medium: 0, high: 0 },
      aiSavings: emptySavings,
      students: [],
    };
  }

  // Phân tích từng sinh viên
  const studentRows: ClassAnalyticsStudentRow[] = [];
  const riskByLevel: Record<RiskLevel, number> = {
    none: 0,
    low: 0,
    medium: 0,
    high: 0,
  };

  let activeCount7d = 0;
  let activeCount14d = 0;
  let activeCount30d = 0;

  const quizScores: number[] = [];

  for (const st of students) {
    const assessment = assessStudentRisk(st.metrics);
    riskByLevel[assessment.riskLevel] += 1;

    // Sinh viên hoạt động 7 ngày: minutes7d > 0 hoặc daysSinceLastActive <= 7
    const lastActive = st.metrics.daysSinceLastActive;
    if (st.metrics.minutes7d > 0 || (lastActive !== undefined && lastActive <= 7)) {
      activeCount7d += 1;
    }

    // Sinh viên hoạt động 14 ngày: activeDays14 >= 3 hoặc daysSinceLastActive <= 14
    if (st.metrics.activeDays14 >= 3 || (lastActive !== undefined && lastActive <= 14)) {
      activeCount14d += 1;
    }

    // Sinh viên hoạt động 30 ngày: có tổng sự kiện > 0 và daysSinceLastActive <= 30
    if (st.metrics.totalEvents > 0 && (lastActive === undefined || lastActive <= 30)) {
      activeCount30d += 1;
    }

    if (st.metrics.quizAvg5 !== null) {
      quizScores.push(st.metrics.quizAvg5);
    }

    // Lọc logs AI của riêng sinh viên này
    const studentAiLogs = aiLogs.filter((log) => log.userId === st.userId);
    const aiCostUsd30d = Number(
      studentAiLogs.reduce((sum, log) => sum + (log.costUsd || 0), 0).toFixed(4),
    );

    studentRows.push({
      userId: st.userId,
      fullName: st.fullName,
      studentCode: st.studentCode,
      className: st.className,
      totalXp: (st.xp7d || 0) + (st.xp7dBefore || 0),
      minutes7d: st.metrics.minutes7d || 0,
      minutes30d: (st.metrics.minutes7d || 0) + (st.metrics.minutes7dBefore || 0),
      quizAvg5: st.metrics.quizAvg5,
      activeDays14: st.metrics.activeDays14 || 0,
      aiRequests30d: studentAiLogs.length,
      aiCostUsd30d,
      riskLevel: assessment.riskLevel,
      riskReasons: assessment.reasons,
      dataSource: st.dataSource ?? 'simulated',
    });
  }

  const atRiskCount = riskByLevel.high + riskByLevel.medium;
  const averageMinutes7d = avg(students.map((st) => st.metrics.minutes7d || 0));
  const averageMinutes30d = avg(
    students.map((st) => (st.metrics.minutes7d || 0) + (st.metrics.minutes7dBefore || 0)),
  );
  const averageQuizScore = quizScores.length > 0 ? avg(quizScores) : null;
  const totalXp = studentRows.reduce((sum, r) => sum + r.totalXp, 0);

  // Thống kê AI logs
  const totalAiCost = Number(
    aiLogs.reduce((sum, log) => sum + (log.costUsd || 0), 0).toFixed(4),
  );
  const aiSavings = estimateSavings(aiLogs);

  return {
    simulatedDataNote: simMarker,
    classNameFilter: options.classNameFilter,
    generatedAt: new Date().toISOString(),
    totalStudents: students.length,
    activeStudents7d: activeCount7d,
    activeStudents14d: activeCount14d,
    activeStudents30d: activeCount30d,
    averageMinutes7d,
    averageMinutes30d,
    averageQuizScore,
    scoreHistogram: buildScoreHistogram(quizScores),
    courseProgress: aggregateCourseProgress(students),
    topMissedConcepts: rankTopMissedConcepts(conceptMistakes, minSample),
    aiQuestionClusters: clusterAiQuestions(aiLogs),
    totalXp,
    aiRequests30d: aiLogs.length,
    aiCostUsd30d: totalAiCost,
    atRiskCount,
    riskByLevel,
    aiSavings,
    students: studentRows,
  };
}
