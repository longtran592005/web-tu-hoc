import { env } from '@/lib/env';
import { http } from './http-client';
import { mockFlashcardsService } from './mock/flashcards.mock';
import type {
  AcceptAiFlashcardsPayload,
  AcceptAiFlashcardsResult,
  AiFlashcardBatch,
  CreateDeckPayload,
  CreateFlashcardPayload,
  DeckStats,
  DueFlashcardSummary,
  Flashcard,
  FlashcardDeck,
  FlashcardDeckDetail,
  FlashcardFilters,
  FlashcardOverview,
  FlashcardPreferences,
  FlashcardReview,
  GenerateFlashcardsPayload,
  ID,
  ImportFlashcardsPayload,
  ImportFlashcardsResult,
  ReviewCardPayload,
  ReviewQueueItem,
  ReviewSessionState,
  ReviewSessionSummaryPayload,
  StartReviewSessionPayload,
  UpdateDeckPayload,
  UpdateFlashcardPayload,
} from '@/types';

/**
 * **Flashcard + ôn tập theo lịch SM-2** (mốc 4, mục 1).
 *
 * Thuật toán khoảng cách ôn nằm ở `lib/sm2.ts` (hàm thuần, có unit test); service
 * chỉ đọc/ghi dữ liệu và ghép bằng chứng cho mức thành thạo.
 *
 * Lưu ý về tốn lượt AI: chỉ `generateFromDocument` mới tốn 1 lượt AI (nút có
 * biểu tượng ⚡ và nhãn "Tốn 1 lượt AI"). Xem kho thẻ AI sinh sẵn, duyệt thẻ,
 * ôn thẻ, nhập/xuất CSV đều **miễn phí**.
 */

export interface ReviewCardResult {
  review: FlashcardReview;
  card: Flashcard;
  /** Hàng đợi còn lại sau khi chấm */
  remaining: ReviewQueueItem[];
  /** Số thẻ đã chấm trong phiên */
  reviewedCount: number;
  deck: FlashcardDeck;
}

export interface GenerateFlashcardsResult {
  billed: boolean;
  /** Nhãn nguồn theo quy ước mốc 3 (ví dụ "Từ tài liệu (model nhỏ)") */
  origin: string;
  cached: boolean;
  quotaRemaining: number;
  batch: AiFlashcardBatch;
}

export interface FlashcardsService {
  /** Tổng quan cho trang `/flashcards` (bộ thẻ, số tới hạn, lịch ôn 14 ngày, kho AI) */
  getOverview(filters?: FlashcardFilters): Promise<FlashcardOverview>;
  listDecks(filters?: FlashcardFilters): Promise<FlashcardDeck[]>;
  getDeck(deckId: ID): Promise<FlashcardDeckDetail>;
  createDeck(payload: CreateDeckPayload): Promise<FlashcardDeck>;
  updateDeck(deckId: ID, payload: UpdateDeckPayload): Promise<FlashcardDeck>;
  deleteDeck(deckId: ID): Promise<void>;

  listCards(deckId: ID, search?: string): Promise<Flashcard[]>;
  /** Tìm thẻ trên toàn bộ bộ thẻ (dùng cho bảng tìm kiếm nhanh Ctrl+K) */
  searchCards(query: string, limit?: number): Promise<Flashcard[]>;
  createCard(payload: CreateFlashcardPayload): Promise<Flashcard>;
  updateCard(cardId: ID, payload: UpdateFlashcardPayload): Promise<Flashcard>;
  deleteCard(cardId: ID): Promise<void>;

  getDeckStats(deckId: ID): Promise<DeckStats>;
  /** Số thẻ tới hạn theo bộ thẻ (Dashboard + chip trên Topbar) */
  getDueSummary(): Promise<DueFlashcardSummary>;

  startSession(payload: StartReviewSessionPayload): Promise<ReviewSessionState>;
  getSession(sessionId: ID): Promise<ReviewSessionState>;
  reviewCard(payload: ReviewCardPayload): Promise<ReviewCardResult>;
  /** Hoàn tác lần chấm gần nhất trong phiên */
  undoLastReview(sessionId: ID): Promise<ReviewSessionState>;
  finishSession(payload: ReviewSessionSummaryPayload): Promise<{
    session: ReviewSessionState;
    summary: {
      sessionId: ID;
      totalCards: number;
      reviewedCards: number;
      correctRate: number;
      durationSeconds: number;
      nextDueDate: string | null;
      masteredToday: number;
      deckProgressPercent: number;
    };
  }>;

