import { env } from '@/lib/env';
import { http } from './http-client';
import { mockSurveyService, resetSusDemoData } from './mock/survey.mock';
import type { SusSummary, SusSubmission } from '@/types';

/**
 * Hợp đồng REST của module **khảo sát khả năng sử dụng (SUS)** — mốc 7a.
 * Mọi vai trò đều được nộp khảo sát của chính mình; số liệu tổng hợp theo trường
 * là quyền admin (`survey:manage-sus`).
 */
export interface SurveyService {
  /** Nộp (hoặc cập nhật) bảng đáp án SUS gồm 10 mục 1..5 */
  submitSus(payload: { responses: number[]; comment?: string }): Promise<SusSubmission>;
  /** Bảng đáp án SUS của tài khoản hiện tại (null nếu chưa nộp) */
  getMySus(): Promise<SusSubmission | null>;
  /** Tổng hợp SUS toàn trường (chỉ admin) */
  getInstitutionSusSummary(): Promise<SusSummary>;
}

export const httpSurveyService: SurveyService = {
  submitSus: (payload) => http.post<SusSubmission>('/surveys/sus', payload),
  getMySus: () => http.get<SusSubmission | null>('/surveys/sus/me'),
  getInstitutionSusSummary: () => http.get<SusSummary>('/surveys/sus/summary'),
};

export const surveyService: SurveyService = env.useMock
  ? mockSurveyService
  : httpSurveyService;

export { resetSusDemoData };

export { mockSurveyService };
