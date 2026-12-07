import { http } from '@/services/http-client';
import type { JudgeRequest, JudgeResult } from '@/types';
import type { JudgeProvider } from './types';

/**
 * Provider chấm bài **thật** (mốc 5, mục 1).
 *
 * Ở chế độ `NEXT_PUBLIC_USE_MOCK=false`, hai endpoint `/judge/run` và `/judge/submit`
 * chuyển tiếp tới sandbox phía server (Judge0/Docker). Mã người dùng KHÔNG bao giờ
 * chạy trên trình duyệt ở chế độ này, và test ẩn/ lời giải không rời khỏi server.
 */
export function createHttpJudgeProvider(): JudgeProvider {
  return {
    kind: 'http',
    run: (request: JudgeRequest) =>
      http.post<JudgeResult>('/code/run', {
        problemId: request.problemId,
        language: request.language,
        code: request.code,
        customInput: request.customInput,
        useSamples: request.useSamples,
      }),
    submit: (request: JudgeRequest) =>
      http.post<JudgeResult>('/code/submit', {
        problemId: request.problemId,
        language: request.language,
        code: request.code,
      }),
  };
}
