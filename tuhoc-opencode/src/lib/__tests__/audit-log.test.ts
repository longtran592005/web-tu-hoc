import { beforeEach, describe, expect, it } from 'vitest';
import { appendAuditLog, queryAuditLogs } from '../audit-log';
import { db, resetMockDb } from '@/services/mock/db';

/**
 * **GHI NHẬT KÝ KIỂM TOÁN** (mốc 7a) — đảm bảo:
 * 1. Mỗi lần gọi thao tác quan trọng đều sinh bản ghi AuditLogEntry vào db.auditLogs.
 * 2. Bộ lọc theo vai trò, mức, tìm kiếm văn bản hoạt động đúng.
 * 3. Chỉ admin có quyền view-audit-log (kiểm tra qua permissions.ts).
 */

beforeEach(() => {
  resetMockDb();
});

describe('appendAuditLog · ghi bản ghi vào db.auditLogs', () => {
  it('ghi thành công một bản ghi với các trường bắt buộc', () => {
    const entry = appendAuditLog(
      { id: 'usr_admin_01', name: 'Admin Test', role: 'admin' },
      'user:import-csv',
      { type: 'user', label: '5 tài khoản mới' },
      'Import 5 tài khoản sinh viên từ file CSV.',
    );

    expect(db.auditLogs).toHaveLength(1);
    expect(db.auditLogs[0]).toBe(entry); // Bản ghi mới nhất ở đầu
    expect(entry.actorId).toBe('usr_admin_01');
    expect(entry.action).toBe('user:import-csv');
    expect(entry.targetType).toBe('user');
    expect(entry.level).toBe('info'); // Mặc định
    expect(entry.description.length).toBeGreaterThan(0);
    expect(entry.id).toMatch(/^audit_/);
    expect(entry.createdAt).toBeTruthy();
  });

  it('nhiều bản ghi: mới nhất ở đầu danh sách', () => {
    appendAuditLog(
      { id: 'usr_admin_01', name: 'Admin', role: 'admin' },
      'config:update-ai',
      { type: 'ai-config' },
      'Cập nhật ngưỡng cache.',
    );
    appendAuditLog(
      { id: 'usr_admin_01', name: 'Admin', role: 'admin' },
      'user:delete',
      { type: 'user', id: 'usr_student_01', label: 'SV001' },
      'Xoá tài khoản sinh viên.',
      { level: 'warning' },
    );

    expect(db.auditLogs).toHaveLength(2);
    expect(db.auditLogs[0]!.action).toBe('user:delete'); // Mới nhất lên đầu
    expect(db.auditLogs[1]!.action).toBe('config:update-ai');
  });

  it('mức `critical` và metadata tuỳ chọn được lưu đúng', () => {
    const entry = appendAuditLog(
      { id: 'usr_admin_01', name: 'Admin', role: 'admin' },
      'system:reset-db',
      { type: 'system' },
      'Đặt lại toàn bộ dữ liệu demo.',
      { level: 'critical', metadata: { reason: 'demo-reset', rows: 500 } },
    );

    expect(entry.level).toBe('critical');
    expect(entry.metadata?.reason).toBe('demo-reset');
    expect(entry.metadata?.rows).toBe(500);
  });
});

describe('queryAuditLogs · lọc và phân trang', () => {
  beforeEach(() => {
    appendAuditLog(
      { id: 'usr_admin_01', name: 'Admin', role: 'admin' },
      'user:import-csv', { type: 'user' }, 'Import CSV sinh viên.',
    );
    appendAuditLog(
      { id: 'usr_teacher_01', name: 'GV Minh', role: 'teacher' },
      'question:delete', { type: 'question', id: 'q_001' }, 'Xoá câu hỏi trắc nghiệm.',
      { level: 'warning' },
    );
    appendAuditLog(
      { id: 'usr_admin_01', name: 'Admin', role: 'admin' },
      'config:update-ai', { type: 'ai-config' }, 'Đổi ngưỡng quota AI.',
      { level: 'info' },
    );
  });

  it('không lọc: trả tất cả bản ghi (mới nhất trước)', () => {
    const results = queryAuditLogs();
    expect(results).toHaveLength(3);
    expect(results[0]!.action).toBe('config:update-ai');
  });

  it('lọc theo actorRole = teacher', () => {
    const results = queryAuditLogs({ actorRole: 'teacher' });
    expect(results).toHaveLength(1);
    expect(results[0]!.actorName).toBe('GV Minh');
  });

  it('lọc theo level = warning', () => {
    const results = queryAuditLogs({ level: 'warning' });
    expect(results).toHaveLength(1);
    expect(results[0]!.action).toBe('question:delete');
  });

  it('tìm kiếm theo văn bản trong description', () => {
    const results = queryAuditLogs({ search: 'quota' });
    expect(results).toHaveLength(1);
    expect(results[0]!.action).toBe('config:update-ai');
  });

  it('phân trang pageSize=2 page=1 trả 2 bản ghi', () => {
    const page1 = queryAuditLogs({ pageSize: 2, page: 1 });
    expect(page1).toHaveLength(2);

    const page2 = queryAuditLogs({ pageSize: 2, page: 2 });
    expect(page2).toHaveLength(1);
  });
});

describe('auditLog · phân quyền — admin và giảng viên xem được log, sinh viên không', () => {
  it('can("admin", "admin:view-audit-log") = true, teacher = true, student = false', async () => {
    // Dynamic import để không phụ thuộc vào module graph khi test này chạy đơn lẻ
    const { can } = await import('@/lib/permissions');
    // Admin và teacher đều xem được nhật ký (teacher cần để điều tra sự cố lớp học)
    expect(can('admin', 'admin:view-audit-log')).toBe(true);
    expect(can('teacher', 'admin:view-audit-log')).toBe(true);
    // Sinh viên không có quyền xem nhật ký kiểm toán
    expect(can('student', 'admin:view-audit-log')).toBe(false);
    // Chỉ admin mới được quản lý hệ thống
    expect(can('admin', 'admin:manage-system')).toBe(true);
    expect(can('teacher', 'admin:manage-system')).toBe(false);
    expect(can('student', 'admin:manage-system')).toBe(false);
  });
});
