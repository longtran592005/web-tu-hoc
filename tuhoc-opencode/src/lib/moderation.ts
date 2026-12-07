import { FORUM, MODERATION } from './constants';
import { normalizeQuestion } from './ai-questions';
import type { ID, ISODateString, ReportItem, ReportPayload } from '@/types';

/**
 * **Điều hành cơ bản** (mốc 6, mục 2).
 *
 * Bản demo chỉ làm lớp lọc tối thiểu, tất định và kiểm thử được:
 *  - **Từ bị cấm**: danh sách cấu hình trong `MODERATION.bannedWords` (đã bỏ dấu);
 *  - **Giới hạn tần suất đăng bài**: chặn spam bằng cửa sổ thời gian;
 *  - **Báo cáo vi phạm**: mỗi nội dung có số lượt báo cáo, đủ ngưỡng thì tự ẩn.
 *
 * Bản thật phải thay bằng kiểm duyệt thật (từ khoá server + mô hình phân loại + hàng đợi
 * người điều hành). Các hàm ở đây là hàm thuần nên backend có thể dùng lại đúng thuật toán.
 */

/** Văn bản có chứa từ bị cấm không (đã bỏ dấu) */
export function containsBannedWord(text: string, words: readonly string[] = MODERATION.bannedWords): boolean {
  const normalized = ` ${normalizeQuestion(text)} `;
  return words.some((word) => normalized.includes(` ${word} `));
}

/** Danh sách từ bị cấm khớp trong văn bản (để hiển thị lý do cụ thể) */
export function matchedBannedWords(text: string, words: readonly string[] = MODERATION.bannedWords): string[] {
  const normalized = ` ${normalizeQuestion(text)} `;
  return words.filter((word) => normalized.includes(` ${word} `));
}

/** Số bài đăng trong cửa sổ thời gian gần nhất (mặc định theo `FORUM.postIntervalMinutes`) */
export function countPostsInWindow(
  postedAt: ISODateString[],
  now: Date = new Date(),
  windowMinutes: number = FORUM.postIntervalMinutes,
): number {
  const from = now.getTime() - windowMinutes * 60_000;
  return postedAt.filter((value) => new Date(value).getTime() >= from).length;
}

export type PostRateLimitResult =
  | { allowed: true; waitMinutes: number }
  | { allowed: false; waitMinutes: number; reason: 'too-frequent' };

/** Kiểm tra có được đăng bài ngay không (chống spam) */
export function checkPostRateLimit(
  postedAt: ISODateString[],
  now: Date = new Date(),
  windowMinutes: number = FORUM.postIntervalMinutes,
): PostRateLimitResult {
  const sorted = [...postedAt].sort().reverse();
  const last = sorted[0];
  if (!last) return { allowed: true, waitMinutes: 0 };
  const elapsedMinutes = (now.getTime() - new Date(last).getTime()) / 60_000;
  if (elapsedMinutes >= windowMinutes) return { allowed: true, waitMinutes: 0 };
  return { allowed: false, waitMinutes: Math.ceil(windowMinutes - elapsedMinutes), reason: 'too-frequent' };
}

/** Kiểm tra nội dung vi phạm trước khi gửi lên */
export type ContentCheckResult = { ok: true } | { ok: false; reason: 'banned-word' | 'too-short' | 'too-long'; detail?: string };

export function checkContentAllowed(input: { title?: string; content: string; minChars?: number; maxChars?: number }): ContentCheckResult {
  const min = input.minChars ?? FORUM.minContentChars;
  const max = input.maxChars ?? FORUM.maxContentChars;
  if (input.content.trim().length < min) return { ok: false, reason: 'too-short', detail: `${min}` };
  if (input.content.length > max) return { ok: false, reason: 'too-long', detail: `${max}` };
  const matched = matchedBannedWords(`${input.title ?? ''} ${input.content}`);
  if (matched.length > 0) return { ok: false, reason: 'banned-word', detail: matched.join(', ') };
  return { ok: true };
}

/** Nội dung có đủ lượt báo cáo để tự ẩn không */
export function shouldAutoHide(reportCount: number, threshold: number = MODERATION.maxReportsBeforeHide): boolean {
  return reportCount >= threshold;
}

/** Tạo một bản ghi báo cáo vi phạm (đầu vào cho hàng đợi điều hành) */
export function buildReport(
  payload: ReportPayload,
  reporterId: ID,
  reporterName: string,
  targetTitle: string,
  now: ISODateString = new Date().toISOString(),
): ReportItem {
  return {
    id: `rpt_${Math.round(Date.now())}`,
    targetId: payload.targetId,
    targetType: payload.targetType,
    reason: payload.reason,
    description: payload.description,
    reporter: { id: reporterId, fullName: reporterName, role: 'student', reputation: 0, badges: 0 },
    targetTitle,
    createdAt: now,
    status: 'new',
  };
}

/** Nhãn hiển thị cho lý do báo cáo (khoá i18n) */
export function reportReasonLabelKey(reason: ReportPayload['reason']): string {
  return `forum.reportReasons.${reason}`;
}
