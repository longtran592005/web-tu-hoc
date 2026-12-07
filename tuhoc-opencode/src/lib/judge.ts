import { CODE_JUDGE } from './constants';
import type { SubmissionStatus, TestCaseStatus } from '@/types';

/**
 * Logic chấm bài **thuần** (mốc 5, mục 1) — không phụ thuộc DOM, Worker hay AI.
 *
 * Nhờ tách khỏi tầng thực thi, mọi quy tắc quan trọng (chuẩn hoá output, so sánh
 * kết quả SQL, gộp trạng thái, tính điểm theo trọng số, cooldown) đều có unit test
 * độc lập với Web Worker/sql.js.
 */

/* ============================ CHUẨN HOÁ OUTPUT ============================ */

/**
 * Chuẩn hoá output trước khi so sánh:
 * - đổi CRLF/CR thành LF,
 * - bỏ khoảng trắng cuối mỗi dòng,
 * - bỏ dòng trống ở đầu/cuối,
 * - bỏ khoảng trắng ở hai đầu toàn bộ chuỗi.
 *
 * Nhờ vậy `"3\r\n\r\n"` và `"3"` được coi là khớp nhau.
 */
export function normalizeOutput(text: string | null | undefined): string {
  if (text === null || text === undefined) return '';
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/\n+$/, '')
    .trim();
}

/** So khớp output của một test (đã chuẩn hoá) */
export function outputsMatch(actual: string | null | undefined, expected: string | null | undefined): boolean {
  return normalizeOutput(actual) === normalizeOutput(expected);
}

/* ============================ SO SÁNH KẾT QUẢ SQL ============================ */

/**
 * Một "hàng" kết quả SQL biểu diễn bằng văn bản.
 * Quy ước: mỗi hàng một dòng, các cột ngăn bởi `|` (hoặc tab), ô trống = chuỗi rỗng.
 */
export function parseSqlRows(text: string | null | undefined): string[][] {
  const normalized = normalizeOutput(text);
  if (normalized === '') return [];
  return normalized.split('\n').map((line) =>
    line
      .split(/\s*\|\s*|\t/)
      .map((cell) => cell.trim()),
  );
}

function rowKey(row: string[]): string {
  return row.map((cell) => cell.trim()).join('\u0001');
}

/**
 * So sánh tập kết quả SQL.
 *
 * - `ignoreOrder = true`: so sánh như multiset (bỏ qua thứ tự hàng).
 * - `ignoreOrder = false`: so sánh đúng thứ tự hàng.
 *
 * Số hàng và số cột phải khớp; giá trị ô so sánh sau khi trim.
 */
