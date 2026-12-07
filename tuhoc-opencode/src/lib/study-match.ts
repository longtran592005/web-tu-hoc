import { STUDY_MATCH } from './constants';
import type { CommunityAuthor, StudyPartnerMatch } from '@/types';

/**
 * **Ghép bạn học** (mốc 6, mục 3).
 *
 * Hàm thuần tính điểm tương thích từ 4 yếu tố (có trọng số trong `STUDY_MATCH`):
 *  1. **Cùng môn đang học** (Jaccard trên tập môn);
 *  2. **Bổ trợ lẫn nhau về thành thạo** — mình mạnh chỗ nào thì bạn ấy yếu chỗ đó (và
 *     ngược lại) nên cùng nhau mới giúp được nhau;
 *  3. **Khung giờ học hay dùng** (từ thống kê Mốc 2) trùng nhau;
 *  4. **Cùng lớp/khóa** (DH12-CNTT … DH15-CNTT).
 *
 * Quy tắc riêng tư: người dùng được **TẮT** việc xuất hiện trong gợi ý (`optOut`) và
 * kết quả chỉ hiện **mức tổng quát** (`studySummary`), không lộ điểm chi tiết.
 */

export interface StudyPartnerCandidate {
  user: CommunityAuthor;
  className?: string;
  cohort?: string;
  courseIds: string[];
  /** Tỉ lệ thành thạo (0-1) theo từng môn */
  masteryByCourse: Record<string, number>;
  /** Các khung giờ (0-23) người đó hay học */
  studyHours: number[];
  /** Tổng phút học (chỉ dùng để gán mức tổng quát) */
  totalMinutes: number;
  /** Người này đã tắt việc xuất hiện trong gợi ý */
  optOut: boolean;
}

export interface StudyPartnerSelf {
  className?: string;
  cohort?: string;
  courseIds: string[];
  masteryByCourse: Record<string, number>;
  studyHours: number[];
}

/** Jaccard trên hai tập giá trị */
export function jaccardSets<T>(left: Iterable<T>, right: Iterable<T>): number {
  const a = new Set(left);
  const b = new Set(right);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  a.forEach((item) => {
    if (b.has(item)) shared += 1;
  });
  return shared / (a.size + b.size - shared);
}

/** Mức tổng quát từ tổng phút học — không lộ số liệu chi tiết cho người khác */
export function studySummaryOf(totalMinutes: number): StudyPartnerMatch['studySummary'] {
  if (totalMinutes < 600) return 'newbie';
  if (totalMinutes < 1_800) return 'steady';
  if (totalMinutes < 3_600) return 'committed';
  return 'top';
}

/** Điểm tương thích 0-1 giữa mình và một ứng viên */
export function matchScore(self: StudyPartnerSelf, candidate: StudyPartnerCandidate): number {
  const sharedCourses = self.courseIds.filter((courseId) => candidate.courseIds.includes(courseId));

  /* 1) Cùng môn */
  const sharedCourseScore = jaccardSets(self.courseIds, candidate.courseIds);

  /* 2) Bổ trợ thành thạo: lệch nhau càng nhiều trên môn chung càng tốt */
  let complementaryScore = 0;
  if (sharedCourses.length > 0) {
    const gaps = sharedCourses.map((courseId) => {
      const mine = self.masteryByCourse[courseId] ?? 0;
      const theirs = candidate.masteryByCourse[courseId] ?? 0;
      return Math.abs(mine - theirs);
    });
    complementaryScore = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  }

  /* 3) Khung giờ học */
  const studyHoursScore = jaccardSets(self.studyHours, candidate.studyHours);

  /* 4) Cùng lớp/khóa */
  let sameClassScore = 0;
  if (self.className && candidate.className && self.className === candidate.className) sameClassScore = 1;
  else if (self.cohort && candidate.cohort && self.cohort === candidate.cohort) sameClassScore = 0.6;

  const weights = STUDY_MATCH.weights;
  const score =
    sharedCourseScore * weights.sharedCourse +
    complementaryScore * weights.complementaryMastery +
    studyHoursScore * weights.studyHours +
    sameClassScore * weights.sameClass;

  return Number(score.toFixed(4));
}

export interface StudyMatchOptions {
  limit?: number;
  minScore?: number;
  /** Chỉ gợi người cùng lớp (mặc định theo cấu hình) */
  onlySameClass?: boolean;
}

/** Gợi ý bạn học, đã sắp xếp và lọc theo quyền riêng tư */
export function suggestStudyPartners(
  self: StudyPartnerSelf,
  candidates: StudyPartnerCandidate[],
  options: StudyMatchOptions = {},
): StudyPartnerMatch[] {
  const limit = options.limit ?? STUDY_MATCH.limit;
  const minScore = options.minScore ?? STUDY_MATCH.minScore;
  const onlySameClass = options.onlySameClass ?? STUDY_MATCH.preferSameClass;

  return candidates
    .filter((candidate) => (STUDY_MATCH.respectOptOut ? !candidate.optOut : true))
    .filter((candidate) => !onlySameClass || !self.className || candidate.className === self.className)
    .map((candidate) => {
      const score = matchScore(self, candidate);
      const reasons: string[] = [];
      const sharedCourses = self.courseIds.filter((courseId) => candidate.courseIds.includes(courseId));
      if (sharedCourses.length > 0) reasons.push('shared-courses');
      const gap = sharedCourses.reduce((sum, courseId) => {
        return sum + Math.abs((self.masteryByCourse[courseId] ?? 0) - (candidate.masteryByCourse[courseId] ?? 0));
      }, 0);
      if (sharedCourses.length > 0 && gap / sharedCourses.length >= 0.3) reasons.push('complementary');
      if (jaccardSets(self.studyHours, candidate.studyHours) > 0) reasons.push('same-hours');
      if (self.className && candidate.className === self.className) reasons.push('same-class');

      return {
        user: candidate.user,
        score,
        reasons,
        sharedCourses: [],
        studySummary: studySummaryOf(candidate.totalMinutes),
        sameClass: Boolean(self.className && candidate.className === self.className),
        optOut: candidate.optOut,
      };
    })
    .filter((match) => match.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
