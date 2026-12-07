import { env } from '@/lib/env';
import { http } from './http-client';
import { mockPlacementService } from './mock/placement.mock';
import type {
  ID,
  PlacementResult,
  PlacementTest,
  PlacementTestSession,
  QuizAnswer,
  QuizQuestion,
} from '@/types';

/**
 * **Bài kiểm tra đầu vào (thích ứng)** (mốc 4, mục 3).
 *
 * Chọn câu hỏi kế tiếp là **logic thuần** trong `lib/placement.ts` (có unit test):
 * bắt đầu ở mức trung bình, đúng ⇒ khó hơn, sai ⇒ dễ hơn, và luôn ưu tiên chủ đề
 * chưa được hỏi để bảo đảm phủ hết chủ đề của môn. Toàn bộ miễn phí, không gọi AI.
 *
 * Kết quả được lưu lại để dùng cho: lộ trình cá nhân hoá (mục 4), sơ đồ kiến thức
 * (mục 5), cố vấn nghề nghiệp (mục 6) và bảng điều khiển giảng viên (mốc 7).
 */
export interface PlacementSubmitResult {
  result: PlacementResult;
  /** Số lượt AI đã tiết kiệm vì chấm bằng luật (luôn là 1 nhãn minh hoạ cho UI) */
  generatedBy: 'rules';
}

export interface PlacementService {
  listTests(): Promise<PlacementTest[]>;
  getTest(testId: ID): Promise<PlacementTest>;
  /** Bắt đầu hoặc **làm tiếp** bài kiểm tra (bản nháp được lưu tự động) */
  startTest(payload: { testId: ID }): Promise<PlacementTestSession>;
  /** Câu hỏi thích ứng kế tiếp (null = đã phủ hết hoặc đạt số câu tối đa) */
  nextQuestion(payload: { attemptId: ID; answers: QuizAnswer[] }): Promise<QuizQuestion | null>;
  /** Lưu tiến độ để F5/thoát ra vẫn làm tiếp được */
  saveProgress(payload: { attemptId: ID; answers: QuizAnswer[]; remainingSeconds: number }): Promise<void>;
  submit(payload: { attemptId: ID; answers: QuizAnswer[]; durationSeconds: number }): Promise<PlacementSubmitResult>;
  getResult(testId: ID): Promise<PlacementResult | null>;
  listResults(): Promise<PlacementResult[]>;
}

export const httpPlacementService: PlacementService = {
      listTests: () => http.get<PlacementTest[]>('/placement/tests'),
      getTest: (testId) => http.get<PlacementTest>(`/placement/tests/${testId}`),
      startTest: (payload) => http.post<PlacementTestSession>(`/placement/tests/${payload.testId}/start`),
      nextQuestion: ({ attemptId, answers }) =>
        http.post<QuizQuestion | null>(`/placement/attempts/${attemptId}/next`, { answers }),
      saveProgress: ({ attemptId, answers, remainingSeconds }) =>
        http.put<void>(`/placement/attempts/${attemptId}/progress`, { answers, remainingSeconds }),
      submit: ({ attemptId, answers, durationSeconds }) =>
        http.post<PlacementSubmitResult>(`/placement/attempts/${attemptId}/submit`, { answers, durationSeconds }),
      getResult: (testId) => http.get<PlacementResult | null>(`/placement/tests/${testId}/result`),
      listResults: () => http.get<PlacementResult[]>('/placement/results'),
    };

export const placementService: PlacementService = env.useMock ? mockPlacementService : httpPlacementService;

export { mockPlacementService };