export function compareSqlResult(
  actual: string | null | undefined,
  expected: string | null | undefined,
  ignoreOrder = false,
): boolean {
  const actualRows = parseSqlRows(actual);
  const expectedRows = parseSqlRows(expected);

  if (actualRows.length !== expectedRows.length) return false;
  if (actualRows.some((row, index) => row.length !== expectedRows[index]!.length)) return false;

  if (!ignoreOrder) {
    return actualRows.every((row, index) => rowKey(row) === rowKey(expectedRows[index]!));
  }

  const counts = new Map<string, number>();
  expectedRows.forEach((row) => {
    const key = rowKey(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return actualRows.every((row) => {
    const key = rowKey(row);
    const remaining = counts.get(key) ?? 0;
    if (remaining <= 0) return false;
    counts.set(key, remaining - 1);
    return true;
  });
}

/* ============================ GỘP TRẠNG THÁI ============================ */

/**
 * Thứ tự ưu tiên khi gộp trạng thái (số càng cao càng "nặng", được ưu tiên báo).
 * Khớp với đặc tả: `compile_error > runtime_error > time_limit > wrong_answer > accepted`.
 */
const STATUS_PRIORITY: Record<TestCaseStatus, number> = {
  skipped: 0,
  passed: 0,
  wrong_answer: 1,
  time_limit: 2,
  memory_limit: 3,
  runtime_error: 4,
  compile_error: 5,
};

export function testCaseStatusPriority(status: TestCaseStatus): number {
  return STATUS_PRIORITY[status];
}

/** Ánh xạ một trạng thái test sang trạng thái tổng hợp tương ứng */
export function submissionStatusOf(status: TestCaseStatus): SubmissionStatus {
  switch (status) {
    case 'passed':
    case 'skipped':
      return 'accepted';
    case 'wrong_answer':
      return 'wrong_answer';
    case 'time_limit':
      return 'time_limit';
    case 'memory_limit':
      return 'memory_limit';
    case 'runtime_error':
      return 'runtime_error';
    case 'compile_error':
      return 'compile_error';
  }
}

/**
 * Gộp trạng thái của tất cả test thành trạng thái cuối của lần chạy.
 *
 * - Không có test nào (hoặc tất cả `skipped`) ⇒ `accepted`.
 * - Có ít nhất một test không đạt ⇒ lấy trạng thái "nặng" nhất.
 */
export function aggregateStatus(statuses: TestCaseStatus[]): SubmissionStatus {
  if (statuses.length === 0) return 'accepted';
  const considered = statuses.filter((status) => status !== 'skipped');
  if (considered.length === 0) return 'accepted';
  if (considered.every((status) => status === 'passed')) return 'accepted';

  let worst: TestCaseStatus = 'passed';
  considered.forEach((status) => {
    if (STATUS_PRIORITY[status] > STATUS_PRIORITY[worst]) worst = status;
  });
  return submissionStatusOf(worst);
}

/* ============================ TÍNH ĐIỂM ============================ */

export interface WeightedTestResult {
  status: TestCaseStatus;
  weight: number;
  earnedWeight: number;
}

export interface ScoreSummary {
  score: number;
  maxScore: number;
  passedCount: number;
  totalCount: number;
}

/**
 * Tính điểm theo **trọng số** của từng test.
 *
 * - `maxScore` = tổng trọng số của tất cả test.
 * - `score` = tổng `earnedWeight` của các test (đã tính ở tầng chấm).
 * - Test ẩn được tính điểm bình thường dù không hiển thị dữ liệu.
 */
export function scoreFromResults(results: WeightedTestResult[]): ScoreSummary {
  const maxScore = results.reduce((sum, result) => sum + Math.max(0, result.weight), 0);
  const score = results.reduce((sum, result) => sum + Math.max(0, result.earnedWeight), 0);
  return {
    score: Math.round(score * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
    passedCount: results.filter((result) => result.status === 'passed').length,
    totalCount: results.length,
  };
}

/* ============================ ÁNH XẠ JUDGE0 ============================ */

/**
 * Ánh xạ trạng thái nội bộ ⇄ Judge0 (giữ nguyên ở tầng dữ liệu để đổi backend
 * không phải sửa giao diện). Ghi rõ trong `docs/API_CONTRACT.md`.
 */
export const JUDGE0_STATUS_MAP: Record<SubmissionStatus, number> = {
  pending: 1, // In Queue
  accepted: 3, // Accepted
  wrong_answer: 4, // Wrong Answer
  time_limit: 5, // Time Limit Exceeded
  compile_error: 6, // Compilation Error
  runtime_error: 11, // Runtime Error (NZEC)
  memory_limit: 14, // Memory Limit Exceeded
};

export function judge0StatusToSubmissionStatus(id: number): SubmissionStatus {
  const found = (Object.entries(JUDGE0_STATUS_MAP) as Array<[SubmissionStatus, number]>).find(
    ([, value]) => value === id,
  );
  return found ? found[0] : 'runtime_error';
}

/** Trạng thái "đang chờ/xếp hàng" để dựng hàng đợi pending → running → done */
export function isPendingStatus(status: SubmissionStatus): boolean {
  return status === 'pending';
}

/* ============================ BẢO VỆ & COOLDOWN ============================ */

export interface CodeSizeCheck {
  ok: boolean;
  /** Thông báo lỗi (đã là khoá i18n) khi vượt giới hạn */
  reason?: 'too-large' | 'too-many-lines' | 'empty';
}

/** Kiểm tra kích thước mã nguồn trước khi chấm */
export function checkCodeSize(code: string): CodeSizeCheck {
  if (!code.trim()) return { ok: false, reason: 'empty' };
  if (code.length > CODE_JUDGE.maxCodeChars) return { ok: false, reason: 'too-large' };
  if (code.split('\n').length > CODE_JUDGE.maxCodeLines) return { ok: false, reason: 'too-many-lines' };
  return { ok: true };
}

/** Cắt gọn output hiển thị (giữ phần đầu, thêm ghi chú) */
export function truncateOutput(text: string | null | undefined, max: number = CODE_JUDGE.maxOutputChars): string {
  if (!text) return '';
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n… (đã cắt bớt ${text.length - max} ký tự)`;
}

/**
 * Số mili giây còn lại phải chờ trước khi được nộp tiếp.
 * Trả về 0 nếu được nộp ngay.
 */
export function cooldownRemainingMs(
  lastSubmittedAt: string | null | undefined,
  now: Date = new Date(),
  cooldownSeconds: number = CODE_JUDGE.submitCooldownSeconds,
): number {
  if (!lastSubmittedAt) return 0;
  const elapsed = now.getTime() - new Date(lastSubmittedAt).getTime();
  const remaining = cooldownSeconds * 1_000 - elapsed;
  return remaining > 0 ? remaining : 0;
}

/** Nhãn khoá i18n cho một trạng thái nộp bài */
export function submissionStatusKey(status: SubmissionStatus): string {
  return `status.${status}`;
}

/** Nhãn khoá i18n cho trạng thái một test */
export function testCaseStatusKey(status: TestCaseStatus): string {
  return `testStatus.${status}`;
}
