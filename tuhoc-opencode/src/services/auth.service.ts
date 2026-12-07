import { env } from '@/lib/env';
import { http } from './http-client';
import { mockAuthService } from './mock/auth.mock';
import type {
  AuthSession,
  AuthUser,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  LoginDevice,
  LoginPayload,
  RegisterPayload,
  ResetPasswordPayload,
  UpdateProfilePayload,
  UserRole,
} from '@/types';

export interface PasswordResetResult {
  sent: boolean;
  message: string;
  maskedEmail: string;
}

export interface ActionResult {
  success: boolean;
}

/**
 * Hợp đồng REST của module xác thực (xem docs/API_CONTRACT.md).
 * Khi NEXT_PUBLIC_USE_MOCK=false, các hàm dưới gọi backend thật qua cookie httpOnly.
 */
export interface AuthService {
  login(payload: LoginPayload): Promise<AuthSession>;
  register(payload: RegisterPayload): Promise<AuthSession>;
  requestPasswordReset(payload: ForgotPasswordPayload): Promise<PasswordResetResult>;
  resetPassword(payload: ResetPasswordPayload): Promise<ActionResult>;
  logout(): Promise<void>;
  getCurrentUser(): Promise<AuthUser>;
  /** Chỉ có ở chế độ mock: chuyển nhanh vai trò để demo phân quyền. */
  switchRole?(role: UserRole): Promise<AuthSession>;
  updateProfile(payload: UpdateProfilePayload): Promise<AuthUser>;
  changePassword(payload: ChangePasswordPayload): Promise<ActionResult>;
  getLoginDevices(): Promise<LoginDevice[]>;
  revokeDevice(deviceId: string): Promise<void>;
}

export const httpAuthService: AuthService = {
  login: (payload) => http.post<AuthSession>('/auth/login', payload),
  register: (payload) => http.post<AuthSession>('/auth/register', payload),
  requestPasswordReset: (payload) => http.post<PasswordResetResult>('/auth/forgot-password', payload),
  resetPassword: (payload) => http.post<ActionResult>('/auth/reset-password', payload),
  logout: () => http.post<void>('/auth/logout'),
  getCurrentUser: () => http.get<AuthUser>('/auth/me'),
  updateProfile: (payload) => http.patch<AuthUser>('/users/me', payload),
  changePassword: (payload) => http.post<ActionResult>('/auth/change-password', payload),
  getLoginDevices: () => http.get<LoginDevice[]>('/auth/devices'),
  revokeDevice: (deviceId) => http.delete<void>(`/auth/devices/${deviceId}`),
};

export const authService: AuthService = env.useMock ? mockAuthService : httpAuthService;

/** Danh sách tài khoản demo (chỉ dùng ở chế độ mock) */
export { DEMO_ACCOUNTS, DEMO_PASSWORD } from './mock/data/users';

export { mockAuthService };
