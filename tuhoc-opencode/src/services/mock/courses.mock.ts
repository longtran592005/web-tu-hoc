import { db } from './db';
import { MOCK_LATENCY, mockDelay, matchKeyword, paginate } from './mock-utils';
import { AppError } from '@/lib/errors';
import type { CoursesService } from '../courses.service';
import type {
  Chapter,
  Course,
  CourseProgressSummary,
  EnrolledCourse,
  ID,
  Major,
  Semester,
  StudyHeartbeatPayload,
} from '@/types';

/** Bản đồ tên môn viết tắt để hiển thị nhãn ngắn */
function toProgressSummary(course: Course, enrolled: EnrolledCourse | undefined): CourseProgressSummary {
  const decks = db.decks.filter((deck) => deck.courseId === course.id);
  const flashcardMastered = decks.reduce((total, deck) => total + deck.masteredCount, 0);
  const sessions = db.studySessions.filter((session) => session.courseId === course.id);

  return {
    courseId: course.id,
    courseName: course.name,
    shortName: course.shortName,
    colorHex: course.colorHex,
    progressPercent: enrolled?.progressPercent ?? 0,
    studyMinutes: enrolled?.studyMinutes ?? Math.round(sessions.reduce((total, s) => total + s.activeSeconds, 0) / 60),
    documentsCompleted: enrolled?.completedDocuments ?? 0,
    documentsTotal: enrolled?.totalDocuments ?? course.documentCount,
    quizzesTaken: Math.max(0, Math.round(sessions.length / 3)),
    averageQuizScore: Number((6.4 + (enrolled?.progressPercent ?? 0) / 25).toFixed(1)),
    flashcardsMastered: flashcardMastered,
    codeSolved: Math.max(0, Math.round(sessions.length / 4)),
    currentScore: enrolled?.currentScore ?? 0,
    trend:
      (enrolled?.progressPercent ?? 0) >= 60 ? 'up' : (enrolled?.progressPercent ?? 0) >= 35 ? 'stable' : 'down',
  };
}

export const mockCoursesService: CoursesService = {
  async list(params) {
    await mockDelay(MOCK_LATENCY.fast);
    let items = [...db.courses];
    if (params?.semesterId) items = items.filter((course) => course.semesterId === params.semesterId);
    if (params?.majorId) items = items.filter((course) => course.majorId === params.majorId);
    if (params?.search) items = items.filter((course) => matchKeyword(`${course.name} ${course.code} ${course.shortName}`, params.search));
    return items;
  },

  async getById(courseId: ID): Promise<Course> {
    await mockDelay(MOCK_LATENCY.fast);
    const course = db.courses.find((item) => item.id === courseId);
    if (!course) throw AppError.notFound('Không tìm thấy môn học.');
    return course;
  },

  async getChapters(courseId: ID): Promise<Chapter[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return db.chapters.filter((chapter) => chapter.courseId === courseId).sort((a, b) => a.index - b.index);
  },

  async getEnrolled(): Promise<EnrolledCourse[]> {
    await mockDelay(MOCK_LATENCY.normal);
    return [...db.enrollments];
  },

  async getProgressSummary(courseId?: ID): Promise<CourseProgressSummary[]> {
    await mockDelay(MOCK_LATENCY.fast);
    const enrolledIds = new Set(db.enrollments.map((item) => item.id));
    const courses = courseId ? db.courses.filter((course) => course.id === courseId) : db.courses.filter((course) => enrolledIds.has(course.id));
    return courses.map((course) =>
      toProgressSummary(
        course,
        db.enrollments.find((item) => item.id === course.id),
      ),
    );
  },

  async listMajors(): Promise<Major[]> {
    await mockDelay(MOCK_LATENCY.instant);
    const { mockMajors } = await import('./data/courses');
    return mockMajors;
  },

  async listSemesters(): Promise<Semester[]> {
    await mockDelay(MOCK_LATENCY.instant);
    const { mockSemesters } = await import('./data/courses');
    return mockSemesters;
  },

  async getCurrentSemester(): Promise<Semester> {
    await mockDelay(MOCK_LATENCY.instant);
    const { mockSemesters } = await import('./data/courses');
    const current = mockSemesters.find((semester) => semester.isCurrent);
    if (!current) throw AppError.notFound('Chưa cấu hình học kỳ hiện tại.');
    return current;
  },
};

/** Danh sách rút gọn dùng cho bộ lọc ở nhiều màn hình */
export function getCourseFilterOptions(): Array<{ label: string; value: ID }> {
  return db.courses.map((course) => ({ label: course.name, value: course.id }));
}

/** Đếm số tài liệu theo môn (dùng cho thẻ thống kê) */
export function countDocumentsByCourse(courseId: ID): number {
  return db.documents.filter((document) => document.courseId === courseId).length;
}

/** Kiểu tài liệu dùng cho thống kê thời gian học */
export function resourceTypeLabel(type: StudyHeartbeatPayload['resourceType']): string {
  switch (type) {
    case 'document':
      return 'Tài liệu';
    case 'video':
      return 'Video';
    case 'quiz':
      return 'Trắc nghiệm';
    case 'flashcard':
      return 'Flashcard';
    case 'code':
      return 'Luyện code';
    case 'essay':
      return 'Tự luận';
    default:
      return 'Khác';
  }
}

export { paginate };
