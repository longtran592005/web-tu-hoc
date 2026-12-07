'use client';

import type { ReactNode } from 'react';
import { useRoleGuard } from '@/hooks/use-role-guard';
import type { Permission } from '@/lib/permissions';
import type { UserRole } from '@/types';
import { DashboardSkeleton } from './skeletons';

export interface RequireAuthProps {
  children: ReactNode;
  /** Vai trò được phép truy cập. Bỏ trống = mọi vai trò đã đăng nhập. */
  roles?: UserRole[];
  /** Quyền bắt buộc (chỉ cần một quyền) */
  permissions?: Permission[];
  /** Nội dung hiển thị trong lúc khôi phục phiên */
  fallback?: ReactNode;
}

/**
 * Bọc các trang cần đăng nhập. Trong lúc khôi phục phiên thì hiển thị khung xương,
 * sau đó chuyển hướng nếu chưa đăng nhập hoặc thiếu quyền.
 */
export function RequireAuth({ children, roles, permissions, fallback }: RequireAuthProps) {
  const { isLoading, allowed } = useRoleGuard({ roles, permissions });

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6">
        {fallback ?? <DashboardSkeleton />}
      </div>
    );
  }

  if (!allowed) return null;

  return <>{children}</>;
}
