import { env } from '@/lib/env';
import { http } from './http-client';
import { mockCoursesService } from './mock/courses.mock';
import type { Chapter, Course, CourseProgressSummary, EnrolledCourse, Major, Semester } from '@/types';

export interface CoursesService {
  list(params?: { semesterId?: string; majorId?: string; search?: string }): Promise<Course[]>;
  getById(courseId: string): Promise<Course>;
  getChapters(courseId: string): Promise<Chapter[]>;
  getEnrolled(): Promise<EnrolledCourse[]>;
  getProgressSummary(courseId?: string): Promise<CourseProgressSummary[]>;
  listMajors(): Promise<Major[]>;
  listSemesters(): Promise<Semester[]>;
  getCurrentSemester(): Promise<Semester>;
}

export const httpCoursesService: CoursesService = {
  list: (params) => http.get<Course[]>('/courses', { query: params }),
  getById: (courseId) => http.get<Course>(`/courses/${courseId}`),
  getChapters: (courseId) => http.get<Chapter[]>(`/courses/${courseId}/chapters`),
  getEnrolled: () => http.get<EnrolledCourse[]>('/courses/enrolled/me'),
  getProgressSummary: (courseId) =>
    courseId ? http.get<CourseProgressSummary[]>(`/courses/${courseId}/progress`) : http.get<CourseProgressSummary[]>('/courses/progress/me'),
  listMajors: () => http.get<Major[]>('/majors'),
  listSemesters: () => http.get<Semester[]>('/semesters'),
  getCurrentSemester: () => http.get<Semester>('/semesters/current'),
};

export const coursesService: CoursesService = env.useMock ? mockCoursesService : httpCoursesService;

export { mockCoursesService };
