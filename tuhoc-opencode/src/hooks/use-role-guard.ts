'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import { ROLE_HOME_ROUTE, canAny, type Permission } from '@/lib/permissions';
import { useAuth } from './use-auth';
import type { UserRole } from '@/types';

export interface UseRoleGuardOptions {
  /** Vai trò được phép truy cập. Bỏ trống = chỉ cần đăng nhập. */
  roles?: UserRole[];
  /** Quyền bổ sung: phải có ít nhất một quyền */
  permissions?: Permission[];
}

export interface UseRoleGuardResult {
  user: ReturnType<typeof useAuth>['user'];
  /** Đang khôi phục phiên hoặc chưa hoàn tất */
  isLoading: boolean;
  /** Đã đăng nhập và có quyền truy cập */
  allowed: boolean;
}

/**
 * Chốt chặn phía client: chuyển hướng khi chưa đăng nhập hoặc thiếu quyền.
 * Ở chế độ thật, middleware cũng kiểm tra cookie; ở chế độ mock, đây là lớp bảo vệ chính.
 */
export function useRoleGuard({ roles, permissions }: UseRoleGuardOptions = {}): UseRoleGuardResult {
  const router = useRouter();
  const { user, status, initialized } = useAuth();

  const isLoading = !initialized || status === 'loading' || status === 'idle';
  const hasRole = !roles || roles.length === 0 || (user ? roles.includes(user.role) : false);
  const hasPermissions = !permissions || permissions.length === 0 || canAny(user?.role, permissions);
  const allowed = Boolean(user) && hasRole && hasPermissions;

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace('/login');
      return;
    }

    if (!hasRole || !hasPermissions) {
      router.replace('/forbidden');
    }
  }, [isLoading, user, hasRole, hasPermissions, router]);

  return { user, isLoading, allowed };
}

/** Trang chủ theo vai trò của người dùng hiện tại */
export function roleHomeRoute(role: UserRole): string {
  return ROLE_HOME_ROUTE[role];
}
