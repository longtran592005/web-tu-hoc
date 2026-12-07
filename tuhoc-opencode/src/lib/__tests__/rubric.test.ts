import { describe, expect, it, beforeEach } from 'vitest';
import { validateRubricCriteria, createDefaultRubric } from '../rubric';
import { mockEssaysService } from '@/services/mock/essays.mock';
import { db, resetMockDb } from '@/services/mock/db';
import type { RubricCriterion } from '@/types';

describe('Rubric · Kiểm tra và cập nhật tiêu chí (7c.0)', () => {
  beforeEach(() => {
    resetMockDb();
    db.currentUserId = 'usr_teacher_01';
  });

  it('validate hợp lệ khi tổng trọng số đúng bằng 100%', () => {
    const criteria: RubricCriterion[] = [
      { id: 'c1', name: 'Nội dung', description: 'Đúng kiến thức', maxPoints: 5, weight: 50 },
      { id: 'c2', name: 'Cấu trúc', description: 'Rõ ràng', maxPoints: 3, weight: 30 },
      { id: 'c3', name: 'Trình bày', description: 'Sạch đẹp', maxPoints: 2, weight: 20 },
    ];
    const res = validateRubricCriteria(criteria);
    expect(res.valid).toBe(true);
    expect(res.totalWeight).toBe(100);
    expect(res.errors).toHaveLength(0);
  });

  it('validate từ chối khi tổng trọng số khác 100%', () => {
    const criteria: RubricCriterion[] = [
      { id: 'c1', name: 'Nội dung', description: 'Đúng', maxPoints: 5, weight: 40 },
      { id: 'c2', name: 'Cấu trúc', description: 'Rõ', maxPoints: 5, weight: 50 },
    ];
    const res = validateRubricCriteria(criteria);
    expect(res.valid).toBe(false);
    expect(res.totalWeight).toBe(90);
    expect(res.errors.some((err) => err.includes('Tổng trọng số phải bằng 100%'))).toBe(true);
  });

  it('validate từ chối khi tiêu chí có tên rỗng hoặc trùng lặp', () => {
    const emptyName: RubricCriterion[] = [
      { id: 'c1', name: '  ', description: 'Đúng', maxPoints: 5, weight: 100 },
    ];
    expect(validateRubricCriteria(emptyName).valid).toBe(false);

    const duplicateName: RubricCriterion[] = [
      { id: 'c1', name: 'Nội dung', description: 'Đúng', maxPoints: 5, weight: 50 },
      { id: 'c2', name: 'nội dung', description: 'Trùng', maxPoints: 5, weight: 50 },
    ];
    expect(validateRubricCriteria(duplicateName).valid).toBe(false);
  });

  it('validate từ chối khi mức điểm không tăng dần hoặc vượt quá maxPoints', () => {
    const invalidLevels: RubricCriterion[] = [
      {
        id: 'c1',
        name: 'Tiêu chí 1',
        description: 'Mô tả',
        maxPoints: 10,
        weight: 100,
        levels: [
          { label: 'Kém', points: 4, description: 'Chưa đạt' },
          { label: 'Trung bình', points: 3, description: 'Giảm điểm' }, // Điểm giảm => sai
        ],
      },
    ];
    const res = validateRubricCriteria(invalidLevels);
    expect(res.valid).toBe(false);
    expect(res.errors.some((err) => err.includes('điểm phải tăng dần'))).toBe(true);
  });

  it('giảng viên cập nhật rubric qua mockEssaysService: thành công, ghi AuditLog', async () => {
    const essay = db.essays[0];
    const newCriteria: RubricCriterion[] = [
      { id: 'c1', name: 'Tính chính xác', description: 'Đúng chuẩn', maxPoints: 6, weight: 60 },
      { id: 'c2', name: 'Sáng tạo', description: 'Ví dụ riêng', maxPoints: 4, weight: 40 },
    ];

    const auditBefore = db.auditLogs.length;
    const updated = await mockEssaysService.updateRubric({
      assignmentId: essay.id,
      criteria: newCriteria,
    });

    expect(updated.rubric).toHaveLength(2);
    expect(updated.rubric[0].weight).toBe(60);
    expect(db.auditLogs.length).toBeGreaterThan(auditBefore);
    expect(db.auditLogs.some((log) => log.action === 'update-essay-rubric')).toBe(true);
  });

  it('updateRubric từ chối nếu tổng trọng số không bằng 100%', async () => {
    const essay = db.essays[0];
    const invalidCriteria: RubricCriterion[] = [
      { id: 'c1', name: 'Tiêu chí', description: 'Mô tả', maxPoints: 5, weight: 80 },
    ];

    await expect(
      mockEssaysService.updateRubric({
        assignmentId: essay.id,
        criteria: invalidCriteria,
      }),
    ).rejects.toThrow(/100%/);
  });
});
