import type { ClassCode, CohortCode } from '@/types';
export type { ClassCode, CohortCode } from '@/types';

/**
 * Ngữ cảnh nhà trường - Trường Đại học Thái Bình (TBU).
 * Nguồn dữ liệu chuẩn duy nhất của toàn hệ thống (Bổ sung A & school-info-1).
 *
 * Hiện tại hệ thống chỉ phục vụ sinh viên ngành Công nghệ thông tin (CNTT),
 * thuộc Khoa Công nghệ và Kỹ thuật. Các ngành và khoa khác được định nghĩa
 * sẵn ở trạng thái enabled=false để sẵn sàng mở rộng sau này.
 */
export const SCHOOL = {
  name: 'Trường Đại học Thái Bình',
  nameEn: 'Thai Binh University',
  shortName: 'ĐH Thái Bình',
  acronym: 'TBU',
  faculty: 'Khoa Công nghệ và Kỹ thuật',
  facultyEn: 'Faculty of Technology and Engineering',
  facultyShort: 'CN&KT',
  majorName: 'Công nghệ thông tin',
  majorNameFull: 'Công nghệ thông tin (CNTT)',
  majorNameEn: 'Information Technology',
  majorCode: 'CNTT',
  /** Tên đơn vị hiển thị dạng "Trường Đại học Thái Bình · Khoa Công nghệ và Kỹ thuật" */
  fullName: 'Trường Đại học Thái Bình · Khoa Công nghệ và Kỹ thuật',
  fullNameEn: 'Thai Binh University · Faculty of Technology and Engineering',
  emailDomain: 'alh.edu.vn',
  studentEmailDomain: 'student.alh.edu.vn',
  noteSourceVi: 'Thông tin do nhà trường cung cấp',
  noteSourceEn: 'Information provided by the university',
} as const;

/* ==========================================================================
 * CÁC KHOA CỦA TRƯỜNG ĐẠI HỌC THÁI BÌNH (3 KHOA)
 * ========================================================================== */

export interface FacultyInfo {
  readonly id: string;
  readonly code: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly shortNameVi: string;
  readonly shortNameEn: string;
  readonly majorCodes: readonly string[];
}

export const FACULTIES: readonly FacultyInfo[] = [
  {
    id: 'fac_tech',
    code: 'CNKT',
    nameVi: 'Khoa Công nghệ và Kỹ thuật',
    nameEn: 'Faculty of Technology and Engineering',
    shortNameVi: 'CN&KT',
    shortNameEn: 'Tech & Eng',
    majorCodes: ['CNTT', 'CK', 'DDT'],
  },
  {
    id: 'fac_econ_law',
    code: 'KTLQHQT',
    nameVi: 'Khoa Kinh tế, Luật và Quan hệ quốc tế',
    nameEn: 'Faculty of Economics, Law and International Relations',
    shortNameVi: 'KT-Luật-QHQT',
    shortNameEn: 'Econ, Law & IR',
    majorCodes: ['QLKT', 'KT', 'QTKD', 'TCNH', 'LUAT', 'QHQT', 'CCT'],
  },
  {
    id: 'fac_edu',
    code: 'SPGD',
    nameVi: 'Khoa Sư phạm và Giáo dục',
    nameEn: 'Faculty of Education and Pedagogy',
    shortNameVi: 'SP&GD',
    shortNameEn: 'Education',
    majorCodes: [],
  },
] as const;

/* ==========================================================================
 * 10 NGÀNH ĐÀO TẠO CỦA TRƯỜNG ĐẠI HỌC THÁI BÌNH
 * ========================================================================== */

export interface MajorInfo {
  readonly id: string;
  readonly code: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly facultyId: string;
  readonly enabled: boolean;
  readonly totalCredits?: number;
}

