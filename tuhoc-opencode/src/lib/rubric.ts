import type { RubricCriterion } from '@/types';

export interface RubricValidationResult {
  valid: boolean;
  totalWeight: number;
  errors: string[];
}

/**
 * **KIỂM TRA RUBRIC TỰ LUẬN** (7c.0)
 *
 * Quy tắc bắt buộc:
 * - Có ít nhất một tiêu chí, tên không trùng và không rỗng.
 * - Trọng số từng tiêu chí > 0 và **tổng trọng số = 100%** (sai số 0.01).
 * - Điểm tối đa từng tiêu chí > 0.
 * - Nếu có mức điểm: nhãn không rỗng, điểm nằm trong [0, maxPoints] và tăng dần.
 *
 * Hàm thuần, dùng chung cho UI và mock service để hai nơi không lệch quy tắc.
 */
export function validateRubricCriteria(criteria: RubricCriterion[]): RubricValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(criteria) || criteria.length === 0) {
    return { valid: false, totalWeight: 0, errors: ['Rubric cần ít nhất một tiêu chí.'] };
  }

  const names = new Set<string>();
  let totalWeight = 0;

  criteria.forEach((criterion, index) => {
    const label = `Tiêu chí ${index + 1}`;
    const name = (criterion.name ?? '').trim();
    if (!name) errors.push(`${label}: tên tiêu chí không được để trống.`);
    const normalized = name.toLowerCase();
    if (name && names.has(normalized)) errors.push(`${label}: tên tiêu chí bị trùng.`);
    names.add(normalized);

    if (!Number.isFinite(criterion.weight) || criterion.weight <= 0) {
      errors.push(`${label}: trọng số phải lớn hơn 0.`);
    } else {
      totalWeight += criterion.weight;
    }

    if (!Number.isFinite(criterion.maxPoints) || criterion.maxPoints <= 0) {
      errors.push(`${label}: điểm tối đa phải lớn hơn 0.`);
    }

    if (criterion.levels && criterion.levels.length > 0) {
      let previous = -Infinity;
      criterion.levels.forEach((level, levelIndex) => {
        if (!level.label?.trim()) errors.push(`${label}, mức ${levelIndex + 1}: nhãn không được để trống.`);
        if (!Number.isFinite(level.points) || level.points < 0 || level.points > criterion.maxPoints) {
          errors.push(`${label}, mức ${levelIndex + 1}: điểm phải nằm trong 0…${criterion.maxPoints}.`);
        }
        if (level.points <= previous) {
          errors.push(`${label}, mức ${levelIndex + 1}: điểm phải tăng dần.`);
        }
        previous = level.points;
      });
    }
  });

  totalWeight = Number(totalWeight.toFixed(2));
  if (Math.abs(totalWeight - 100) > 0.01) {
    errors.push(`Tổng trọng số phải bằng 100% (hiện tại ${totalWeight}%).`);
  }

  return { valid: errors.length === 0, totalWeight, errors };
}

/** Tạo bộ tiêu chí mặc định theo thang điểm của đề (40/25/20/15) */
export function createDefaultRubric(maxScore: number): RubricCriterion[] {
  const safeScore = maxScore > 0 ? maxScore : 10;
  return [
    {
      id: 'rub_default_content',
      name: 'Nội dung & lập luận',
      description: 'Giải thích đúng khái niệm, lập luận chặt chẽ.',
      weight: 40,
      maxPoints: Number((safeScore * 0.4).toFixed(1)),
      levels: [
        { label: 'Tốt', points: Number((safeScore * 0.4).toFixed(1)), description: 'Đầy đủ, chính xác, lập luận tốt.' },
        { label: 'Đạt', points: Number((safeScore * 0.24).toFixed(1)), description: 'Đủ ý chính, còn thiếu liên kết.' },
        { label: 'Chưa đạt', points: Number((safeScore * 0.1).toFixed(1)), description: 'Thiếu nhiều ý hoặc sai khái niệm.' },
      ],
    },
    {
      id: 'rub_default_structure',
      name: 'Cấu trúc bài viết',
      description: 'Có mở bài - thân bài - kết luận rõ ràng.',
      weight: 25,
      maxPoints: Number((safeScore * 0.25).toFixed(1)),
      levels: [
        { label: 'Tốt', points: Number((safeScore * 0.25).toFixed(1)), description: 'Bố cục rõ, chuyển ý mạch lạc.' },
        { label: 'Đạt', points: Number((safeScore * 0.15).toFixed(1)), description: 'Đủ ba phần, chuyển ý còn rời.' },
        { label: 'Chưa đạt', points: Number((safeScore * 0.06).toFixed(1)), description: 'Thiếu phần hoặc lộn xộn.' },
      ],
    },
    {
      id: 'rub_default_keywords',
      name: 'Từ khoá/khái niệm bắt buộc',
      description: 'Dùng đúng các khái niệm trọng tâm của chương.',
      weight: 20,
      maxPoints: Number((safeScore * 0.2).toFixed(1)),
      levels: [
        { label: 'Tốt', points: Number((safeScore * 0.2).toFixed(1)), description: 'Dùng đúng và đủ khái niệm.' },
        { label: 'Đạt', points: Number((safeScore * 0.12).toFixed(1)), description: 'Thiếu một vài khái niệm.' },
        { label: 'Chưa đạt', points: Number((safeScore * 0.05).toFixed(1)), description: 'Sai hoặc thiếu phần lớn khái niệm.' },
      ],
    },
    {
      id: 'rub_default_citation',
      name: 'Trích dẫn nguồn',
      description: 'Trích dẫn giáo trình/tài liệu đúng cách.',
      weight: 15,
      maxPoints: Number((safeScore * 0.15).toFixed(1)),
      levels: [
        { label: 'Tốt', points: Number((safeScore * 0.15).toFixed(1)), description: 'Trích dẫn đúng, đủ.' },
        { label: 'Đạt', points: Number((safeScore * 0.09).toFixed(1)), description: 'Có trích dẫn nhưng thiếu quy cách.' },
        { label: 'Chưa đạt', points: Number((safeScore * 0.04).toFixed(1)), description: 'Không có trích dẫn.' },
      ],
    },
  ];
}
