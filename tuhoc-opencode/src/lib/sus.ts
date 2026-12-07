import type { SusSubmission } from '@/types';

/**
 * **ĐIỂM SUS (System Usability Scale)** chuẩn Brooke (1986):
 * - Mục lẻ (1..10): điểm mục = đáp án − 1
 * - Mục chẵn: điểm mục = 5 − đáp án
 * - Điểm tổng = (mọi mục cộng lại) × 2.5 — khoảng 0..100.
 */
export const SUS_QUESTION_COUNT = 10;

export function scoreSus(responses: number[]): number {
  const total = responses.reduce((sum, value, index) => {
    const itemNumber = index + 1;
    const contribution = itemNumber % 2 === 1 ? value - 1 : 5 - value;
    return sum + contribution;
  }, 0);
  return Number((total * 2.5).toFixed(1));
}

/** Kiểm tra 10 đáp án đều là số nguyên 1..5 */
export function isValidSusResponses(responses: number[]): boolean {
  return (
    Array.isArray(responses) &&
    responses.length === SUS_QUESTION_COUNT &&
    responses.every((value) => Number.isInteger(value) && value >= 1 && value <= 5)
  );
}

/** Bản ghi đầy đủ (kèm điểm chuẩn hoá) dùng cho mock */
export function buildSusSubmission(
  base: Omit<SusSubmission, 'score'> & { responses: number[] },
): SusSubmission {
  return { ...base, score: scoreSus(base.responses) };
}
