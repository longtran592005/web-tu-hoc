import { describe, expect, it } from 'vitest';
import { ROLE_HOME_ROUTE, ROLE_PERMISSIONS, can, canAll, canAny } from '@/lib/permissions';
import type { UserRole } from '@/types';

/**
 * Kiểm thử ma trận phân quyền.
 * Đây là lớp bảo vệ chính ở chế độ mock nên cần đảm bảo ranh giới vai trò rõ ràng.
 */
describe('can', () => {
  it('trả về false khi không có vai trò', () => {
    expect(can(undefined, 'study:track')).toBe(false);
    expect(can(null, 'ai:chat')).toBe(false);
  });

  it('sinh viên được học tập, luyện tập và dùng AI nhưng không được quản trị', () => {
    expect(can('student', 'study:track')).toBe(true);
    expect(can('student', 'practice:code')).toBe(true);
    expect(can('student', 'ai:chat')).toBe(true);
    expect(can('student', 'admin:manage-users')).toBe(false);
    expect(can('student', 'practice:essay-grade')).toBe(false);
  });

  it('giảng viên chấm bài và quản lý ngân hàng câu hỏi nhưng không tự ghi thời gian học', () => {
    expect(can('teacher', 'practice:essay-grade')).toBe(true);
    expect(can('teacher', 'practice:manage-question-bank')).toBe(true);
    expect(can('teacher', 'teacher:view-class-dashboard')).toBe(true);
    expect(can('teacher', 'study:track')).toBe(false);
  });

  it('quản trị viên cấu hình hệ thống và xem chi phí AI', () => {
    expect(can('admin', 'admin:manage-users')).toBe(true);
    expect(can('admin', 'admin:manage-system')).toBe(true);
    expect(can('admin', 'ai:view-cost')).toBe(true);
    expect(can('admin', 'practice:code')).toBe(false);
  });
});

describe('canAny / canAll', () => {
  it('canAny chỉ cần một quyền đúng', () => {
    expect(canAny('student', ['admin:manage-users', 'ai:chat'])).toBe(true);
    expect(canAny('student', ['admin:manage-users', 'admin:manage-courses'])).toBe(false);
  });

  it('canAll yêu cầu mọi quyền đều đúng', () => {
    expect(canAll('admin', ['admin:manage-users', 'admin:manage-courses'])).toBe(true);
    expect(canAll('admin', ['admin:manage-users', 'practice:code'])).toBe(false);
  });

  it('canAny/canAll trả về giá trị hợp lý với vai trò không xác định', () => {
    expect(canAny(undefined, ['ai:chat'])).toBe(false);
    expect(canAll(undefined, [])).toBe(true);
  });
});

describe('ROLE_PERMISSIONS', () => {
  const roles: UserRole[] = ['student', 'teacher', 'admin'];

  it('mọi vai trò đều có danh sách quyền không rỗng và không trùng lặp', () => {
    for (const role of roles) {
      const permissions = ROLE_PERMISSIONS[role];
      expect(permissions.length).toBeGreaterThan(0);
      expect(new Set(permissions).size).toBe(permissions.length);
    }
  });

  it('chỉ quản trị viên có quyền quản lý hệ thống', () => {
    expect(can('admin', 'admin:manage-system')).toBe(true);
    expect(can('teacher', 'admin:manage-system')).toBe(false);
    expect(can('student', 'admin:manage-system')).toBe(false);
  });
});

describe('ROLE_HOME_ROUTE', () => {
  it('mỗi vai trò có một trang chủ riêng và bắt đầu bằng dấu "/"', () => {
    for (const route of Object.values(ROLE_HOME_ROUTE)) {
      expect(route.startsWith('/')).toBe(true);
    }
  });
});
