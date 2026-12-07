import type { AuditLogEntry, AuditLogFilters } from '@/types/admin';
import type { UserRole } from '@/types';
import { db } from '@/services/mock/db';

let _auditSeq = 0;

/**
 * **GHI NHẬT KÝ KIỂM TOÁN** (mốc 7a)
 *
 * Mỗi thao tác quan trọng của admin/teacher (đổi cấu hình AI, import người dùng,
 * xoá câu hỏi...) phải gọi hàm này để tạo bản ghi `AuditLogEntry` và lưu vào
 * `db.auditLogs`. Chỉ admin có quyền xem (`admin:view-audit-log`).
 *
 * Hàm thuần — không gọi API, dễ test.
 */
export function appendAuditLog(
  actor: { id: string; name: string; role: UserRole },
  action: string,
  target: { type: string; id?: string; label?: string },
  description: string,
  options?: {
    level?: AuditLogEntry['level'];
    ip?: string;
    userAgent?: string;
    metadata?: Record<string, string | number | boolean>;
  },
): AuditLogEntry {
  _auditSeq += 1;
  const entry: AuditLogEntry = {
    id: `audit_${Date.now()}_${_auditSeq}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    targetType: target.type,
    targetId: target.id,
    targetLabel: target.label,
    description,
    ip: options?.ip ?? '127.0.0.1',
    userAgent: options?.userAgent ?? 'mock-agent/1.0',
    level: options?.level ?? 'info',
    createdAt: new Date().toISOString(),
    metadata: options?.metadata,
  };
  db.auditLogs.unshift(entry); // Mới nhất lên đầu
  return entry;
}

/**
 * Truy vấn nhật ký kiểm toán với bộ lọc (Mốc 7a)
 */
export function queryAuditLogs(filters?: AuditLogFilters): AuditLogEntry[] {
  let results = [...db.auditLogs];

  if (filters?.actorRole && filters.actorRole !== 'all') {
    results = results.filter((e) => e.actorRole === filters.actorRole);
  }
  if (filters?.level && filters.level !== 'all') {
    results = results.filter((e) => e.level === filters.level);
  }
  if (filters?.action && filters.action !== 'all') {
    results = results.filter((e) => e.action === filters.action);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    results = results.filter(
      (e) =>
        e.actorName.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q),
    );
  }
  if (filters?.from) {
    results = results.filter((e) => e.createdAt >= filters.from!);
  }
  if (filters?.to) {
    results = results.filter((e) => e.createdAt <= filters.to!);
  }

  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 50;
  const start = (page - 1) * pageSize;
  return results.slice(start, start + pageSize);
}
