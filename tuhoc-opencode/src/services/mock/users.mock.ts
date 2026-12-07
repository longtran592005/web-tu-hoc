import { db } from './db';
import { mockMajors } from './data/courses';
import { MOCK_LATENCY, mockDelay, matchKeyword, paginate } from './mock-utils';
import { ADMIN_PAGE_SIZE } from '@/lib/constants';
import { AppError } from '@/lib/errors';
import { createId } from '@/lib/id';
import {
  classFromStudentCode,
  cohortFromStudentCode,
  normalizeUserCode,
  SCHOOL,
  studentEmailFromCode,
} from '@/lib/school';
import type { UsersService } from '../users.service';
import type {
  AppNotification,
  AuthUser,
  CreateUserPayload,
  Paginated,
  TeacherProfile,
  UpdateUserPayload,
  UserFilters,
  UserListItem,
} from '@/types';

const ADMIN_PAGE_SIZE_LOCAL = ADMIN_PAGE_SIZE;

function toListItem(user: AuthUser, pageSize: number): UserListItem {
  void pageSize;
  const sessions = db.studySessions.filter((session) => session.userId === user.id);
  const recent = sessions.filter((session) => Date.now() - new Date(session.startedAt).getTime() < 7 * 86_400_000);
  return {
    id: user.id,
    code: user.code,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    role: user.role,
    status: user.status,
    bio: user.bio,
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt,
    majorName: user.studentProfile?.majorName,
    className: user.studentProfile?.className,
    cohort: user.studentProfile?.cohort,
    studyMinutes7d: recent.length ? Math.round(recent.reduce((total, s) => total + s.activeSeconds, 0) / 60) : 0,
    xp: user.id === 'usr_student_01' ? 1_240 : undefined,
  };
}

