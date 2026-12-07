import type { LoginDevice } from '@/types';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, findMockUserById, mockLoginDevices } from './data/users';
import { mockMajors } from './data/courses';
import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { AppError } from '@/lib/errors';
import { createId } from '@/lib/id';
import {
  classFromStudentCode,
  cohortFromStudentCode,
  normalizeUserCode,
  SCHOOL,
  studentEmailFromCode,
} from '@/lib/school';
import { db } from './db';
import type { AuthService } from '../auth.service';
import type {
  AuthSession,
  AuthUser,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  LoginPayload,
  RegisterPayload,
  ResetPasswordPayload,
  UpdateProfilePayload,
  UserRole,
} from '@/types';

/**
 * Phiên mock: token giả sinh tại client.
 * Ghi chú bảo mật: chỉ dùng cho chế độ demo, KHÔNG dùng cách này ở môi trường thật
 * (backend sẽ dùng httpOnly cookie).
 */
let currentSession: AuthSession | null = null;
const revokedDeviceIds = new Set<string>();

function issueSession(user: AuthUser): AuthSession {
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  const session: AuthSession = {
    user,
    accessToken: `mock.${createId('at')}`,
    refreshToken: `mock.${createId('rt')}`,
    expiresAt,
  };
  currentSession = session;
  db.currentUserId = user.id;
  return session;
}

export function getMockSession(): AuthSession | null {
  return currentSession;
}

export function setMockSession(session: AuthSession | null): void {
  currentSession = session;
  if (session) db.currentUserId = session.user.id;
}

function requireUser(userId: string): AuthUser {
  const user = findMockUserById(userId);
  if (!user) throw AppError.unauthorized('Không tìm thấy người dùng demo.');
  return user;
}

