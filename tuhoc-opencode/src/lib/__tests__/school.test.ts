import { describe, expect, it } from 'vitest';
import {
  CLASS_CODES,
  CLASS_OPTIONS,
  classCodeFor,
  classFromStudentCode,
  classOptionLabel,
  COHORT_CODES,
  cohortFromKCode,
  cohortFromStudentCode,
  cohortLabel,
  COHORTS,
  FACULTIES,
  isValidStudentCode,
  kCodeFromCohort,
  kCohortLabel,
  LEADERSHIP,
  majorOfClass,
  MAJORS,
  normalizeUserCode,
  SCHOOL,
  studentEmailFromCode,
  studyYearOfCohort,
} from '@/lib/school';

describe('school/student-code', () => {
  it('chấp nhận mã hợp lệ 7 chữ số với tiền tố 23-26', () => {
    expect(isValidStudentCode('2300273')).toBe(true);
    expect(isValidStudentCode('2400158')).toBe(true);
    expect(isValidStudentCode('2500342')).toBe(true);
    expect(isValidStudentCode('2600091')).toBe(true);
  });

  it('từ chối mã sai định dạng', () => {
    expect(isValidStudentCode('2200273')).toBe(false); // tiền tố 22 không hợp lệ
    expect(isValidStudentCode('230027')).toBe(false); // thiếu 1 chữ số
    expect(isValidStudentCode('23002731')).toBe(false); // thừa 1 chữ số
    expect(isValidStudentCode('23002a3')).toBe(false); // có ký tự chữ
    expect(isValidStudentCode('')).toBe(false);
  });

  it('bỏ khoảng trắng thừa khi kiểm tra', () => {
    expect(normalizeUserCode(' 230 0273 ')).toBe('2300273');
    expect(isValidStudentCode(' 2300273 ')).toBe(true);
  });

  it('suy ra khóa từ hai chữ số đầu của mã', () => {
    expect(cohortFromStudentCode('2300273')).toBe('DH12');
    expect(cohortFromStudentCode('2400158')).toBe('DH13');
    expect(cohortFromStudentCode('2500342')).toBe('DH14');
    expect(cohortFromStudentCode('2600091')).toBe('DH15');
    expect(cohortFromStudentCode('2200273')).toBeNull();
  });

  it('suy ra lớp theo ngành CNTT', () => {
    expect(classFromStudentCode('2300273')).toBe('DH12-CNTT');
    expect(classFromStudentCode('2600091')).toBe('DH15-CNTT');
    expect(classFromStudentCode('9999999')).toBeNull();
  });

  it('sinh email nội bộ từ mã sinh viên', () => {
    expect(studentEmailFromCode('2300273')).toBe('2300273@student.alh.edu.vn');
  });
});

describe('school/cohorts and classes', () => {
  it('có đúng 4 lớp và 4 khóa hợp lệ', () => {
    expect(CLASS_CODES).toEqual(['DH12-CNTT', 'DH13-CNTT', 'DH14-CNTT', 'DH15-CNTT']);
    expect(COHORT_CODES).toEqual(['DH12', 'DH13', 'DH14', 'DH15']);
    expect(COHORTS).toHaveLength(4);
  });

  it('quy đổi khóa/lớp/mã đúng cho cả 4 khóa (K12-K15 ↔ DH12-DH15 ↔ 23-26)', () => {
    expect(kCodeFromCohort('DH12')).toBe('K12');
    expect(kCodeFromCohort('DH13')).toBe('K13');
    expect(kCodeFromCohort('DH14')).toBe('K14');
    expect(kCodeFromCohort('DH15')).toBe('K15');

    expect(cohortFromKCode('K12')).toBe('DH12');
    expect(cohortFromKCode('K13')).toBe('DH13');
    expect(cohortFromKCode('K14')).toBe('DH14');
    expect(cohortFromKCode('K15')).toBe('DH15');
  });

  it('nhãn khóa và nhãn lớp thống nhất K12 (DH12-CNTT)', () => {
    expect(cohortLabel('DH12')).toBe('DH12 (2023 - 2027)');
    expect(kCohortLabel('DH12')).toBe('Khóa K12 (2023–2027)');
    expect(classOptionLabel('DH12-CNTT')).toBe('K12 (DH12-CNTT)');
    expect(classOptionLabel('DH15-CNTT')).toBe('K15 (DH15-CNTT)');

    expect(CLASS_OPTIONS[0].label).toBe('K12 (DH12-CNTT)');
    expect(CLASS_OPTIONS[1].label).toBe('K13 (DH13-CNTT)');
  });

  it('năm học hiện tại nằm trong khoảng 1-4', () => {
    expect(studyYearOfCohort('DH12', new Date('2023-10-01'))).toBe(1);
    expect(studyYearOfCohort('DH12', new Date('2026-10-01'))).toBe(4);
    expect(studyYearOfCohort('DH12', new Date('2030-10-01'))).toBe(4);
  });

  it('majorOfClass đọc đúng mã ngành từ tên lớp', () => {
    expect(majorOfClass('DH12-CNTT')).toBe('CNTT');
    expect(majorOfClass('DH13-CK')).toBe('CK');
    expect(majorOfClass('DH15-LUAT')).toBe('LUAT');
    expect(majorOfClass('DH14-DDT')).toBe('DDT');
    expect(majorOfClass('INVALID')).toBeNull();
  });

  it('classCodeFor sinh mã lớp đúng', () => {
    expect(classCodeFor('DH12', 'CNTT')).toBe('DH12-CNTT');
    expect(classCodeFor('K13', 'CK')).toBe('DH13-CK');
    expect(classCodeFor('DH15', 'LUAT')).toBe('DH15-LUAT');
  });
});