  importCsv(payload: ImportFlashcardsPayload): Promise<ImportFlashcardsResult>;
  exportCsv(deckId: ID): Promise<string>;

  /** Kho thẻ AI đã sinh sẵn (miễn phí khi xem/duyệt) */
  listAiBatches(documentId?: ID): Promise<AiFlashcardBatch[]>;
  acceptAiCards(payload: AcceptAiFlashcardsPayload): Promise<AcceptAiFlashcardsResult>;
  /** Sinh mới bằng AI cho tài liệu chưa có thẻ — tốn 1 lượt AI */
  generateFromDocument(payload: GenerateFlashcardsPayload): Promise<GenerateFlashcardsResult>;

  getPreferences(): Promise<FlashcardPreferences>;
  updatePreferences(preferences: Partial<FlashcardPreferences>): Promise<FlashcardPreferences>;
}

export const httpFlashcardsService: FlashcardsService = {
      getOverview: (filters) => http.get<FlashcardOverview>('/flashcards/overview', { query: { ...filters } }),
      listDecks: (filters) => http.get<FlashcardDeck[]>('/flashcards/decks', { query: { ...filters } }),
      getDeck: (deckId) => http.get<FlashcardDeckDetail>(`/flashcards/decks/${deckId}`),
      createDeck: (payload) => http.post<FlashcardDeck>('/flashcards/decks', payload),
      updateDeck: (deckId, payload) => http.patch<FlashcardDeck>(`/flashcards/decks/${deckId}`, payload),
      deleteDeck: (deckId) => http.delete<void>(`/flashcards/decks/${deckId}`),

      listCards: (deckId, search) => http.get<Flashcard[]>(`/flashcards/decks/${deckId}/cards`, { query: { search } }),
      searchCards: (query, limit) => http.get<Flashcard[]>('/flashcards/cards', { query: { q: query, limit } }),
      createCard: (payload) => http.post<Flashcard>(`/flashcards/decks/${payload.deckId}/cards`, payload),
      updateCard: (cardId, payload) => http.patch<Flashcard>(`/flashcards/cards/${cardId}`, payload),
      deleteCard: (cardId) => http.delete<void>(`/flashcards/cards/${cardId}`),

      getDeckStats: (deckId) => http.get<DeckStats>(`/flashcards/decks/${deckId}/stats`),
      getDueSummary: () => http.get<DueFlashcardSummary>('/flashcards/due-summary'),

      startSession: (payload) => http.post<ReviewSessionState>('/flashcards/sessions', payload),
      getSession: (sessionId) => http.get<ReviewSessionState>(`/flashcards/sessions/${sessionId}`),
      reviewCard: (payload) => http.post<ReviewCardResult>('/flashcards/reviews', payload),
      undoLastReview: (sessionId) => http.post<ReviewSessionState>(`/flashcards/sessions/${sessionId}/undo`),
      finishSession: (payload) =>
        http.post<{ session: ReviewSessionState; summary: ReviewSessionStateSummary }>(
          `/flashcards/sessions/${payload.sessionId}/finish`,
          payload,
        ),

      importCsv: (payload) => http.post<ImportFlashcardsResult>(`/flashcards/decks/${payload.deckId}/import`, payload),
      exportCsv: (deckId) => http.get<string>(`/flashcards/decks/${deckId}/export`),

      listAiBatches: (documentId) => http.get<AiFlashcardBatch[]>('/flashcards/ai-batches', { query: { documentId } }),
      acceptAiCards: (payload) => http.post<AcceptAiFlashcardsResult>('/flashcards/ai-batches/accept', payload),
      generateFromDocument: (payload) => http.post<GenerateFlashcardsResult>('/flashcards/ai-batches/generate', payload),

      getPreferences: () => http.get<FlashcardPreferences>('/flashcards/preferences'),
      updatePreferences: (preferences) => http.patch<FlashcardPreferences>('/flashcards/preferences', preferences),
    };

export const flashcardsService: FlashcardsService = env.useMock ? mockFlashcardsService : httpFlashcardsService;

/** Tóm tắt phiên ôn trả về cho giao diện */
export interface ReviewSessionStateSummary {
  sessionId: ID;
  totalCards: number;
  reviewedCards: number;
  correctRate: number;
  durationSeconds: number;
  nextDueDate: string | null;
  masteredToday: number;
  deckProgressPercent: number;
}

export { mockFlashcardsService };
