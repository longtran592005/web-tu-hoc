'use client';

import { useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';
import { useAuthStore, type AuthStatus } from '@/stores/auth.store';
import { can, canAny, type Permission } from '@/lib/permissions';
import type { AuthUser, LoginPayload, RegisterPayload, UserRole } from '@/types';

export interface UseAuthResult {
  user: AuthUser | null;
  status: AuthStatus;
  initialized: boolean;
  isAuthenticated: boolean;
  role: UserRole | undefined;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  switchRole: (role: UserRole) => Promise<AuthUser>;
  updateProfile: ReturnType<typeof useAuthStore.getState>['updateProfile'];
  /** Kiểm tra một quyền theo vai trò hiện tại */
  hasPermission: (permission: Permission) => boolean;
  hasAnyPermission: (permissions: Permission[]) => boolean;
}

/**
 * Truy cập phiên đăng nhập và tự khởi tạo phiên khi cần.
 * Dùng ở mọi component cần thông tin người dùng/quyền.
 *
 * Mọi thao tác **đổi danh tính** (đăng nhập, đăng ký, đăng xuất, chuyển nhanh vai trò)
 * đều xoá bộ nhớ đệm truy vấn: dữ liệu trong ứng dụng đều gắn với tài khoản đang đăng
 * nhập (bài nộp, quota AI, tiến độ học…). Nếu không xoá, TanStack Query có thể phục vụ
 * dữ liệu cũ (vẫn còn "tươi" theo `staleTime`) của tài khoản trước đó — ví dụ sinh viên
 * không thấy điểm giảng viên vừa chốt ngay sau khi chuyển vai trò về sinh viên.
 */
export function useAuth(): UseAuthResult {
  const queryClient = useQueryClient();
  const { user, status, initialized, initialize, login, register, logout, switchRole, updateProfile } = useAuthStore(
    useShallow((state) => ({
      user: state.user,
      status: state.status,
      initialized: state.initialized,
      initialize: state.initialize,
      login: state.login,
      register: state.register,
      logout: state.logout,
      switchRole: state.switchRole,
      updateProfile: state.updateProfile,
    })),
  );

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const resetQueries = useCallback(() => {
    queryClient.removeQueries();
  }, [queryClient]);

  const loginWithReset = useCallback(
    async (payload: LoginPayload) => {
      const result = await login(payload);
      resetQueries();
      return result;
    },
    [login, resetQueries],
  );

  const registerWithReset = useCallback(
    async (payload: RegisterPayload) => {
      const result = await register(payload);
      resetQueries();
      return result;
    },
    [register, resetQueries],
  );

  const logoutWithReset = useCallback(async () => {
    await logout();
    resetQueries();
  }, [logout, resetQueries]);

  const switchRoleWithReset = useCallback(
    async (role: UserRole) => {
      const result = await switchRole(role);
      resetQueries();
      return result;
    },
    [switchRole, resetQueries],
  );

  return {
    user,
    status,
    initialized,
    isAuthenticated: status === 'authenticated' && Boolean(user),
    role: user?.role,
    login: loginWithReset,
    register: registerWithReset,
    logout: logoutWithReset,
    switchRole: switchRoleWithReset,
    updateProfile,
    hasPermission: (permission) => can(user?.role, permission),
    hasAnyPermission: (permissions) => canAny(user?.role, permissions),
  };
}