describe('school/faculties and majors', () => {
  it('bảng ngành có đủ đúng 10 ngành và mã chính tả đúng', () => {
    expect(MAJORS).toHaveLength(10);
    const codes = MAJORS.map((m) => m.code);
    expect(codes).toContain('QLKT');
    expect(codes).toContain('QTKD');
    expect(codes).toContain('TCNH');
    expect(codes).toContain('KT');
    expect(codes).toContain('CNTT');
    expect(codes).toContain('CK');
    expect(codes).toContain('DDT'); // đúng chính tả DDT
    expect(codes).toContain('LUAT'); // đúng chính tả LUAT
    expect(codes).toContain('CCT');
    expect(codes).toContain('QHQT');
  });

  it('chỉ có ngành CNTT được kích hoạt (enabled=true)', () => {
    const enabled = MAJORS.filter((m) => m.enabled);
    expect(enabled).toHaveLength(1);
    expect(enabled[0].code).toBe('CNTT');

    const disabled = MAJORS.filter((m) => !m.enabled);
    expect(disabled).toHaveLength(9);
  });

  it('có đúng 3 khoa với số ngành tương ứng', () => {
    expect(FACULTIES).toHaveLength(3);

    const tech = FACULTIES.find((f) => f.id === 'fac_tech')!;
    expect(tech).toBeDefined();
    expect(tech.majorCodes).toHaveLength(3);
    expect(tech.majorCodes).toEqual(['CNTT', 'CK', 'DDT']);

    const econLaw = FACULTIES.find((f) => f.id === 'fac_econ_law')!;
    expect(econLaw).toBeDefined();
    expect(econLaw.majorCodes).toHaveLength(7);
    expect(econLaw.majorCodes).toEqual(['QLKT', 'KT', 'QTKD', 'TCNH', 'LUAT', 'QHQT', 'CCT']);

    const edu = FACULTIES.find((f) => f.id === 'fac_edu')!;
    expect(edu).toBeDefined();
    expect(edu.majorCodes).toHaveLength(0);
  });

  it('mỗi ngành thuộc đúng khoa', () => {
    for (const major of MAJORS) {
      const faculty = FACULTIES.find((f) => f.id === major.facultyId);
      expect(faculty, `Ngành ${major.code} không tìm thấy khoa ${major.facultyId}`).toBeDefined();
      expect(faculty!.majorCodes).toContain(major.code);
    }
  });

  it('danh sách cán bộ lãnh đạo và ban giám hiệu đầy đủ', () => {
    expect(LEADERSHIP.length).toBeGreaterThanOrEqual(9);
    const board = LEADERSHIP.filter((l) => l.isBoard);
    expect(board).toHaveLength(3);
    expect(board.map((b) => b.name)).toEqual(['Phạm Quốc Thành', 'Hà Văn Đổng', 'Trần Thị Hòa']);

    const techLeaders = LEADERSHIP.filter((l) => l.unitId === 'fac_tech');
    expect(techLeaders).toHaveLength(3);
    expect(techLeaders.map((t) => t.name)).toEqual(['Trần Công Thức', 'Trần Hữu Anh', 'Trần Thế Quang']);

    const econLeaders = LEADERSHIP.filter((l) => l.unitId === 'fac_econ_law');
    expect(econLeaders).toHaveLength(1);
    expect(econLeaders[0].name).toBe('Trần Bách Hiếu');

    const eduLeaders = LEADERSHIP.filter((l) => l.unitId === 'fac_edu');
    expect(eduLeaders).toHaveLength(2);
  });

  it('thông tin nguồn trường đúng', () => {
    expect(SCHOOL.name).toBe('Trường Đại học Thái Bình');
    expect(SCHOOL.faculty).toBe('Khoa Công nghệ và Kỹ thuật');
    expect(SCHOOL.noteSourceVi).toBe('Thông tin do nhà trường cung cấp');
  });
});
