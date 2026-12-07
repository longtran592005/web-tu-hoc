import type { ID, ISODateString, DateString } from './common';

/** Vai trò người dùng trong hệ thống */
export type UserRole = 'student' | 'teacher' | 'admin';

/**
 * Khóa học theo năm vào học của Trường Đại học Thái Bình.
 * `23` → DH12, `24` → DH13, `25` → DH14, `26` → DH15.
 */
export type CohortCode = 'DH12' | 'DH13' | 'DH14' | 'DH15';

/** Lớp của ngành Công nghệ thông tin, ví dụ `DH12-CNTT` */
export type ClassCode = `${CohortCode}-CNTT`;

export type UserStatus = 'active' | 'inactive' | 'banned' | 'pending';

export interface User {
  id: ID;
  code: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  role: UserRole;
  status: UserStatus;
  bio?: string;
  createdAt: ISODateString;
  lastActiveAt?: ISODateString;
}

export interface StudentProfile {
  userId: ID;
  /** Mã sinh viên 7 chữ số, cũng là tên đăng nhập */
  studentCode: string;
  /** Lớp, luôn suy ra từ mã sinh viên (ví dụ `DH12-CNTT`) */
  className: ClassCode;
  /** Khóa (ví dụ `DH12`) */
  cohort: CohortCode;
  majorId: ID;
  majorName: string;
  gpa: number;
  creditsEarned: number;
  enrolledCourseIds: ID[];
  learningGoal?: string;
  weeklyStudyTargetMinutes: number;
  dailyStudyTargetMinutes: number;
  preferredLearningStyle?: 'visual' | 'reading' | 'practice' | 'mixed';
  careerInterest?: string;
}

export interface TeacherProfile {
  userId: ID;
  teacherCode: string;
  departmentName: string;
  academicTitle?: string;
  courseIds: ID[];
  /** Danh sách lớp được phân công phụ trách */
  assignedClassNames?: ClassCode[];
  officeHours?: string;
}

export interface AdminProfile {
  userId: ID;
  adminLevel: 'super' | 'operator' | 'auditor';
  permissions: string[];
}

/** Hồ sơ đầy đủ trả về khi đăng nhập */
export interface AuthUser extends User {
  studentProfile?: StudentProfile;
  teacherProfile?: TeacherProfile;
  adminProfile?: AdminProfile;
}

export interface AuthSession {
  user: AuthUser;
  /**
   * B1c.2: token KHÔNG còn nằm trong body — backend đặt cookie httpOnly
   * (`alh_session` / `alh_refresh`) theo hợp đồng §2. Các trường này chỉ
   * giữ optional cho mock/compat cũ; backend thật không gửi.
   */
  accessToken?: string;
  refreshToken?: string;
  expiresAt: ISODateString;
}

export interface LoginPayload {
  /** Mã đăng nhập: mã sinh viên (hoặc mã cán bộ với giảng viên/quản trị) */
  code: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterPayload {
  fullName: string;
  /** Mã sinh viên 7 chữ số (hoặc mã cán bộ với giảng viên) */
  code: string;
  /** Không bắt buộc với sinh viên; nếu trống hệ thống tự sinh email theo mã */
  email?: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
  majorId?: ID;
  /** Sinh viên: bỏ trống để backend tự suy ra từ mã */
  className?: ClassCode;
  agreeTerms: boolean;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  learningGoal?: string;
  weeklyStudyTargetMinutes?: number;
  dailyStudyTargetMinutes?: number;
  preferredLearningStyle?: StudentProfile['preferredLearningStyle'];
  careerInterest?: string;
}

/** Tài khoản rút gọn để hiển thị trong bảng quản trị */
export interface UserListItem extends User {
  majorName?: string;
  className?: ClassCode;
  cohort?: CohortCode;
  studyMinutes7d?: number;
  xp?: number;
}

export interface CreateUserPayload {
  fullName: string;
  email?: string;
  code: string;
  role: UserRole;
  majorId?: ID;
  className?: ClassCode;
  departmentName?: string;
  status?: UserStatus;
  password?: string;
}

export interface UpdateUserPayload {
  fullName?: string;
  email?: string;
  role?: UserRole;
  status?: UserStatus;
  majorId?: ID;
  className?: ClassCode;
  departmentName?: string;
}

export interface UserFilters {
  role?: UserRole | 'all';
  status?: UserStatus | 'all';
  search?: string;
  majorId?: ID | 'all';
  /** Lọc theo lớp (màn quản trị người dùng, bảng xếp hạng) */
  className?: ClassCode | 'all';
  /** Lọc theo khóa DH12-DH15 */
  cohort?: CohortCode | 'all';
  page?: number;
  pageSize?: number;
}

/** Phiên đăng nhập của thiết bị (dùng cho bảo mật tài khoản) */
export interface LoginDevice {
  id: ID;
  device: string;
  ip: string;
  location: string;
  lastActiveAt: ISODateString;
  current: boolean;
}

export interface DailyStreakInfo {
  current: number;
  longest: number;
  lastStudyDate: DateString | null;
}
