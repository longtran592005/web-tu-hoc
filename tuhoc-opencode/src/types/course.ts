import type { ID, ISODateString } from './common';

export interface Major {
  id: ID;
  code: string;
  name: string;
  description: string;
  totalCredits: number;
  courseIds: ID[];
}

export interface Semester {
  id: ID;
  code: string;
  name: string;
  startDate: ISODateString;
  endDate: ISODateString;
  isCurrent: boolean;
}

/** Môn học */
export interface Course {
  id: ID;
  code: string;
  name: string;
  shortName: string;
  description: string;
  credits: number;
  semesterId: ID;
  semesterName: string;
  majorId: ID;
  majorName: string;
  colorHex: string;
  icon: string;
  teacherIds: ID[];
  chapterCount: number;
  documentCount: number;
  studentCount: number;
  /** Độ khó trung bình tự đánh giá của sinh viên (1-5) */
  selfRatedDifficulty: number;
  tags: string[];
}

export interface Chapter {
  id: ID;
  courseId: ID;
  index: number;
  title: string;
  description?: string;
  documentCount: number;
  expectedMinutes: number;
}

export interface ClassRoom {
  id: ID;
  code: string;
  name: string;
  courseId: ID;
  teacherId: ID;
  studentCount: number;
  semesterId: ID;
  meetingSchedule?: string;
}

/** Môn học của một sinh viên kèm tiến độ */
export interface EnrolledCourse extends Course {
  progressPercent: number;
  studyMinutes: number;
  completedDocuments: number;
  totalDocuments: number;
  /** Điểm hiện tại của sinh viên với môn này (0-10) */
  currentScore: number;
  lastStudiedAt?: ISODateString;
  enrollmentStatus: 'enrolled' | 'completed' | 'retaking';
}

export interface CourseProgressSummary {
  courseId: ID;
  courseName: string;
  shortName: string;
  colorHex: string;
  progressPercent: number;
  studyMinutes: number;
  documentsCompleted: number;
  documentsTotal: number;
  quizzesTaken: number;
  averageQuizScore: number;
  flashcardsMastered: number;
  codeSolved: number;
  currentScore: number;
  trend: 'up' | 'down' | 'stable';
}