export const MAJORS: readonly MajorInfo[] = [
  // Khoa Kinh tế, Luật và Quan hệ quốc tế (7 ngành)
  {
    id: 'maj_qlkt',
    code: 'QLKT',
    nameVi: 'Kinh tế',
    nameEn: 'Economics',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
  {
    id: 'maj_qtkd',
    code: 'QTKD',
    nameVi: 'Quản trị kinh doanh',
    nameEn: 'Business Administration',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
  {
    id: 'maj_tcnh',
    code: 'TCNH',
    nameVi: 'Tài chính – Ngân hàng',
    nameEn: 'Finance - Banking',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
  {
    id: 'maj_kt',
    code: 'KT',
    nameVi: 'Kế toán',
    nameEn: 'Accounting',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
  // Khoa Công nghệ và Kỹ thuật (3 ngành)
  {
    id: 'maj_cntt',
    code: 'CNTT',
    nameVi: 'Công nghệ thông tin',
    nameEn: 'Information Technology',
    facultyId: 'fac_tech',
    enabled: true, // Chỉ ngành CNTT được kích hoạt
    totalCredits: 140,
  },
  {
    id: 'maj_ck',
    code: 'CK',
    nameVi: 'Công nghệ kỹ thuật cơ khí',
    nameEn: 'Mechanical Engineering Technology',
    facultyId: 'fac_tech',
    enabled: false,
    totalCredits: 140,
  },
  {
    id: 'maj_ddt',
    code: 'DDT',
    nameVi: 'Công nghệ kỹ thuật điện, điện tử',
    nameEn: 'Electrical and Electronic Engineering Technology',
    facultyId: 'fac_tech',
    enabled: false,
    totalCredits: 140,
  },
  // Khoa Kinh tế, Luật và Quan hệ quốc tế (tiếp)
  {
    id: 'maj_luat',
    code: 'LUAT',
    nameVi: 'Luật',
    nameEn: 'Law',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
  {
    id: 'maj_cct',
    code: 'CCT',
    nameVi: 'Chính trị học',
    nameEn: 'Political Science',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
  {
    id: 'maj_qhqt',
    code: 'QHQT',
    nameVi: 'Quan hệ quốc tế',
    nameEn: 'International Relations',
    facultyId: 'fac_econ_law',
    enabled: false,
    totalCredits: 135,
  },
] as const;

/* ==========================================================================
 * CÁN BỘ & BAN GIÁM HIỆU (NGUỒN DO NHÀ TRƯỜNG CUNG CẤP)
 * ========================================================================== */

export interface LeaderInfo {
  readonly name: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly unitVi: string;
  readonly unitEn: string;
  readonly unitId?: string;
  readonly isBoard?: boolean;
  readonly isHighlight?: boolean;
}

export const LEADERSHIP: readonly LeaderInfo[] = [
  // Ban Giám hiệu
  {
    name: 'Phạm Quốc Thành',
    titleVi: 'Hiệu trưởng',
    titleEn: 'Rector',
    unitVi: 'Ban Giám hiệu',
    unitEn: 'Board of Rectors',
    isBoard: true,
  },
  {
    name: 'Hà Văn Đổng',
    titleVi: 'Phó Hiệu trưởng',
    titleEn: 'Vice Rector',
    unitVi: 'Ban Giám hiệu',
    unitEn: 'Board of Rectors',
    isBoard: true,
  },
  {
    name: 'Trần Thị Hòa',
    titleVi: 'Phó Hiệu trưởng',
    titleEn: 'Vice Rector',
    unitVi: 'Ban Giám hiệu',
    unitEn: 'Board of Rectors',
    isBoard: true,
  },
  // Khoa Công nghệ và Kỹ thuật (nổi bật - đơn vị chủ quản hệ thống)
  {
    name: 'Trần Công Thức',
    titleVi: 'Trưởng khoa',
    titleEn: 'Dean',
    unitVi: 'Khoa Công nghệ và Kỹ thuật',
    unitEn: 'Faculty of Technology and Engineering',
    unitId: 'fac_tech',
    isHighlight: true,
  },
  {
    name: 'Trần Hữu Anh',
    titleVi: 'Phó Trưởng khoa',
    titleEn: 'Vice Dean',
    unitVi: 'Khoa Công nghệ và Kỹ thuật',
    unitEn: 'Faculty of Technology and Engineering',
    unitId: 'fac_tech',
    isHighlight: true,
  },
  {
    name: 'Trần Thế Quang',
    titleVi: 'Phó Trưởng khoa',
    titleEn: 'Vice Dean',
    unitVi: 'Khoa Công nghệ và Kỹ thuật',
    unitEn: 'Faculty of Technology and Engineering',
    unitId: 'fac_tech',
    isHighlight: true,
  },
  // Khoa Kinh tế, Luật và Quan hệ quốc tế
  {
    name: 'Trần Bách Hiếu',
    titleVi: 'Trưởng khoa',
    titleEn: 'Dean',
    unitVi: 'Khoa Kinh tế, Luật và Quan hệ quốc tế',
    unitEn: 'Faculty of Economics, Law and International Relations',
    unitId: 'fac_econ_law',
  },
  // Khoa Sư phạm và Giáo dục
  {
    name: 'TS. Nguyễn Văn Hiến',
    titleVi: 'Trưởng khoa, Giảng viên chính',
    titleEn: 'Dean, Senior Lecturer',
    unitVi: 'Khoa Sư phạm và Giáo dục',
    unitEn: 'Faculty of Education and Pedagogy',
    unitId: 'fac_edu',
  },
  {
    name: 'TS. Đinh Ngọc Chính',
    titleVi: 'Phó Trưởng khoa, Giảng viên chính',
    titleEn: 'Vice Dean, Senior Lecturer',
    unitVi: 'Khoa Sư phạm và Giáo dục',
    unitEn: 'Faculty of Education and Pedagogy',
    unitId: 'fac_edu',
  },
] as const;

/* ==========================================================================
 * KHÓA, LỚP VÀ QUY TẮC MÃ SINH VIÊN
 * ========================================================================== */

export interface CohortMeta {
  readonly kCode: string;
  readonly dhCode: CohortCode;
  readonly prefix: string;
  readonly startYear: number;
  readonly endYear: number;
}

export const COHORTS: readonly CohortMeta[] = [
  { kCode: 'K12', dhCode: 'DH12', prefix: '23', startYear: 2023, endYear: 2027 },
  { kCode: 'K13', dhCode: 'DH13', prefix: '24', startYear: 2024, endYear: 2028 },
  { kCode: 'K14', dhCode: 'DH14', prefix: '25', startYear: 2025, endYear: 2029 },
  { kCode: 'K15', dhCode: 'DH15', prefix: '26', startYear: 2026, endYear: 2030 },
] as const;

/** Bốn lớp hợp lệ của ngành CNTT hiện hành */
export const CLASS_CODES: readonly ClassCode[] = ['DH12-CNTT', 'DH13-CNTT', 'DH14-CNTT', 'DH15-CNTT'];

/** Bốn khóa hợp lệ (theo năm vào học) */
export const COHORT_CODES: readonly CohortCode[] = ['DH12', 'DH13', 'DH14', 'DH15'];

/**
 * Mã sinh viên hợp lệ: đúng 7 chữ số, hai chữ số đầu là năm vào học.
 * `23` → K12 / DH12, `24` → K13 / DH13, `25` → K14 / DH14, `26` → K15 / DH15.
 */
export const STUDENT_CODE_REGEX = /^(23|24|25|26)\d{5}$/;

const PREFIX_TO_COHORT: Record<string, CohortCode> = {
  '23': 'DH12',
  '24': 'DH13',
  '25': 'DH14',
  '26': 'DH15',
};

const COHORT_TO_K: Record<CohortCode, string> = {
  DH12: 'K12',
  DH13: 'K13',
  DH14: 'K14',
  DH15: 'K15',
};

const K_TO_COHORT: Record<string, CohortCode> = {
  K12: 'DH12',
  K13: 'DH13',
  K14: 'DH14',
  K15: 'DH15',
};

/** Năm bắt đầu của mỗi khóa */
const COHORT_START_YEAR: Record<CohortCode, number> = {
  DH12: 2023,
  DH13: 2024,
  DH14: 2025,
  DH15: 2026,
};

/** Thời gian đào tạo chuẩn của chương trình (năm) */
export const PROGRAM_YEARS = 4;

/* ==========================================================================
 * CÁC HÀM TIỆN ÍCH QUY ĐỔI & KIỂM TRA
 * ========================================================================== */

/** Bỏ khoảng trắng và ký tự thừa trong mã người dùng nhập */
export function normalizeUserCode(value: string): string {
  return value.replace(/\s+/g, '').trim();
}

/** Kiểm tra mã sinh viên có hợp lệ theo quy định của trường hay không */
export function isValidStudentCode(value: string): boolean {
  return STUDENT_CODE_REGEX.test(normalizeUserCode(value));
}

/** Suy ra khóa (DH12-DH15) từ mã sinh viên; trả `null` nếu mã không hợp lệ */
export function cohortFromStudentCode(value: string): CohortCode | null {
  const code = normalizeUserCode(value);
  if (!isValidStudentCode(code)) return null;
  return PREFIX_TO_COHORT[code.slice(0, 2)] ?? null;
}

/** Suy ra lớp CNTT (ví dụ `DH12-CNTT`) từ mã sinh viên; trả `null` nếu mã không hợp lệ */
export function classFromStudentCode(value: string): ClassCode | null {
  const cohort = cohortFromStudentCode(value);
  return cohort ? (`${cohort}-CNTT` as ClassCode) : null;
}

/** Đọc mã ngành từ tên lớp DHxx-<MÃ>, ví dụ "DH12-CNTT" -> "CNTT", "DH13-CK" -> "CK" */
export function majorOfClass(className: string): string | null {
  const match = /^DH\d{1,2}-([A-Za-z0-9]+)$/.exec(className.trim());
  return match ? match[1].toUpperCase() : null;
}

/** Sinh mã lớp theo khóa và mã ngành, ví dụ cohort="DH12" và major="CNTT" -> "DH12-CNTT" */
export function classCodeFor(cohort: string, majorCode: string): string {
  const cleanCohort = cohort.trim().toUpperCase();
  const cleanMajor = majorCode.trim().toUpperCase();
  const dhPrefix = cleanCohort.startsWith('DH')
    ? cleanCohort
    : cleanCohort.startsWith('K')
      ? `DH${cleanCohort.slice(1)}`
      : `DH${cleanCohort}`;
  return `${dhPrefix}-${cleanMajor}`;
}

/** Lấy mã K (K12-K15) từ mã khóa DH (DH12-DH15) */
export function kCodeFromCohort(cohort: CohortCode): string {
  return COHORT_TO_K[cohort] ?? cohort;
}

/** Lấy mã khóa DH từ mã K (K12-K15) */
export function cohortFromKCode(kCode: string): CohortCode | null {
  return K_TO_COHORT[kCode.toUpperCase()] ?? null;
}

/** Năm vào học của một khóa */
export function cohortStartYear(cohort: CohortCode): number {
  return COHORT_START_YEAR[cohort];
}

/** Nhãn đầy đủ của khóa, ví dụ "DH12 (2023 - 2027)" */
export function cohortLabel(cohort: CohortCode): string {
  const start = COHORT_START_YEAR[cohort];
  return `${cohort} (${start} - ${start + PROGRAM_YEARS})`;
}

/** Nhãn hiển thị hồ sơ cá nhân: "Khóa K12 (2023–2027)" */
export function kCohortLabel(cohort: CohortCode): string {
  const start = COHORT_START_YEAR[cohort];
  const k = COHORT_TO_K[cohort] ?? cohort;
  return `Khóa ${k} (${start}–${start + PROGRAM_YEARS})`;
}

/** Nhãn hiển thị cho lớp/bộ lọc thống nhất: "K12 (DH12-CNTT)" */
export function classOptionLabel(className: string): string {
  const trimmed = className.trim();
  const match = /^DH(\d{1,2})-/i.exec(trimmed);
  if (match) {
    return `K${match[1]} (${trimmed})`;
  }
  const cohort = trimmed.split('-')[0] as CohortCode;
  const k = COHORT_TO_K[cohort] ?? 'K12';
  return `${k} (${trimmed})`;
}

/** Số năm đã học tính tới hiện tại (1-4) của một khóa */
export function studyYearOfCohort(cohort: CohortCode, reference: Date = new Date()): number {
  const elapsed = reference.getFullYear() - COHORT_START_YEAR[cohort];
  return Math.min(Math.max(elapsed + 1, 1), PROGRAM_YEARS);
}

/** Email nội bộ sinh ra từ mã sinh viên (dùng khi người học không nhập email) */
export function studentEmailFromCode(value: string): string {
  return `${normalizeUserCode(value)}@${SCHOOL.studentEmailDomain}`;
}

/** Lựa chọn lớp dùng cho bộ lọc, form và bảng xếp hạng — thống nhất nhãn "K12 (DH12-CNTT)" */
export const CLASS_OPTIONS: ReadonlyArray<{ value: ClassCode; label: string }> = CLASS_CODES.map((value) => ({
  value,
  label: classOptionLabel(value),
}));

/** Lựa chọn khóa dùng cho bộ lọc */
export const COHORT_OPTIONS: ReadonlyArray<{ value: CohortCode; label: string }> = COHORT_CODES.map((value) => ({
  value,
  label: `${COHORT_TO_K[value]} (${cohortLabel(value)})`,
}));