function buildCsv(items: UserListItem[]): string {
  const header = ['Mã', 'Họ tên', 'Email', 'Vai trò', 'Trạng thái', 'Lớp/Ngành', 'Phút học 7 ngày'];
  const rows = items.map((item) => [
    item.code,
    item.fullName,
    item.email,
    item.role,
    item.status,
    item.className ?? item.majorName ?? '',
    String(item.studyMinutes7d ?? 0),
  ]);
  return [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
}

export const mockUsersService: UsersService = {
  async list(filters: UserFilters): Promise<Paginated<UserListItem>> {
    await mockDelay(MOCK_LATENCY.normal);
    const pageSize = filters.pageSize ?? ADMIN_PAGE_SIZE_LOCAL;
    let items = db.users.map((user) => toListItem(user, pageSize));

    if (filters.role && filters.role !== 'all') items = items.filter((item) => item.role === filters.role);
    if (filters.status && filters.status !== 'all') items = items.filter((item) => item.status === filters.status);
    if (filters.majorId && filters.majorId !== 'all') {
      items = items.filter((item, index) => db.users[index]?.studentProfile?.majorId === filters.majorId);
    }
    if (filters.className && filters.className !== 'all') {
      items = items.filter((item) => item.className === filters.className);
    }
    if (filters.cohort && filters.cohort !== 'all') {
      items = items.filter((item) => item.cohort === filters.cohort);
    }
    if (filters.search) {
      items = items.filter((item) => matchKeyword(`${item.fullName} ${item.email} ${item.code}`, filters.search));
    }

    items.sort((a, b) => (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? ''));
    return paginate(items, filters.page ?? 1, pageSize);
  },

  async getById(userId: string): Promise<AuthUser> {
    await mockDelay(MOCK_LATENCY.fast);
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw AppError.notFound('Không tìm thấy người dùng.');
    return user;
  },

  async create(payload: CreateUserPayload): Promise<UserListItem> {
    await mockDelay(MOCK_LATENCY.normal);
    const code = normalizeUserCode(payload.code);
    const email = payload.email?.trim() || (payload.role === 'student' ? studentEmailFromCode(code) : `${code.toLowerCase()}@${SCHOOL.emailDomain}`);
    const exists = db.users.some(
      (user) => user.email.toLowerCase() === email.toLowerCase() || user.code.toLowerCase() === code.toLowerCase(),
    );
    if (exists) throw new AppError('CONFLICT', 'Email hoặc mã người dùng đã tồn tại.', 409);

    const className = payload.role === 'student' ? payload.className ?? classFromStudentCode(code) ?? 'DH12-CNTT' : undefined;
    const cohort = payload.role === 'student' ? cohortFromStudentCode(code) ?? 'DH12' : undefined;

    const user: AuthUser = {
      id: createId('usr'),
      code,
      fullName: payload.fullName,
      email,
      role: payload.role,
      status: payload.status ?? 'active',
      createdAt: new Date().toISOString(),
      studentProfile:
        payload.role === 'student'
          ? {
              userId: 'pending',
              studentCode: code,
              className: className!,
              cohort: cohort!,
              majorId: payload.majorId ?? 'maj_cntt',
              majorName: mockMajors.find((major) => major.id === (payload.majorId ?? 'maj_cntt'))?.name ?? SCHOOL.majorName,
              gpa: 0,
              creditsEarned: 0,
              enrolledCourseIds: [],
              weeklyStudyTargetMinutes: 480,
              dailyStudyTargetMinutes: 60,
            }
          : undefined,
      teacherProfile:
        payload.role === 'teacher'
          ? {
              userId: 'pending',
              teacherCode: code,
              departmentName: payload.departmentName ?? SCHOOL.faculty,
              courseIds: [],
            }
          : undefined,
    };
    if (user.studentProfile) user.studentProfile.userId = user.id;
    if (user.teacherProfile) user.teacherProfile.userId = user.id;
    db.users.push(user);
    return toListItem(user, ADMIN_PAGE_SIZE_LOCAL);
  },

  async update(userId: string, payload: UpdateUserPayload): Promise<UserListItem> {
    await mockDelay(MOCK_LATENCY.normal);
    const index = db.users.findIndex((item) => item.id === userId);
    if (index < 0) throw AppError.notFound('Không tìm thấy người dùng.');
    const current = db.users[index]!;
    const updated: AuthUser = {
      ...current,
      fullName: payload.fullName ?? current.fullName,
      email: payload.email ?? current.email,
      role: payload.role ?? current.role,
      status: payload.status ?? current.status,
      studentProfile: current.studentProfile
        ? {
            ...current.studentProfile,
            className: payload.className ?? current.studentProfile.className,
            majorId: payload.majorId ?? current.studentProfile.majorId,
          }
        : undefined,
      teacherProfile: current.teacherProfile
        ? { ...current.teacherProfile, departmentName: payload.departmentName ?? current.teacherProfile.departmentName }
        : undefined,
    };
    db.users[index] = updated;
    return toListItem(updated, ADMIN_PAGE_SIZE_LOCAL);
  },

  async remove(userId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    const index = db.users.findIndex((item) => item.id === userId);
    if (index < 0) throw AppError.notFound('Không tìm thấy người dùng.');
    db.users.splice(index, 1);
  },

  async bulkUpdateStatus(userIds: string[], status: UserListItem['status']) {
    await mockDelay(MOCK_LATENCY.normal);
    let updated = 0;
    db.users.forEach((user) => {
      if (userIds.includes(user.id)) {
        user.status = status;
        updated += 1;
      }
    });
    return { updated };
  },

  async getTeacherProfile(userId: string): Promise<TeacherProfile> {
    await mockDelay(MOCK_LATENCY.fast);
    const user = db.users.find((item) => item.id === userId);
    if (!user?.teacherProfile) throw AppError.notFound('Không tìm thấy hồ sơ giảng viên.');
    return user.teacherProfile;
  },

  async exportCsv(filters: UserFilters): Promise<string> {
    const result = await mockUsersService.list({ ...filters, page: 1, pageSize: 1_000 });
    return buildCsv(result.items);
  },
};

/** Thông báo chào mừng khi tạo người dùng (minh hoạ hiệu ứng phụ của backend) */
export function buildWelcomeNotification(user: AuthUser): AppNotification {
  return {
    id: createId('ntf'),
    userId: user.id,
    type: 'system',
    title: 'Chào mừng tới AI Learning Hub',
    body: `Hãy bắt đầu bằng cách thêm tài liệu học tập của bạn hoặc khám phá thư viện học liệu của ${SCHOOL.name}.`,
    read: false,
    priority: 'normal',
    createdAt: new Date().toISOString(),
  };
}
