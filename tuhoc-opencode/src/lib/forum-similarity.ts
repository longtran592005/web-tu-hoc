import { normalizeQuestion, similarity } from './ai-questions';
import type { ID } from '@/types';

/**
 * **Tìm câu hỏi tương tự trong diễn đàn** (mốc 6, mục 2).
 *
 * Dùng **đúng** bộ chuẩn hoá và độ tương đồng của Mốc 3 (`lib/ai-questions.ts`) — cùng
 * chuẩn hoá, cùng token, cùng tri-gram — nên "con tro" khớp "con trỏ" và gõ sai dấu vẫn
 * tìm ra câu đã có. Kết quả **không** gọi AI và **không** tốn lượt AI.
 */

export interface SimilarForumQuestion {
  id: ID;
  title: string;
  score: number;
}

export interface SimilarQuestionOptions {
  /** Số kết quả tối đa */
  limit?: number;
  /** Ngưỡng tương đồng tối thiểu (0-1) */
  threshold?: number;
  /** Chỉ so với bài đã có câu trả lời được chọn / giảng viên xác nhận */
  solvedOnly?: boolean;
}

/**
 * Tìm các câu hỏi tương tự nhất với tiêu đề đang gõ.
 *
 * Ghi chú: điểm cộng nhỏ cho câu hỏi **cùng môn** để cùng ngữ cảnh học được ưu tiên,
 * nhưng vẫn giữ nguyên thứ tự theo độ tương đồng để kết quả ổn định.
 */
export function findSimilarForumQuestions(
  title: string,
  candidates: Array<{ id: ID; title: string; courseId?: ID; solved?: boolean; teacherVerified?: boolean }>,
  options: SimilarQuestionOptions & { courseId?: ID } = {},
): SimilarForumQuestion[] {
  const limit = options.limit ?? 5;
  const threshold = options.threshold ?? 0.32;
  const normalized = normalizeQuestion(title);
  if (!normalized) return [];

  return candidates
    .filter((candidate) => (options.solvedOnly ? Boolean(candidate.solved || candidate.teacherVerified) : true))
    .map((candidate) => {
      const base = similarity(normalized, candidate.title);
      const sameCourse = options.courseId && candidate.courseId === options.courseId ? 0.08 : 0;
      return { id: candidate.id, title: candidate.title, score: Number((base + sameCourse).toFixed(4)) };
    })
    .filter((entry) => entry.score >= threshold)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** Gộp nhiều nguồn gợi ý (diễn đàn + cache AI), loại trùng theo tiêu đề và giới hạn số lượng */
export function mergeSimilarSuggestions(
  groups: SimilarForumQuestion[][],
  limit = 5,
): SimilarForumQuestion[] {
  const seen = new Set<string>();
  const merged: SimilarForumQuestion[] = [];
  groups.flat().forEach((item) => {
    if (merged.length >= limit) return;
    const key = normalizeQuestion(item.title);
    if (!key || seen.has(key)) return;
    seen.add(key);
    merged.push(item);
  });
  return merged;
}
