import { create } from 'zustand';
import { env } from '@/lib/env';
import { STORAGE_KEYS } from '@/lib/constants';
import { sessionStore } from '@/lib/storage';
import { authService } from '@/services/auth.service';
import type {
  AuthSession,
  AuthUser,
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
  UserRole,
} from '@/types';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: AuthUser | null;
  status: AuthStatus;
  /** Đã hoàn tất việc khôi phục phiên ít nhất một lần */
  initialized: boolean;
  error: string | null;
  /** Khôi phục phiên từ sessionStorage (mock) hoặc cookie (thật) */
  initialize: () => Promise<void>;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  /** Xoá phiên cục bộ ngay lập tức (dùng khi backend trả 401). */
  clearSession: () => void;
  /** Chỉ hoạt động ở chế độ mock */
  switchRole: (role: UserRole) => Promise<AuthUser>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<AuthUser>;
  /** Cập nhật người dùng trong store (ví dụ sau khi đổi avatar) */
  setUser: (user: AuthUser) => void;
}

/**
 * Lưu ý bảo mật:
 * - Chế độ mock: phiên demo được lưu trong sessionStorage để F5 không mất đăng nhập.
 *   Đây là cách KHÔNG an toàn và chỉ dùng cho bản demo đồ án.
 * - Chế độ thật: token nằm trong cookie httpOnly do backend đặt, JS không đọc được.
 */
function persistMockSession(session: AuthSession | null): void {
  if (!env.useMock) return;
  if (session) sessionStore.set(STORAGE_KEYS.mockSession, session);
  else sessionStore.remove(STORAGE_KEYS.mockSession);
}

async function syncMockSession(session: AuthSession | null): Promise<void> {
  if (!env.useMock) return;
  const mod = await import('@/services/mock/auth.mock');
  mod.setMockSession(session);
}

function readMockSession(): AuthSession | null {
  return sessionStore.get<AuthSession | null>(STORAGE_KEYS.mockSession, null);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'idle',
  initialized: false,
  error: null,

  initialize: async () => {
    if (get().initialized || get().status === 'loading') return;
    set({ status: 'loading', error: null });

    try {
      if (env.useMock) {
        const session = readMockSession();
        const expired = session ? new Date(session.expiresAt).getTime() < Date.now() : true;
        if (!session || expired) {
          persistMockSession(null);
          await syncMockSession(null);
          set({ user: null, status: 'unauthenticated', initialized: true });
          return;
        }
        await syncMockSession(session);
        set({ user: session.user, status: 'authenticated', initialized: true });
        return;
      }

      const user = await authService.getCurrentUser();
      set({ user, status: 'authenticated', initialized: true });
    } catch {
      set({ user: null, status: 'unauthenticated', initialized: true });
    }
  },

  login: async (payload) => {
    const session = await authService.login(payload);
    persistMockSession(session);
    await syncMockSession(session);
    set({ user: session.user, status: 'authenticated', initialized: true, error: null });
    return session.user;
  },

  register: async (payload) => {
    const res = await authService.register(payload);
    const user = (res as any)?.user ?? (res as any);
    const isPending = Boolean((res as any)?.pendingApproval || user?.status === 'pending');
    if (isPending) {
      return user as AuthUser;
    }
    const session = res as AuthSession;
    if (session?.user) {
      persistMockSession(session);
      await syncMockSession(session);
      set({ user: session.user, status: 'authenticated', initialized: true, error: null });
      return session.user;
    }
    return user as AuthUser;
  },

  clearSession: () => {
    persistMockSession(null);
    void syncMockSession(null);
    set({ user: null, status: 'unauthenticated', initialized: true, error: null });
  },

  logout: async () => {
    try {
      await authService.logout();
    } finally {
      get().clearSession();
    }
  },

  switchRole: async (role) => {
    if (!authService.switchRole) {
      throw new Error('Chuyển vai trò chỉ khả dụng ở chế độ mock.');
    }
    const session = await authService.switchRole(role);
    persistMockSession(session);
    await syncMockSession(session);
    set({ user: session.user, status: 'authenticated', initialized: true, error: null });
    return session.user;
  },

  updateProfile: async (payload) => {
    const user = await authService.updateProfile(payload);
    if (env.useMock) {
      const session = readMockSession();
      if (session) persistMockSession({ ...session, user });
    }
    set({ user });
    return user;
  },

  setUser: (user) => {
    if (env.useMock) {
      const session = readMockSession();
      if (session) persistMockSession({ ...session, user });
    }
    set({ user });
  },
}));

/** Chọn nhanh người dùng hiện tại (dùng trong component) */
export const selectAuthUser = (state: AuthState) => state.user;
