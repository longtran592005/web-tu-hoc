import type { CodeLanguage, JudgeRequest, JudgeResult } from '@/types';

/**
 * **Tầng chấm bài trừu tượng** (mốc 5, mục 1).
 *
 * Mọi thành phần gọi chấm bài trong ứng dụng chỉ biết tới `JudgeProvider`. Nhờ vậy
 * có thể thay `MockJudgeProvider` (chạy trong trình duyệt) bằng một provider gọi
 * sandbox thật (Judge0/Docker) mà không phải sửa giao diện.
 *
 * Ánh xạ sang Judge0 được ghi trong `docs/API_CONTRACT.md`: mỗi trường của
 * `JudgeRequest`/`JudgeResult` tương ứng với request/response của Judge0.
 */
export interface JudgeProvider {
  /** `mock` = chấm tại trình duyệt; `http` = gọi backend/sandbox */
  readonly kind: 'mock' | 'http';
  /** Chạy thử (không chấm điểm, có thể kèm input tự nhập) */
  run(request: JudgeRequest): Promise<JudgeResult>;
  /** Chấm toàn bộ test case của bài */
  submit(request: JudgeRequest): Promise<JudgeResult>;
}

/** Test case nội bộ mà tầng chấm cần (bao gồm cả test ẩn) */
export interface JudgeTestCase {
  id: string;
  index: number;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weight: number;
  timeLimitMs: number;
  memoryLimitMb: number;
  ignoreOrder?: boolean;
  sqlSetup?: string;
  explanation?: string;
}

/** Bài học mà tầng chấm cần (giữ cả test ẩn + lời giải — KHÔNG trả ra UI) */
export interface JudgeProblem {
  id: string;
  title: string;
  language: CodeLanguage;
  judgeKind: 'worker' | 'sql' | 'simulated';
  sqlSetup?: string;
  starterCode?: string;
  solutionCode?: string;
  requiredFunctions?: string[];
  requiredKeywords?: string[];
  forbiddenKeywords?: string[];
  testCases: JudgeTestCase[];
}

/** Tra bài theo id — do tầng mock cung cấp từ dữ liệu mẫu */
export type JudgeProblemLookup = (problemId: string) => JudgeProblem | undefined;