export const mockAuthService: AuthService = {
  async login(payload: LoginPayload): Promise<AuthSession> {
    await mockDelay(MOCK_LATENCY.normal);
    const identifier = payload.code.trim().toLowerCase();
    // Ở chế độ mock cho phép đăng nhập bằng mã sinh viên/cán bộ HOẶC email.
    const user = db.users.find(
      (item) => item.code.toLowerCase() === identifier || item.email.toLowerCase() === identifier,
    );

    if (!user) {
      throw new AppError('NOT_FOUND', 'Không tìm thấy tài khoản với mã này.', 404);
    }
    if (payload.password !== DEMO_PASSWORD) {
      throw new AppError('UNAUTHORIZED', 'Mã đăng nhập hoặc mật khẩu không chính xác.', 401);
    }
    return issueSession(user);
  },

  async register(payload: RegisterPayload): Promise<AuthSession> {
    await mockDelay(MOCK_LATENCY.slow);
    const code = normalizeUserCode(payload.code);
    const email = resolveRegisterEmail(payload, code);
    const exists = db.users.some(
      (user) => user.email.toLowerCase() === email.toLowerCase() || user.code.toLowerCase() === code.toLowerCase(),
    );
    if (exists) {
      throw new AppError('CONFLICT', 'Mã người dùng hoặc email đã tồn tại trong hệ thống.', 409);
    }

    // Lớp và khóa luôn được suy ra từ mã sinh viên, không tin dữ liệu client gửi lên.
    const className = payload.role === 'student' ? classFromStudentCode(code) ?? 'DH12-CNTT' : undefined;
    const cohort = payload.role === 'student' ? cohortFromStudentCode(code) ?? 'DH12' : undefined;

    const newUser: AuthUser = {
      id: createId('usr'),
      code,
      fullName: payload.fullName,
      email,
      role: payload.role,
      status: 'active',
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      studentProfile:
        payload.role === 'student'
          ? {
              userId: 'pending',
              studentCode: code,
              className: className!,
              cohort: cohort!,
              majorId: payload.majorId ?? 'maj_cntt',
              majorName: resolveMajorName(payload.majorId),
              gpa: 0,
              creditsEarned: 0,
              enrolledCourseIds: [],
              weeklyStudyTargetMinutes: 480,
              dailyStudyTargetMinutes: 60,
              preferredLearningStyle: 'mixed',
            }
          : undefined,
      teacherProfile:
        payload.role === 'teacher'
          ? {
              userId: 'pending',
              teacherCode: code,
              departmentName: SCHOOL.faculty,
              courseIds: [],
            }
          : undefined,
    };
    if (newUser.studentProfile) newUser.studentProfile.userId = newUser.id;
    if (newUser.teacherProfile) newUser.teacherProfile.userId = newUser.id;
    db.users.push(newUser);
    return issueSession(newUser);
  },

  async requestPasswordReset(payload: ForgotPasswordPayload) {
    await mockDelay(MOCK_LATENCY.fast);
    const user = db.users.find((item) => item.email.toLowerCase() === payload.email.toLowerCase().trim());
    // Không tiết lộ email có tồn tại hay không (bảo mật)
    return {
      sent: true,
      message: user
        ? `Đã gửi liên kết đặt lại mật khẩu tới ${payload.email}. Liên kết có hiệu lực trong 15 phút.`
        : `Nếu ${payload.email} tồn tại trong hệ thống, chúng tôi đã gửi liên kết đặt lại mật khẩu.`,
      maskedEmail: payload.email.replace(/^(.{2}).*@/, '$1***@'),
    };
  },

  async resetPassword(payload: ResetPasswordPayload) {
    await mockDelay(MOCK_LATENCY.fast);
    if (payload.token.length < 4) {
      throw new AppError('VALIDATION_ERROR', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.', 400);
    }
    return { success: true };
  },

  async logout(): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    currentSession = null;
  },

  async getCurrentUser(): Promise<AuthUser> {
    await mockDelay(MOCK_LATENCY.instant);
    if (!currentSession) throw AppError.unauthorized('Chưa đăng nhập.');
    return requireUser(currentSession.user.id);
  },

  async switchRole(role: UserRole): Promise<AuthSession> {
    await mockDelay(MOCK_LATENCY.fast);
    const user = mockAuthUsersForRole(role);
    return issueSession(user);
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<AuthUser> {
    await mockDelay(MOCK_LATENCY.fast);
    const user = requireUser(db.currentUserId);
    const updated: AuthUser = {
      ...user,
      fullName: payload.fullName ?? user.fullName,
      phone: payload.phone ?? user.phone,
      bio: payload.bio ?? user.bio,
      avatarUrl: payload.avatarUrl ?? user.avatarUrl,
      studentProfile: user.studentProfile
        ? {
            ...user.studentProfile,
            learningGoal: payload.learningGoal ?? user.studentProfile.learningGoal,
            weeklyStudyTargetMinutes: payload.weeklyStudyTargetMinutes ?? user.studentProfile.weeklyStudyTargetMinutes,
            dailyStudyTargetMinutes: payload.dailyStudyTargetMinutes ?? user.studentProfile.dailyStudyTargetMinutes,
            preferredLearningStyle: payload.preferredLearningStyle ?? user.studentProfile.preferredLearningStyle,
            careerInterest: payload.careerInterest ?? user.studentProfile.careerInterest,
          }
        : undefined,
    };

    const index = db.users.findIndex((item) => item.id === updated.id);
    if (index >= 0) db.users[index] = updated;
    if (currentSession) currentSession = { ...currentSession, user: updated };
    return updated;
  },

  async changePassword(payload: ChangePasswordPayload) {
    await mockDelay(MOCK_LATENCY.normal);
    if (payload.newPassword !== payload.confirmPassword) {
      throw new AppError('VALIDATION_ERROR', 'Mật khẩu xác nhận không khớp.', 422);
    }
    return { success: true };
  },

  async getLoginDevices(): Promise<LoginDevice[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return mockLoginDevices.filter((device) => !revokedDeviceIds.has(device.id));
  },

  async revokeDevice(deviceId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    revokedDeviceIds.add(deviceId);
  },
};

/** Lấy tài khoản demo theo vai trò */
function mockAuthUsersForRole(role: UserRole): AuthUser {
  const account = DEMO_ACCOUNTS.find((item) => item.role === role);
  const user = account ? db.users.find((item) => item.email === account.email) : undefined;
  if (!user) throw AppError.unauthorized('Tài khoản demo không tồn tại.');
  return user;
}

/**
 * Xác định email của tài khoản mới.
 * Sinh viên không bắt buộc nhập email, khi đó hệ thống tự sinh theo mã sinh viên.
 */
function resolveRegisterEmail(payload: RegisterPayload, code: string): string {
  const provided = payload.email?.trim();
  if (provided) return provided;
  if (payload.role === 'student') return studentEmailFromCode(code);
  return `${code.toLowerCase()}@${SCHOOL.emailDomain}`;
}

/** Lấy tên ngành từ mã ngành; mặc định là ngành Công nghệ thông tin của trường */
function resolveMajorName(majorId?: string): string {
  if (!majorId) return SCHOOL.majorName;
  return mockMajors.find((major) => major.id === majorId)?.name ?? SCHOOL.majorName;
}

export { DEMO_PASSWORD };
