import { env } from '@/lib/env';
import { http } from './http-client';
import { mockQuizService } from './mock/quiz.mock';
import type {
  DifficultyLevel,
  ID,
  QuestionBank,
  QuestionBankDetail,
  QuestionQualityStat,
  Quiz,
  QuizDraft,
  QuizHistoryItem,
  QuizQuestion,
  QuizResult,
  QuizSession,
  StartQuizSessionPayload,
  SubmitQuizPayload,
} from '@/types';

/**
 * **Luyện tập và kiểm tra trắc nghiệm** (mốc 4, mục 2).
 *
 * - Bể câu hỏi mẫu có **sẵn giải thích** ⇒ xem lại đáp án KHÔNG gọi AI.
 * - Chấm điểm bằng `lib/quiz-scoring.ts` (hàm thuần, có unit test).
 * - Trộn câu hỏi/đáp án theo `seed` cố định nên **tái lập được** đúng đề của một
 *   lượt làm — quan trọng khi làm tiếp sau F5.
 * - Câu sai có thể "Thêm vào flashcard" hoặc "Đưa vào danh sách ôn lại"; điểm của
 *   lượt làm được dùng để cập nhật mức thành thạo (mục 5).
 */

export interface QuizBankFilters {
  courseId?: ID | 'all';
  chapterId?: ID | 'all';
  search?: string;
  conceptId?: ID;
}

export interface QuizStartPracticeInput {
  bankId: ID;
  chapterId?: ID | 'all';
  conceptId?: ID;
  questionCount: number;
  difficulty: DifficultyLevel | 'mixed';
  /** Hiện đáp án ngay sau mỗi câu (chế độ luyện tập) */
  showAnswerImmediately?: boolean;
  /** Chọn lại thứ tự ngẫu nhiên nhưng tất định */
  seed?: number;
}

export interface AddWrongToFlashcardsResult {
  deckId: ID;
  deckName: string;
  created: number;
  skipped: number;
}

export interface QuizService {
  listBanks(filters?: QuizBankFilters): Promise<QuestionBank[]>;
  getBank(bankId: ID): Promise<QuestionBankDetail>;
  /** Đề thi thử theo môn (chế độ thi có đồng hồ) */
  listExams(filters?: { courseId?: ID | 'all' }): Promise<Quiz[]>;
  getExam(examId: ID): Promise<Quiz>;

  startSession(payload: StartQuizSessionPayload): Promise<QuizSession>;
  startPractice(input: QuizStartPracticeInput): Promise<QuizSession>;
  getSession(attemptId: ID): Promise<QuizSession | null>;

  saveDraft(draft: QuizDraft): Promise<void>;
  getDraft(attemptId: ID): Promise<QuizDraft | null>;
  clearDraft(attemptId: ID): Promise<void>;

  submitAttempt(payload: SubmitQuizPayload): Promise<QuizResult>;
  getResult(attemptId: ID): Promise<QuizResult | null>;
  listHistory(limit?: number): Promise<QuizHistoryItem[]>;
  abandonAttempt(attemptId: ID): Promise<void>;

  /** Câu sai → tạo thẻ ghi nhớ (miễn phí) */
  addWrongToFlashcards(attemptId: ID, questionIds: ID[]): Promise<AddWrongToFlashcardsResult>;
  /** Câu sai → danh sách ôn lại cá nhân (miễn phí) */
  addToReviewList(questionIds: ID[]): Promise<ID[]>;
  removeFromReviewList(questionIds: ID[]): Promise<ID[]>;
  getReviewList(): Promise<QuizQuestion[]>;
  /** Tạo câu hỏi mới bằng tay hoặc qua import */
  createQuestion?(payload: Partial<QuizQuestion>): Promise<QuizQuestion>;
  /** Hàng đợi duyệt câu hỏi AI sinh sẵn */
  listAiGeneratedQuestions?(): Promise<QuizQuestion[]>;
  /** Duyệt hoặc từ chối câu AI sinh */
  reviewAiQuestion?(questionId: ID, approved: boolean): Promise<void>;
  /** Xóa ngân hàng câu hỏi */
  removeBank?(bankId: ID): Promise<void>;
  /** Mốc 7b.1: thống kê tỉ lệ đúng từng câu — phát hiện câu hỏi tệ */
  getQuestionQualityStats?(courseId?: ID): Promise<{ items: QuestionQualityStat[]; simulatedNote: string }>;
}

export const httpQuizService: QuizService = {
      listBanks: (filters) => http.get<QuestionBank[]>('/quiz/banks', { query: { ...filters } }),
      getBank: (bankId) => http.get<QuestionBankDetail>(`/quiz/banks/${bankId}`),
      listExams: (filters) => http.get<Quiz[]>('/quiz/exams', { query: { ...filters } }),
      getExam: (examId) => http.get<Quiz>(`/quiz/exams/${examId}`),

      startSession: (payload) => http.post<QuizSession>('/quiz/sessions', payload),
      startPractice: (input) => http.post<QuizSession>('/quiz/practice', input),
      getSession: (attemptId) => http.get<QuizSession | null>(`/quiz/sessions/${attemptId}`),

      saveDraft: (draft) => http.put<void>(`/quiz/drafts/${draft.attemptId}`, draft),
      getDraft: (attemptId) => http.get<QuizDraft | null>(`/quiz/drafts/${attemptId}`),
      clearDraft: (attemptId) => http.delete<void>(`/quiz/drafts/${attemptId}`),

      submitAttempt: (payload) => http.post<QuizResult>(`/quiz/attempts/${payload.attemptId}/submit`, payload),
      getResult: (attemptId) => http.get<QuizResult | null>(`/quiz/attempts/${attemptId}/result`),
      listHistory: (limit = 20) => http.get<QuizHistoryItem[]>('/quiz/history', { query: { limit } }),
      abandonAttempt: (attemptId) => http.post<void>(`/quiz/attempts/${attemptId}/abandon`),

      addWrongToFlashcards: (attemptId, questionIds) =>
        http.post<AddWrongToFlashcardsResult>(`/quiz/attempts/${attemptId}/to-flashcards`, { questionIds }),
      addToReviewList: (questionIds) => http.post<ID[]>('/quiz/review-list', { questionIds }),
      removeFromReviewList: (questionIds) => http.post<ID[]>('/quiz/review-list/remove', { questionIds }),
      getReviewList: () => http.get<QuizQuestion[]>('/quiz/review-list'),
      getQuestionQualityStats: (courseId) =>
        http.get<{ items: QuestionQualityStat[]; simulatedNote: string }>('/quiz/quality-stats', { query: { courseId } }),

      createQuestion: (payload) => http.post<QuizQuestion>('/quiz/questions', payload),
      listAiGeneratedQuestions: () => http.get<QuizQuestion[]>('/quiz/questions/ai-generated'),
      reviewAiQuestion: (questionId, approved) =>
        http.post<void>(`/quiz/questions/${questionId}/review`, { approved }),
      removeBank: (bankId) => http.delete<void>(`/quiz/banks/${bankId}`),
    };

export const quizService: QuizService = env.useMock ? mockQuizService : httpQuizService;

export { mockQuizService };
