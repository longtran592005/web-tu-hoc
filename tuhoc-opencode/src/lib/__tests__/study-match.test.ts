import { describe, expect, it } from 'vitest';
import { STUDY_MATCH } from '@/lib/constants';
import { jaccardSets, matchScore, studySummaryOf, suggestStudyPartners, type StudyPartnerCandidate, type StudyPartnerSelf } from '@/lib/study-match';

const SELF: StudyPartnerSelf = {
  className: 'DH13-CNTT',
  cohort: 'DH13',
  courseIds: ['crs_dsa', 'crs_web'],
  masteryByCourse: { crs_dsa: 0.9, crs_web: 0.3 },
  studyHours: [8, 9, 20, 21],
};

function candidate(overrides: Partial<StudyPartnerCandidate> = {}): StudyPartnerCandidate {
  return {
    user: { id: 'usr_1', fullName: 'Bạn A', role: 'student', reputation: 10, badges: 0, className: 'DH13-CNTT' },
    className: 'DH13-CNTT',
    cohort: 'DH13',
    courseIds: ['crs_dsa', 'crs_web'],
    masteryByCourse: { crs_dsa: 0.2, crs_web: 0.85 },
    studyHours: [8, 9, 20, 21],
    totalMinutes: 1_200,
    optOut: false,
    ...overrides,
  };
}

describe('study-match · Jaccard', () => {
  it('tính đúng tỉ lệ giao/ hợp', () => {
    expect(jaccardSets(['a', 'b'], ['b', 'c'])).toBe(1 / 3);
    expect(jaccardSets([], ['a'])).toBe(0);
    expect(jaccardSets(['a'], ['a'])).toBe(1);
  });
});

describe('study-match · điểm tương thích', () => {
  it('cùng môn + bổ trợ thành thạo + cùng giờ + cùng lớp ⇒ điểm cao', () => {
    const score = matchScore(SELF, candidate());
    expect(score).toBeGreaterThan(0.5);
    expect(score).toBeLessThanOrEqual(1);
  });

  it('khác môn, khác giờ, khác lớp ⇒ điểm thấp', () => {
    const score = matchScore(
      SELF,
      candidate({ className: 'DH15-CNTT', cohort: 'DH15', courseIds: ['crs_ai'], masteryByCourse: { crs_ai: 0.5 }, studyHours: [14] }),
    );
    expect(score).toBeLessThan(0.2);
  });

  it('bổ trợ thành thạo: lệch mạnh thẻ thì điểm cao hơn khi ngang nhau', () => {
    const complementary = matchScore(SELF, candidate({ masteryByCourse: { crs_dsa: 0.1, crs_web: 0.95 } }));
    const similar = matchScore(SELF, candidate({ masteryByCourse: { crs_dsa: 0.9, crs_web: 0.3 } }));
    expect(complementary).toBeGreaterThan(similar);
  });
});

describe('study-match · gợi ý có tôn trọng quyền riêng tư', () => {
  it('loại người đã tắt "xuất hiện trong gợi ý"', () => {
    const matches = suggestStudyPartners(SELF, [candidate({ optOut: true }), candidate({ user: { id: 'usr_2', fullName: 'Bạn B', role: 'student', reputation: 0, badges: 0, className: 'DH13-CNTT' } })]);
    expect(matches.every((match) => !match.optOut)).toBe(true);
    expect(matches.length).toBe(1);
  });

  it('chỉ hiện mức tổng quát, không lộ phút học chi tiết', () => {
    const matches = suggestStudyPartners(SELF, [candidate({ totalMinutes: 5_000 })]);
    expect(matches[0]!.studySummary).toBe('top');
    expect(matches[0]!.user.fullName).toBeTruthy();
    expect(JSON.stringify(matches)).not.toContain('5000');
  });

  it('sắp xếp giảm dần và giới hạn số gợi ý', () => {
    const many = Array.from({ length: 10 }, (_, index) =>
      candidate({
        user: { id: `usr_${index}`, fullName: `Bạn ${index}`, role: 'student', reputation: 0, badges: 0, className: 'DH13-CNTT' },
        totalMinutes: index * 100,
      }),
    );
    const matches = suggestStudyPartners(SELF, many, { limit: 3, minScore: 0 });
    expect(matches.length).toBeLessThanOrEqual(3);
    for (let index = 1; index < matches.length; index += 1) {
      expect(matches[index - 1]!.score).toBeGreaterThanOrEqual(matches[index]!.score);
    }
  });

  it('lọc theo cùng lớp khi cấu hình yêu cầu', () => {
    const matches = suggestStudyPartners(
      SELF,
      [candidate({ className: 'DH15-CNTT', cohort: 'DH15' }), candidate()],
      { onlySameClass: true, minScore: 0 },
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]!.sameClass).toBe(true);
  });

  it('mức tổng quát theo tổng phút học', () => {
    expect(studySummaryOf(0)).toBe('newbie');
    expect(studySummaryOf(700)).toBe('steady');
    expect(studySummaryOf(2_000)).toBe('committed');
    expect(studySummaryOf(4_000)).toBe('top');
  });

  it('ngưỡng điểm tối thiểu lọc bỏ người không tương thích', () => {
    const matches = suggestStudyPartners(SELF, [candidate({ className: 'DH15-CNTT', courseIds: [], masteryByCourse: {}, studyHours: [] })], {
      minScore: STUDY_MATCH.minScore,
    });
    expect(matches).toHaveLength(0);
  });
});
