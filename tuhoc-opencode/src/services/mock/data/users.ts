import type { AuthUser, LoginDevice, StudentProfile, User } from '@/types';
import { classFromStudentCode, cohortFromStudentCode, SCHOOL, studentEmailFromCode } from '@/lib/school';
import { dayOffset } from '../mock-utils';

/**
 * Người dùng mẫu. Mật khẩu của mọi tài khoản demo là: 123456
 * (chỉ dùng ở chế độ mock - xem README).
 */
export const DEMO_PASSWORD = '123456';

export interface DemoAccount {
  role: 'student' | 'teacher' | 'admin';
  email: string;
  password: string;
  fullName: string;
  code: string;
  description: string;
  highlights: string[];
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: 'student',
    email: 'sinhvien@alh.edu.vn',
    password: DEMO_PASSWORD,
    fullName: 'Trần Văn Long',
    code: '2300273',
    description: `Sinh viên lớp DH12-CNTT, ${SCHOOL.majorName}, mục tiêu thực tập Web.`,
    highlights: ['Lớp DH12-CNTT', '1.240 XP', 'Còn 18/30 lượt AI'],
  },
  {
    role: 'teacher',
    email: 'giangvien@alh.edu.vn',
    password: DEMO_PASSWORD,
    fullName: 'TS. Nguyễn Thị Hồng Nhung',
    code: 'GV0219',
    description: 'Giảng viên bộ môn Cấu trúc dữ liệu & Giải thuật, CSDL.',
    highlights: ['Phụ trách DH12-DH14', 'Theo dõi câu hỏi chờ trả lời', 'Duyệt học liệu an toàn'],
  },
  {
    role: 'admin',
    email: 'admin@alh.edu.vn',
    password: DEMO_PASSWORD,
    fullName: 'Lê Quốc Bảo',
    code: 'AD0001',
    description: 'Quản trị nền tảng, theo dõi chi phí AI và hạ tầng.',
    highlights: ['Quản trị người dùng & phân quyền', 'Theo dõi chi phí AI từ nhật ký', 'Kiểm toán thao tác nhạy cảm'],
  },
];

