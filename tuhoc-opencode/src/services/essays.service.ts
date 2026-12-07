import { env } from '@/lib/env';
import type {
  Essay,
  EssayAttachment,
  EssayAiFeedback,
  EssayFilters,
  EssayListItem,
  EssayPrecheckResult,
  EssayReviewItem,
  EssaySubmission,
  GradeEssayPayload,
  ID,
  RequestEssayFeedbackPayload,
  SaveEssayDraftPayload,
  SubmitEssayPayload,
  CreateEssayAssignmentPayload,
  UpdateEssayRubricPayload,
} from '@/types';
import { http } from './http-client';
import { mockEssaysService } from './mock/essays.mock';

/**
 * **Bài tự luận / báo cáo** (mốc 5, mục 5).
 *
 * Hai tầng chấm và nguyên tắc chi phí:
 *  1. **Tự kiểm tra miễn phí** (`precheck`) — độ dài, bố cục, từ khoá, trích dẫn. Thuần,
 *     KHÔNG gọi AI, KHÔNG trừ lượt (`lib/essay-precheck.ts`).
 *  2. **Phản hồi AI theo rubric** (`requestAiFeedback`) — TỐN 1 LƯỢT AI thật; kết quả
 *     luôn được dán nhãn "Điểm tham khảo do AI" và **không** phải điểm chính thức.
 *
 * Điểm chính thức do giảng viên chốt qua `grade` và không bị ghi đè khi sinh viên
 * nộp lại, trừ khi giảng viên mở lại (`reopened`).
 */

/** Bản nháp bài tự luận (giữ qua F5) */
export interface EssayDraftResult {
  assignmentId: ID;
  content: string;
  attachmentIds: ID[];
  wordCount: number;
  updatedAt: string;
}

export interface EssayService {
  listAssignments(filters?: EssayFilters): Promise<EssayListItem[]>;
  getAssignment(assignmentId: ID): Promise<Essay | null>;

  /** Bài nộp mới nhất của người dùng hiện tại cho một đề */
  getMySubmission(assignmentId: ID): Promise<EssaySubmission | null>;
  /** Toàn bộ phiên bản đã nộp của người dùng hiện tại cho một đề */
  listMySubmissions(assignmentId: ID): Promise<EssaySubmission[]>;
  getSubmission(submissionId: ID): Promise<EssaySubmission | null>;

  getDraft(assignmentId: ID): Promise<EssayDraftResult | null>;
  saveDraft(payload: SaveEssayDraftPayload): Promise<EssayDraftResult>;
  clearDraft(assignmentId: ID): Promise<void>;

  /** Tải tệp đính kèm (mô phỏng: chỉ ghi nhận tên/kích thước/URL tạm) */
  uploadAttachment(assignmentId: ID, file: { name: string; sizeKb: number }): Promise<EssayAttachment>;
  listAttachments(attachmentIds: ID[]): Promise<EssayAttachment[]>;

  /** Tự kiểm tra MIỄN PHÍ (không gọi AI, không trừ lượt) */
  precheck(assignmentId: ID, content: string): Promise<EssayPrecheckResult>;
  /** Nộp bài (kèm tuỳ chọn yêu cầu phản hồi AI — tốn 1 lượt) */
  submit(payload: SubmitEssayPayload): Promise<EssaySubmission>;
  /** Phản hồi AI theo rubric — TỐN 1 LƯỢT AI */
  requestAiFeedback(payload: RequestEssayFeedbackPayload): Promise<EssayAiFeedback>;

  /** Hàng đợi duyệt dành cho giảng viên / quản trị */
  listReviewQueue(): Promise<EssayReviewItem[]>;
  /** Chốt điểm chính thức (giảng viên) */
  grade(payload: GradeEssayPayload): Promise<EssaySubmission>;
  /** Mở lại lượt nộp bài tự luận cho sinh viên (giảng viên) */
  reopenSubmission(submissionId: ID): Promise<EssaySubmission>;
  /** Mốc 7b.1: tạo đề bài tự luận mới (đề + rubric + hạn nộp + giới hạn nộp lại) */
  createAssignment(payload: CreateEssayAssignmentPayload): Promise<Essay>;
  /** Mốc 7c.0: sửa bộ tiêu chí rubric (trọng số tổng bắt buộc 100%) */
  updateRubric(payload: UpdateEssayRubricPayload): Promise<Essay>;
}

export const httpEssaysService: EssayService = {
      listAssignments: (filters) => http.get<EssayListItem[]>('/essays', { query: { ...filters } }),
      getAssignment: (assignmentId) => http.get<Essay | null>(`/essays/${assignmentId}`),

      getMySubmission: (assignmentId) => http.get<EssaySubmission | null>(`/essays/${assignmentId}/my-submission`),
      listMySubmissions: (assignmentId) => http.get<EssaySubmission[]>(`/essays/${assignmentId}/submissions`),
      getSubmission: (submissionId) => http.get<EssaySubmission | null>(`/essays/submissions/${submissionId}`),

      getDraft: (assignmentId) => http.get<EssayDraftResult | null>(`/essays/${assignmentId}/draft`),
      saveDraft: (payload) => http.put<EssayDraftResult>(`/essays/${payload.assignmentId}/draft`, payload),
      clearDraft: (assignmentId) => http.delete<void>(`/essays/${assignmentId}/draft`),

      uploadAttachment: (assignmentId, file) =>
        http.post<EssayAttachment>(`/essays/${assignmentId}/attachments`, file),
      listAttachments: (attachmentIds) => http.post<EssayAttachment[]>('/essays/attachments/lookup', { attachmentIds }),

      precheck: (assignmentId, content) => http.post<EssayPrecheckResult>(`/essays/${assignmentId}/precheck`, { content }),
      submit: (payload) => http.post<EssaySubmission>(`/essays/${payload.assignmentId}/submit`, payload),
      requestAiFeedback: (payload) => http.post<EssayAiFeedback>(`/essays/submissions/${payload.submissionId}/ai-feedback`, payload),

      listReviewQueue: () => http.get<EssayReviewItem[]>('/essays/review-queue'),
      grade: (payload) => http.post<EssaySubmission>(`/essays/submissions/${payload.submissionId}/grade`, payload),
      reopenSubmission: (submissionId) => http.post<EssaySubmission>(`/essays/submissions/${submissionId}/reopen`),
  createAssignment: (payload) => http.post<Essay>('/essays/assignments', payload),
      updateRubric: (payload) => http.put<Essay>(`/essays/assignments/${payload.assignmentId}/rubric`, payload),
    };

export const essaysService: EssayService = env.useMock ? mockEssaysService : httpEssaysService;

export { mockEssaysService };