const iso = (daysAgo: number, hour = 8, minute = 30) => {
  const date = dayOffset(-daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

function buildStudentProfile(
  userId: string,
  overrides: Partial<StudentProfile> & Pick<StudentProfile, 'studentCode' | 'className' | 'cohort' | 'majorId' | 'majorName'>,
): StudentProfile {
  return {
    userId,
    gpa: 3.24,
    creditsEarned: 96,
    enrolledCourseIds: [],
    weeklyStudyTargetMinutes: 600,
    dailyStudyTargetMinutes: 90,
    preferredLearningStyle: 'mixed',
    ...overrides,
  };
}

/* ============================ TÀI KHOẢN CHÍNH ============================ */

const mainStudent: AuthUser = {
  id: 'usr_student_01',
  code: '2300273',
  fullName: 'Trần Văn Long',
  email: 'sinhvien@alh.edu.vn',
  phone: '0912 345 678',
  avatarUrl: '',
  role: 'student',
  status: 'active',
  bio: `Sinh viên lớp DH12-CNTT, ${SCHOOL.majorName}, thích backend và hệ thống phân tán. Đang luyện thêm giải thuật để thực tập.`,
  createdAt: iso(900),
  lastActiveAt: iso(0, 9, 12),
  studentProfile: buildStudentProfile('usr_student_01', {
    studentCode: '2300273',
    className: 'DH12-CNTT',
    cohort: 'DH12',
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    gpa: 3.24,
    creditsEarned: 96,
    enrolledCourseIds: ['crs_dsa', 'crs_db', 'crs_net', 'crs_os', 'crs_java', 'crs_web', 'crs_py'],
    learningGoal: 'Hoàn thành học kỳ với GPA 3.4 và có project Web để thực tập',
    careerInterest: 'backend',
    preferredLearningStyle: 'mixed',
  }),
};

const mainTeacher: AuthUser = {
  id: 'usr_teacher_01',
  code: 'GV0219',
  fullName: 'TS. Nguyễn Thị Hồng Nhung',
  email: 'giangvien@alh.edu.vn',
  phone: '0987 112 233',
  role: 'teacher',
  status: 'active',
  bio: 'Giảng viên bộ môn Cấu trúc dữ liệu & Giải thuật và Cơ sở dữ liệu. Nghiên cứu về tối ưu truy vấn và học máy.',
  createdAt: iso(1200),
  lastActiveAt: iso(0, 8, 5),
  teacherProfile: {
    userId: 'usr_teacher_01',
    teacherCode: 'GV0219',
    departmentName: 'Bộ môn Khoa học Máy tính',
    academicTitle: 'Tiến sĩ',
    courseIds: ['crs_dsa', 'crs_db', 'crs_algo_adv'],
    assignedClassNames: ['DH12-CNTT', 'DH13-CNTT'],
    officeHours: 'Thứ 3 và Thứ 5, 14:00 - 16:00, phòng A3-402',
  },
};

const mainAdmin: AuthUser = {
  id: 'usr_admin_01',
  code: 'AD0001',
  fullName: 'Lê Quốc Bảo',
  email: 'admin@alh.edu.vn',
  role: 'admin',
  status: 'active',
  bio: 'Quản trị hệ thống AI Learning Hub, phụ trách hạ tầng và ngân sách AI.',
  createdAt: iso(1500),
  lastActiveAt: iso(0, 7, 45),
  adminProfile: {
    userId: 'usr_admin_01',
    adminLevel: 'super',
    permissions: ['all'],
  },
};

/* ============================ SINH VIÊN KHÁC (dữ liệu lớp) ============================ */

interface ExtraStudentSeed {
  id: string;
  name: string;
  /** Mã sinh viên 7 chữ số - lớp và khóa được suy ra từ mã */
  code: string;
  majorId: string;
  majorName: string;
  gpa: number;
  courses: string[];
  goal?: string;
  style?: StudentProfile['preferredLearningStyle'];
}

const extraStudentsSeed: ExtraStudentSeed[] = [
  { id: 'usr_student_02', name: 'Phạm Thu Hà', code: '2400158', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.62, courses: ['crs_dsa', 'crs_db', 'crs_os', 'crs_java', 'crs_web'], goal: 'Thực tập Frontend', style: 'visual' },
  { id: 'usr_student_03', name: 'Nguyễn Đức Huy', code: '2500342', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 2.48, courses: ['crs_dsa', 'crs_db', 'crs_net', 'crs_c'], goal: 'Qua môn CTDL&GT', style: 'practice' },
  { id: 'usr_student_04', name: 'Vũ Thị Mai', code: '2300417', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.78, courses: ['crs_dsa', 'crs_db', 'crs_web', 'crs_ai'], goal: 'Học AI/Data', style: 'reading' },
  { id: 'usr_student_05', name: 'Đỗ Minh Quân', code: '2600091', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 2.91, courses: ['crs_c', 'crs_os', 'crs_net'], goal: 'Nâng GPA', style: 'mixed' },
  { id: 'usr_student_06', name: 'Hoàng Thùy Linh', code: '2400523', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.85, courses: ['crs_py', 'crs_db', 'crs_ai'], goal: 'Thực tập Data Engineer', style: 'reading' },
  { id: 'usr_student_07', name: 'Bùi Anh Tuấn', code: '2300684', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 2.12, courses: ['crs_dsa', 'crs_c', 'crs_os'], goal: 'Không nợ môn', style: 'practice' },
  { id: 'usr_student_08', name: 'Ngô Thị Yến', code: '2500219', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.41, courses: ['crs_net', 'crs_os', 'crs_java'], goal: 'Bảo mật ứng dụng', style: 'mixed' },
  { id: 'usr_student_09', name: 'Trịnh Quốc Cường', code: '2400776', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.15, courses: ['crs_dsa', 'crs_ai', 'crs_py'], goal: 'Làm đồ án AI', style: 'visual' },
  { id: 'usr_student_10', name: 'Lâm Ngọc Trân', code: '2600338', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.55, courses: ['crs_db', 'crs_py', 'crs_ai'], goal: 'DevOps Engineer', style: 'reading' },
  { id: 'usr_student_11', name: 'Phan Nhật Tân', code: '2400611', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 2.67, courses: ['crs_os', 'crs_net', 'crs_c'], goal: 'IoT & nhúng', style: 'practice' },
  { id: 'usr_student_12', name: 'Đặng Khánh Vy', code: '2500288', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 3.31, courses: ['crs_web', 'crs_db', 'crs_java'], goal: 'Backend Developer', style: 'visual' },
  { id: 'usr_student_13', name: 'Lý Gia Bảo', code: '2600310', majorId: 'maj_cntt', majorName: 'Công nghệ thông tin', gpa: 2.85, courses: ['crs_dsa', 'crs_c', 'crs_py'], goal: 'Luyện giải thuật', style: 'mixed' },
];

const extraStudents: AuthUser[] = extraStudentsSeed.map((seed, index) => ({
  id: seed.id,
  code: seed.code,
  fullName: seed.name,
  email: studentEmailFromCode(seed.code),
  role: 'student' as const,
  status: 'active' as const,
  createdAt: iso(880 - index * 3),
  lastActiveAt: iso(index % 5, 9 + index, 15),
  bio: `Sinh viên lớp ${classFromStudentCode(seed.code)}, ${seed.majorName}, mục tiêu: ${seed.goal ?? 'hoàn thành học kỳ'}.`,
  studentProfile: buildStudentProfile(seed.id, {
    studentCode: seed.code,
    className: classFromStudentCode(seed.code) ?? 'DH12-CNTT',
    cohort: cohortFromStudentCode(seed.code) ?? 'DH12',
    majorId: seed.majorId,
    majorName: seed.majorName,
    gpa: seed.gpa,
    creditsEarned: 80 + index * 4,
    enrolledCourseIds: seed.courses,
    weeklyStudyTargetMinutes: 480 + (index % 3) * 120,
    dailyStudyTargetMinutes: 60 + (index % 4) * 30,
    learningGoal: seed.goal,
    preferredLearningStyle: seed.style ?? 'mixed',
  }),
}));

/* ============================ GIẢNG VIÊN KHÁC ============================ */

export const extraTeachers: AuthUser[] = [
  {
    id: 'usr_teacher_02',
    code: 'GV0345',
    fullName: 'ThS. Đặng Văn Kiên',
    email: 'kien.dv@alh.edu.vn',
    role: 'teacher',
    status: 'active',
    createdAt: iso(1100),
    lastActiveAt: iso(1, 15, 20),
    bio: 'Giảng viên Lập trình C, Kỹ thuật lập trình và Hệ điều hành.',
    teacherProfile: {
      userId: 'usr_teacher_02',
      teacherCode: 'GV0345',
      departmentName: 'Bộ môn Kỹ thuật Máy tính',
      academicTitle: 'Thạc sĩ',
      courseIds: ['crs_c', 'crs_os', 'crs_java'],
      assignedClassNames: ['DH14-CNTT'],
    },
  },
  {
    id: 'usr_teacher_03',
    code: 'GV0410',
    fullName: 'TS. Phan Thị Bích Ngọc',
    email: 'ngoc.ptb@alh.edu.vn',
    role: 'teacher',
    status: 'active',
    createdAt: iso(1000),
    lastActiveAt: iso(0, 10, 40),
    bio: 'Giảng viên Mạng máy tính, An toàn thông tin và Lập trình Web.',
    teacherProfile: {
      userId: 'usr_teacher_03',
      teacherCode: 'GV0410',
      departmentName: 'Bộ môn Mạng & Truyền thông',
      academicTitle: 'Tiến sĩ',
      courseIds: ['crs_net', 'crs_web'],
      assignedClassNames: ['DH15-CNTT'],
    },
  },
  {
    id: 'usr_teacher_04',
    code: 'GV0522',
    fullName: 'ThS. Trương Minh Đức',
    email: 'duc.tm@alh.edu.vn',
    role: 'teacher',
    status: 'active',
    createdAt: iso(720),
    lastActiveAt: iso(2, 14, 10),
    bio: 'Giảng viên Python, Trí tuệ nhân tạo và Khoa học dữ liệu.',
    teacherProfile: {
      userId: 'usr_teacher_04',
      teacherCode: 'GV0522',
      departmentName: 'Bộ môn Trí tuệ nhân tạo',
      academicTitle: 'Thạc sĩ',
      courseIds: ['crs_py', 'crs_ai'],
      assignedClassNames: ['DH12-CNTT'],
    },
  },
];

/* ============================ TỔNG HỢP ============================ */

export const mockAuthUsers: AuthUser[] = [mainStudent, mainTeacher, mainAdmin, ...extraStudents, ...extraTeachers];

export const mockUsers: User[] = mockAuthUsers.map((user) => {
  const { studentProfile, teacherProfile, adminProfile, ...rest } = user;
  void studentProfile;
  void teacherProfile;
  void adminProfile;
  return rest;
});

/** Tài khoản đang đăng nhập mặc định (chế độ mock, chưa chọn vai trò) */
export const DEFAULT_MOCK_USER_ID = 'usr_student_01';

export function findMockUserById(id: string): AuthUser | undefined {
  return mockAuthUsers.find((user) => user.id === id);
}

export function findMockUserByEmail(email: string): AuthUser | undefined {
  return mockAuthUsers.find((user) => user.email.toLowerCase() === email.toLowerCase().trim());
}

export function findMockUserByCode(code: string): AuthUser | undefined {
  return mockAuthUsers.find((user) => user.code.toLowerCase() === code.toLowerCase().trim());
}

/** Thiết bị đăng nhập mẫu (trang bảo mật tài khoản) */
export const mockLoginDevices: LoginDevice[] = [
  {
    id: 'dev_01',
    device: 'Chrome 141 · Windows 11',
    ip: '203.113.44.12',
    location: 'Hà Nội, Việt Nam',
    lastActiveAt: new Date().toISOString(),
    current: true,
  },
  {
    id: 'dev_02',
    device: 'Safari · iPhone 15',
    ip: '27.72.104.88',
    location: 'Hà Nội, Việt Nam',
    lastActiveAt: iso(1, 21, 5),
    current: false,
  },
  {
    id: 'dev_03',
    device: 'Edge 140 · Windows 10',
    ip: '14.225.10.7',
    location: 'Đà Nẵng, Việt Nam',
    lastActiveAt: iso(6, 19, 45),
    current: false,
  },
];
