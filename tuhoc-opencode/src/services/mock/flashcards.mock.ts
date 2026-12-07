import Papa from 'papaparse';
import { FLASHCARD_IMPORT } from '@/lib/constants';
import {
  applyReview,
  describeInterval,
  initialSm2State,
  isDue,
  isMasteredCard,
  isNewCard,
  nextDueDate,
  previewReviews,
  retentionRate,
} from '@/lib/sm2';
import { addVnDays, isOverdueVn, vnDateKey, vnToday } from '@/lib/vn-date';
import { aiService } from '@/services/ai.service';
import type { FlashcardsService, GenerateFlashcardsResult, ReviewCardResult } from '@/services/flashcards.service';
import type {
  AiFlashcardBatch,
  AiGeneratedFlashcard,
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
  ID,
  ImportFlashcardsPayload,
  ImportFlashcardsResult,
  ReviewCardPayload,
  ReviewForecastPoint,
  ReviewQueueItem,
  ReviewSessionState,
  ReviewSessionSummaryPayload,
  StartReviewSessionPayload,
  UpdateDeckPayload,
  UpdateFlashcardPayload,
} from '@/types';
import { db } from './db';
import { mockDocuments } from './data/documents';
import {
  activeCardIdsOfDeck,
  ensureLearningHydrated,
  makeId,
  persistLearning,
  readLearningPreferences,
  recomputeAllDeckStats,
  recomputeDeckStats,
} from './learning-store';
import { learningEventsService } from '@/services/learning-events.service';
import { MOCK_LATENCY, mockDelay } from './mock-utils';

/**
 * Bản mock của **flashcard + ôn tập SM-2** (mốc 4, mục 1).
 *
 * - Lịch ôn tính bằng `lib/sm2.ts` (hàm thuần, có unit test riêng).
 * - "Ngày" tới hạn tính theo **múi giờ Việt Nam (UTC+7)** qua `lib/vn-date.ts`.
 * - Chỉ nút "Sinh mới" mới tốn lượt AI; nó gọi `aiService` để **trừ quota thật**
 *   (cùng cơ chế với mốc 3) và lưu kết quả vào kho thẻ dùng chung.
 * - Mọi thao tác ghi đều phát sự kiện học tập để mốc 6 cộng XP (mốc 4 không tự cộng).
 */

const REVIEW_FORECAST_DAYS = 14;

function nowKey(): string {
  return vnDateKey(new Date());
}

function cardById(cardId: ID): Flashcard | undefined {
  return db.flashcards.find((card) => card.id === cardId);
}

function deckById(deckId: ID): FlashcardDeck | undefined {
  return db.decks.find((deck) => deck.id === deckId);
}

function matchesDeckFilters(deck: FlashcardDeck, filters?: FlashcardFilters): boolean {
  if (!filters) return true;
  if (filters.courseId && filters.courseId !== 'all' && deck.courseId !== filters.courseId) return false;
  if (filters.search) {
    const keyword = filters.search.trim().toLowerCase();
    const haystack = `${deck.name} ${deck.description} ${deck.courseName} ${deck.tags.join(' ')}`.toLowerCase();
    if (!haystack.includes(keyword)) return false;
  }
  if (filters.tag && filters.tag !== 'all' && !deck.tags.includes(filters.tag)) return false;
  if (filters.onlyDue && deck.dueCount === 0) return false;
  if (filters.onlyAiGenerated && !deck.fromSharedLibrary) return false;
  return true;
}

function sortDecks(decks: FlashcardDeck[], filters?: FlashcardFilters): FlashcardDeck[] {
  const sorted = [...decks];
  switch (filters?.sortBy) {
    case 'name':
      return sorted.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    case 'created':
      return sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    case 'mastery':
      return sorted.sort((a, b) => b.masteredCount / Math.max(1, b.cardCount) - a.masteredCount / Math.max(1, a.cardCount));
    case 'due':
    default:
      return sorted.sort((a, b) => b.dueCount - a.dueCount || a.name.localeCompare(b.name, 'vi'));
  }
}

/* ============================ HÀNG ĐỢI PHIÊN ÔN ============================ */

function toQueueItem(card: Flashcard, reason: ReviewQueueItem['reason'], now: Date): ReviewQueueItem {
  return {
    card,
    reason,
    preview: previewReviews(card.sm2, now).map((preview) => ({
      rating: preview.rating,
      label: preview.label,
      intervalDays: preview.intervalDays,
      dueDate: preview.dueDate,
    })),
  };
}

function buildQueue(payload: StartReviewSessionPayload, now: Date): ReviewQueueItem[] {
  const deck = deckById(payload.deckId);
  if (!deck) return [];

  const prefs: FlashcardPreferences = { ...readLearningPreferences(), ...payload.prefs };
  const cards = db.flashcards.filter((card) => card.deckId === deck.id && !card.suspended);

  const reviewedToday = db.flashcardReviews
    .filter((review) => review.userId === db.currentUserId)
    .filter((review) => vnDateKey(new Date(review.reviewedAt)) === nowKey()).length;

  const newAllowance = Math.max(0, prefs.newCardsPerDay - reviewedToday);
  const dueCards = cards.filter((card) => !isNewCard(card.sm2) && isDue(card.sm2, now));
  const newCards = cards.filter((card) => isNewCard(card.sm2));
  const weakCards = cards.filter((card) => card.sm2.lapses > 0 || card.sm2.easeFactor <= 2);

  const picked: Array<{ card: Flashcard; reason: ReviewQueueItem['reason'] }> = [];
  const pushUnique = (card: Flashcard, reason: ReviewQueueItem['reason']) => {
    if (picked.some((entry) => entry.card.id === card.id)) return;
    picked.push({ card, reason });
  };

  switch (payload.mode) {
    case 'new':
      newCards.slice(0, Math.max(0, newAllowance)).forEach((card) => pushUnique(card, 'new'));
      break;
    case 'due':
      dueCards.forEach((card) => pushUnique(card, 'due'));
      newCards.slice(0, newAllowance).forEach((card) => pushUnique(card, 'new'));
      break;
    case 'weak':
      weakCards.forEach((card) => pushUnique(card, 'weak'));
      dueCards.forEach((card) => pushUnique(card, 'due'));
      break;
    case 'all':
    case 'deck':
    default:
      dueCards.forEach((card) => pushUnique(card, 'due'));
      newCards.forEach((card) => pushUnique(card, 'new'));
      cards.forEach((card) => pushUnique(card, 'relearn'));
      break;
  }

  const limit = payload.limit ?? prefs.maxCardsPerSession;
  const limited = payload.mode === 'new' || payload.mode === 'due' ? picked.slice(0, limit) : picked.slice(0, limit);

  if (prefs.dueFirst && payload.mode !== 'new') {
    limited.sort((a, b) => {
      const order: Record<ReviewQueueItem['reason'], number> = { due: 0, relearn: 1, weak: 2, new: 3 };
      return order[a.reason] - order[b.reason];
    });
  }

  if (payload.shuffle) {
    for (let index = limited.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [limited[index], limited[swap]] = [limited[swap], limited[index]];
    }
  }

  return limited.map((entry) => toQueueItem(entry.card, entry.reason, now));
}

function openSessionOfDeck(deckId: ID): ReviewSessionState | undefined {
  return [...db.flashcardSessions]
    .reverse()
    .find((session) => session.deckId === deckId && !session.endedAt);
}

/* ============================ THỐNG KÊ & DỰ BÁO ============================ */

function forecastOf(cards: Flashcard[], now: Date): ReviewForecastPoint[] {
  const points: ReviewForecastPoint[] = [];
  for (let offset = 0; offset < REVIEW_FORECAST_DAYS; offset += 1) {
    const dateKey = addVnDays(vnDateKey(now), offset);
    const dueCount = cards.filter((card) => card.sm2.dueDate === dateKey).length;
    points.push({ date: dateKey, dueCount });
  }
  return points;
}

function deckStatsOf(deckId: ID, now: Date): DeckStats {
  const cards = db.flashcards.filter((card) => card.deckId === deckId);
  const reviews = db.flashcardReviews.filter((review) => review.deckId === deckId);
  const today = vnDateKey(now);
  const weekEnd = addVnDays(today, 7);

  const ratingDistribution = ([0, 1, 2, 3] as const).map((rating) => ({
    rating,
    count: reviews.filter((review) => review.rating === rating).length,
  }));

  const totalReviews = cards.reduce((sum, card) => sum + card.sm2.totalReviews, 0);
  const correctReviews = cards.reduce((sum, card) => sum + card.sm2.correctReviews, 0);

  return {
    deckId,
    totalCards: cards.length,
    dueToday: cards.filter((card) => card.sm2.dueDate === today).length,
    dueThisWeek: cards.filter((card) => Boolean(card.sm2.dueDate) && card.sm2.dueDate! > today && card.sm2.dueDate! <= weekEnd).length,
    newCards: cards.filter((card) => isNewCard(card.sm2)).length,
    learningCards: cards.filter((card) => !isNewCard(card.sm2) && !isMasteredCard(card.sm2)).length,
    masteredCards: cards.filter((card) => isMasteredCard(card.sm2)).length,
    averageEaseFactor:
      cards.length > 0 ? Math.round((cards.reduce((sum, card) => sum + card.sm2.easeFactor, 0) / cards.length) * 100) / 100 : 0,
    averageIntervalDays:
      cards.length > 0 ? Math.round((cards.reduce((sum, card) => sum + card.sm2.intervalDays, 0) / cards.length) * 10) / 10 : 0,
    retentionRate: totalReviews > 0 ? correctReviews / totalReviews : 0,
    forecast: forecastOf(cards, now),
    ratingDistribution,
  };
}

function aiBatchesOf(documentId?: ID): AiFlashcardBatch[] {
  const grouped = new Map<ID, AiGeneratedFlashcard[]>();
  db.aiGeneratedFlashcards
    .filter((card) => (documentId ? card.documentId === documentId : true))
    .forEach((card) => {
      const list = grouped.get(card.documentId) ?? [];
      list.push({ ...card, accepted: card.accepted ?? db.acceptedAiCardIds.includes(card.id) });
      grouped.set(card.documentId, list);
    });

  return [...grouped.entries()].map(([docId, cards]) => ({
    documentId: docId,
    documentTitle: cards[0]?.documentTitle ?? 'Tài liệu',
    courseName: cards[0]?.courseName ?? 'Môn học',
    pageNumber: cards[0]?.pageNumber ?? 1,
    cards,
    savedCredits: cards.length,
  }));
}

/* ============================ DỊCH VỤ ============================ */

export const mockFlashcardsService: FlashcardsService = {
  async getOverview(filters?: FlashcardFilters): Promise<FlashcardOverview> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const now = new Date();
    recomputeAllDeckStats(now);

    const decks = sortDecks(
      db.decks.filter((deck) => deck.ownerId === db.currentUserId || deck.isShared).filter((deck) => matchesDeckFilters(deck, filters)),
      filters,
    );
    const deckIds = new Set(decks.map((deck) => deck.id));
    const cards = db.flashcards.filter((card) => deckIds.has(card.deckId));
    const today = vnDateKey(now);

    const dueCards = cards.filter((card) => card.sm2.dueDate === today || isOverdueVn(card.sm2.dueDate, now));

    return {
      decks,
      totalCards: cards.length,
      dueToday: dueCards.filter((card) => !isNewCard(card.sm2)).length,
      newAvailable: cards.filter((card) => isNewCard(card.sm2)).length,
      learningCount: cards.filter((card) => !isNewCard(card.sm2) && !isMasteredCard(card.sm2)).length,
      masteredCount: cards.filter((card) => isMasteredCard(card.sm2)).length,
      reviewedToday: db.flashcardReviews
        .filter((review) => review.userId === db.currentUserId)
        .filter((review) => vnDateKey(new Date(review.reviewedAt)) === today).length,
      forecast: forecastOf(cards, now),
      preferences: readLearningPreferences(),
      aiBatches: aiBatchesOf(),
    };
  },

  async listDecks(filters?: FlashcardFilters): Promise<FlashcardDeck[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    recomputeAllDeckStats();
    return sortDecks(
      db.decks.filter((deck) => deck.ownerId === db.currentUserId || deck.isShared).filter((deck) => matchesDeckFilters(deck, filters)),
      filters,
    );
  },

  async getDeck(deckId: ID): Promise<FlashcardDeckDetail> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const deck = recomputeDeckStats(deckId) ?? deckById(deckId);
    if (!deck) throw new Error('Không tìm thấy bộ thẻ.');
    return { ...deck, cards: db.flashcards.filter((card) => card.deckId === deckId) };
  },

  async createDeck(payload: CreateDeckPayload): Promise<FlashcardDeck> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const document = mockDocuments.find((item) => item.courseId === payload.courseId);
    const deck: FlashcardDeck = {
      id: makeId('deck'),
      name: payload.name,
      description: payload.description,
      courseId: payload.courseId,
      courseName: document?.courseName ?? 'Môn học',
      courseShortName: document?.courseShortName ?? 'Môn',
      colorHex: '#2563eb',
      ownerId: db.currentUserId,
      isPublic: payload.isPublic,
      isShared: false,
      tags: payload.tags,
      cardCount: 0,
      dueCount: 0,
      newCount: 0,
      learningCount: 0,
      masteredCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fromSharedLibrary: false,
    };
    db.decks = [deck, ...db.decks];
    persistLearning();
    return deck;
  },

  async updateDeck(deckId: ID, payload: UpdateDeckPayload): Promise<FlashcardDeck> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const deck = deckById(deckId);
    if (!deck) throw new Error('Không tìm thấy bộ thẻ.');
    Object.assign(deck, payload, { updatedAt: new Date().toISOString() });
    persistLearning();
    return deck;
  },

  async deleteDeck(deckId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    db.decks = db.decks.filter((deck) => deck.id !== deckId);
    db.flashcards = db.flashcards.filter((card) => card.deckId !== deckId);
    db.flashcardReviews = db.flashcardReviews.filter((review) => review.deckId !== deckId);
    db.flashcardSessions = db.flashcardSessions.filter((session) => session.deckId !== deckId);
    persistLearning();
  },

  async listCards(deckId: ID, search?: string): Promise<Flashcard[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const keyword = search?.trim().toLowerCase();
    return db.flashcards
      .filter((card) => card.deckId === deckId)
      .filter((card) =>
        keyword
          ? `${card.front} ${card.back} ${card.tags.join(' ')}`.toLowerCase().includes(keyword)
          : true,
      );
  },

  async searchCards(query: string, limit = 8): Promise<Flashcard[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return db.flashcards
      .filter((card) => !card.isAiGenerated || card.deckId.startsWith('deck_'))
      .filter((card) => `${card.front} ${card.back} ${card.tags.join(' ')}`.toLowerCase().includes(keyword))
      .slice(0, limit);
  },

  async createCard(payload: CreateFlashcardPayload): Promise<Flashcard> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const card: Flashcard = {
      id: makeId('card'),
      deckId: payload.deckId,
      front: payload.front,
      back: payload.back,
      hint: payload.hint,
      extra: payload.extra,
      codeSnippet: payload.codeSnippet,
      tags: payload.tags,
      difficulty: payload.difficulty,
      sm2: initialSm2State(),
      createdBy: 'user',
      isAiGenerated: false,
      suspended: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.flashcards = [...db.flashcards, card];
    recomputeDeckStats(payload.deckId);
    persistLearning();
    return card;
  },

  async updateCard(cardId: ID, payload: UpdateFlashcardPayload): Promise<Flashcard> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const card = cardById(cardId);
    if (!card) throw new Error('Không tìm thấy thẻ.');
    Object.assign(card, payload, { updatedAt: new Date().toISOString() });
    recomputeDeckStats(card.deckId);
    persistLearning();
    return card;
  },

  async deleteCard(cardId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const card = cardById(cardId);
    if (!card) return;
    db.flashcards = db.flashcards.filter((item) => item.id !== cardId);
    db.flashcardReviews = db.flashcardReviews.filter((review) => review.cardId !== cardId);
    recomputeDeckStats(card.deckId);
    persistLearning();
  },

  async getDeckStats(deckId: ID): Promise<DeckStats> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return deckStatsOf(deckId, new Date());
  },

  async getDueSummary(): Promise<DueFlashcardSummary> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const now = new Date();
    recomputeAllDeckStats(now);
    const today = vnDateKey(now);

    const decks = db.decks.filter((deck) => deck.ownerId === db.currentUserId || deck.isShared);
    const cards = db.flashcards.filter((card) => decks.some((deck) => deck.id === card.deckId));

    return {
      dueToday: cards.filter((card) => !isNewCard(card.sm2) && (card.sm2.dueDate === today || isOverdueVn(card.sm2.dueDate, now))).length,
      dueThisWeek: cards.filter((card) => Boolean(card.sm2.dueDate) && card.sm2.dueDate! <= addVnDays(today, 7)).length,
      overdue: cards.filter((card) => isOverdueVn(card.sm2.dueDate, now)).length,
      newAvailable: cards.filter((card) => isNewCard(card.sm2)).length,
      deckBreakdown: decks
        .filter((deck) => deck.dueCount > 0)
        .map((deck) => ({
          deckId: deck.id,
          deckName: deck.name,
          courseName: deck.courseName,
          dueCount: deck.dueCount,
          colorHex: deck.colorHex,
        }))
        .sort((a, b) => b.dueCount - a.dueCount),
    };
  },

  async startSession(payload: StartReviewSessionPayload): Promise<ReviewSessionState> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const now = new Date();
    const deck = deckById(payload.deckId);
    if (!deck) throw new Error('Không tìm thấy bộ thẻ.');

    const queue = buildQueue(payload, now);
    const session: ReviewSessionState = {
      id: makeId('rvs'),
      deckId: deck.id,
      deckName: deck.name,
      mode: payload.mode,
      queue,
      currentIndex: 0,
      flipped: false,
      results: [],
      startedAt: now.toISOString(),
      activeSeconds: 0,
    };

    db.flashcardSessions = [...db.flashcardSessions, session];
    return session;
  },

  async getSession(sessionId: ID): Promise<ReviewSessionState> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const session = db.flashcardSessions.find((item) => item.id === sessionId);
    if (!session) throw new Error('Không tìm thấy phiên ôn.');
    // Làm mới lịch xem trước theo trạng thái SM-2 hiện tại của thẻ
    session.queue = session.queue.map((item) => {
      const fresh = cardById(item.card.id) ?? item.card;
      return toQueueItem(fresh, item.reason, new Date());
    });
    return session;
  },

  async reviewCard(payload: ReviewCardPayload): Promise<ReviewCardResult> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const now = new Date();
    const session = openSessionOfDeck(payload.deckId);
    const card = cardById(payload.cardId);
    if (!card) throw new Error('Không tìm thấy thẻ.');
    if (session?.results.some((review) => review.cardId === card.id)) {
      throw new Error('Thẻ này đã được chấm trong phiên ôn hiện tại. Hãy mở phiên mới để ôn lại.');
    }

    const previousState = { ...card.sm2 };
    const nextState = applyReview(previousState, payload.rating, now);
    card.sm2 = nextState;
    card.updatedAt = now.toISOString();

    const review: FlashcardReview = {
      id: makeId('rev'),
      cardId: card.id,
      deckId: card.deckId,
      userId: db.currentUserId,
      rating: payload.rating,
      responseSeconds: payload.responseSeconds,
      previousState,
      nextState,
      reviewedAt: now.toISOString(),
    };

    db.flashcardReviews = [...db.flashcardReviews, review];
    if (session) {
      session.results = [...session.results, review];
      session.currentIndex = Math.min(session.queue.length, session.currentIndex + 1);
      session.flipped = false;
    }

    const deck = recomputeDeckStats(card.deckId) ?? (deckById(card.deckId) as FlashcardDeck);

    await learningEventsService.emit({
      type: 'flashcard-review',
      courseId: deck?.courseId,
      conceptIds: [],
      payload: { cardId: card.id, rating: payload.rating, intervalDays: nextState.intervalDays },
    });

    persistLearning();

    return {
      review,
      card,
      remaining: session ? session.queue.slice(session.currentIndex) : [],
      reviewedCount: session?.results.length ?? 1,
      deck,
    };
  },

  async undoLastReview(sessionId: ID): Promise<ReviewSessionState> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const session = db.flashcardSessions.find((item) => item.id === sessionId);
    if (!session) throw new Error('Không tìm thấy phiên ôn.');

    const last = session.results[session.results.length - 1];
    if (!last) return session;

    const card = cardById(last.cardId);
    if (card) card.sm2 = last.previousState;

    session.results = session.results.slice(0, -1);
    session.currentIndex = Math.max(0, session.currentIndex - 1);
    db.flashcardReviews = db.flashcardReviews.filter((review) => review.id !== last.id);
    recomputeDeckStats(session.deckId);
    persistLearning();
    return session;
  },

  async finishSession(payload: ReviewSessionSummaryPayload) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const session = db.flashcardSessions.find((item) => item.id === payload.sessionId);
    if (!session) throw new Error('Không tìm thấy phiên ôn.');

    session.endedAt = new Date().toISOString();
    session.activeSeconds = payload.durationSeconds;

    const reviewed = session.results.length;
    const good = session.results.filter((review) => review.rating >= 2).length;
    const deck = deckById(payload.deckId);
    const cards = db.flashcards.filter((card) => card.deckId === payload.deckId);
    const nextDue = nextDueDate(cards.map((card) => card.sm2));
    const masteredToday = cards.filter((card) => isMasteredCard(card.sm2)).length;

    await learningEventsService.emit({
      type: 'flashcard-session-complete',
      courseId: deck?.courseId,
      minutes: Math.max(1, Math.round(payload.durationSeconds / 60)),
      payload: {
        deckId: payload.deckId,
        reviewedCards: reviewed,
        correctRate: reviewed > 0 ? Math.round((good / reviewed) * 100) / 100 : 0,
      },
    });
    persistLearning();

    return {
      session,
      summary: {
        sessionId: session.id,
        totalCards: session.queue.length,
        reviewedCards: reviewed,
        correctRate: reviewed > 0 ? good / reviewed : 0,
        durationSeconds: payload.durationSeconds,
        nextDueDate: nextDue,
        masteredToday,
        deckProgressPercent: cards.length > 0 ? Math.round((masteredToday / cards.length) * 100) : 0,
      },
    };
  },

  async importCsv(payload: ImportFlashcardsPayload): Promise<ImportFlashcardsResult> {
    await mockDelay(MOCK_LATENCY.slow);
    ensureLearningHydrated();
    const result: ImportFlashcardsResult = { imported: 0, skipped: 0, failed: 0, errors: [] };

    const parsed = Papa.parse<Record<string, string>>(payload.csvContent.trim(), {
      header: true,
      skipEmptyLines: true,
      delimiter: '', // tự nhận dấu phẩy hoặc chấm phẩy
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      result.errors.push({ row: 0, message: 'Không đọc được nội dung CSV. Kiểm tra lại dấu phân cách và dòng tiêu đề.' });
      return result;
    }

    const rows = parsed.data.slice(0, FLASHCARD_IMPORT.maxRows);
    rows.forEach((row, index) => {
      const rowNumber = index + 2; // +1 cho dòng tiêu đề, +1 vì bắt đầu từ 1
      const front = (row.front ?? '').trim();
      const back = (row.back ?? '').trim();

      if (!front || !back) {
        result.failed += 1;
        result.errors.push({ row: rowNumber, message: 'Thiếu cột "front" hoặc "back".' });
        return;
      }

      const duplicate = db.flashcards.find((card) => card.deckId === payload.deckId && card.front.trim() === front);
      if (duplicate) {
        if (payload.duplicateStrategy === 'skip') {
          result.skipped += 1;
          return;
        }
        if (payload.duplicateStrategy === 'overwrite') {
          duplicate.back = back;
          duplicate.hint = (row.hint ?? '').trim() || duplicate.hint;
          duplicate.updatedAt = new Date().toISOString();
          result.imported += 1;
          return;
        }
      }

      const card: Flashcard = {
        id: makeId('card'),
        deckId: payload.deckId,
        front,
        back,
        hint: (row.hint ?? '').trim() || undefined,
        tags: (row.tags ?? '')
          .split(/[;,|]/)
          .map((tag) => tag.trim())
          .filter(Boolean),
        difficulty: 'medium',
        sm2: initialSm2State(),
        createdBy: 'import',
        isAiGenerated: false,
        suspended: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.flashcards = [...db.flashcards, card];
      result.imported += 1;
    });

    if (parsed.data.length > FLASHCARD_IMPORT.maxRows) {
      result.errors.push({
        row: FLASHCARD_IMPORT.maxRows + 1,
        message: `Chỉ nhập tối đa ${FLASHCARD_IMPORT.maxRows} dòng mỗi lần.`,
      });
    }

    recomputeDeckStats(payload.deckId);
    persistLearning();
    return result;
  },

  async exportCsv(deckId: ID): Promise<string> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const cards = db.flashcards.filter((card) => card.deckId === deckId);
    return Papa.unparse(
      cards.map((card) => ({
        front: card.front,
        back: card.back,
        hint: card.hint ?? '',
        tags: card.tags.join('|'),
      })),
      { columns: ['front', 'back', 'hint', 'tags'] },
    );
  },

  async listAiBatches(documentId?: ID): Promise<AiFlashcardBatch[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return aiBatchesOf(documentId);
  },

  async acceptAiCards(payload): Promise<{ deckId: ID; accepted: number; skipped: number }> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const selected = db.aiGeneratedFlashcards.filter((card) => payload.cardIds.includes(card.id));
    if (selected.length === 0) return { deckId: payload.deckId ?? '', accepted: 0, skipped: 0 };

    const document = mockDocuments.find((item) => item.id === selected[0].documentId);
    let deck = payload.deckId ? deckById(payload.deckId) : db.decks.find((item) => item.sourceDocumentId === selected[0].documentId);

    if (!deck) {
      deck = {
        id: makeId('deck'),
        name: `Thẻ AI: ${selected[0].documentTitle}`,
        description: `Thẻ được AI sinh sẵn từ tài liệu "${selected[0].documentTitle}".`,
        courseId: document?.courseId ?? '',
        courseName: selected[0].courseName,
        courseShortName: document?.courseShortName ?? 'Môn',
        colorHex: '#7c3aed',
        ownerId: db.currentUserId,
        isPublic: false,
        isShared: false,
        tags: ['ai', 'tài liệu'],
        cardCount: 0,
        dueCount: 0,
        newCount: 0,
        learningCount: 0,
        masteredCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        fromSharedLibrary: true,
        sourceDocumentId: selected[0].documentId,
        sourceDocumentTitle: selected[0].documentTitle,
      };
      db.decks = [deck, ...db.decks];
    }

    let accepted = 0;
    let skipped = 0;
    selected.forEach((aiCard) => {
      if (db.flashcards.some((card) => card.id === `card_ai_${aiCard.id}`)) {
        skipped += 1;
        return;
      }
      const card: Flashcard = {
        id: `card_ai_${aiCard.id}`,
        deckId: deck!.id,
        front: aiCard.front,
        back: aiCard.back,
        hint: aiCard.hint,
        tags: ['ai', 'tài liệu'],
        difficulty: aiCard.difficulty,
        sm2: initialSm2State(),
        createdBy: 'ai',
        isAiGenerated: true,
        sourceDocumentId: aiCard.documentId,
        sourcePageNumber: aiCard.pageNumber,
        suspended: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.flashcards = [...db.flashcards, card];
      aiCard.accepted = true;
      db.acceptedAiCardIds = [...new Set([...db.acceptedAiCardIds, aiCard.id])];
      accepted += 1;
    });

    recomputeDeckStats(deck.id);
    persistLearning();
    return { deckId: deck.id, accepted, skipped };
  },

  async generateFromDocument(payload): Promise<GenerateFlashcardsResult> {
    await mockDelay(MOCK_LATENCY.slow);
    ensureLearningHydrated();

    const existing = aiBatchesOf(payload.documentId);
    const document = mockDocuments.find((item) => item.id === payload.documentId);
    const title = document?.title ?? existing[0]?.documentTitle ?? 'Tài liệu';

    // Đã có thẻ trong kho dùng chung ⇒ trả về MIỄN PHÍ (không gọi model)
    if (existing.length > 0) {
      return { billed: false, origin: 'cache', cached: true, quotaRemaining: -1, batch: existing[0] };
    }
    if (!payload.confirmCost) {
      throw new Error('Cần xác nhận tốn 1 lượt AI trước khi sinh thẻ.');
    }

    const generation = await aiService.generateDocumentContent({
      documentId: payload.documentId,
      kind: 'page-flashcards',
      pageNumber: payload.pageFrom,
    });

    const generated: AiGeneratedFlashcard[] = (generation.flashcards ?? []).map((card, index) => ({
      id: card.id ?? `${payload.documentId}_ai_${index + 1}`,
      documentId: payload.documentId,
      documentTitle: title,
      courseName: document?.courseName ?? existing[0]?.courseName ?? 'Môn học',
      pageNumber: payload.pageFrom ?? 1,
      front: card.front,
      back: card.back,
      difficulty: payload.difficulty,
      fromSharedLibrary: true,
      accepted: false,
      createdAt: new Date().toISOString(),
    }));

    db.aiGeneratedFlashcards = [...db.aiGeneratedFlashcards, ...generated];
    persistLearning();

    return {
      billed: generation.billed,
      origin: generation.origin,
      cached: generation.cached,
      quotaRemaining: generation.quotaRemaining,
      batch: {
        documentId: payload.documentId,
        documentTitle: title,
        courseName: document?.courseName ?? 'Môn học',
        pageNumber: payload.pageFrom ?? 1,
        cards: generated,
        savedCredits: 0,
      },
    };
  },

  async getPreferences(): Promise<FlashcardPreferences> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return readLearningPreferences();
  },

  async updatePreferences(preferences: Partial<FlashcardPreferences>): Promise<FlashcardPreferences> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    db.flashcardPreferences = { ...readLearningPreferences(), ...preferences };
    persistLearning();
    return db.flashcardPreferences;
  },
};

/** Giữ tương thích với dữ liệu seed: id thẻ đang có trong bộ thẻ */
export function seedCardIds(deckId: ID): ID[] {
  return activeCardIdsOfDeck(deckId);
}

/** Mô tả khoảng cách ôn để hiển thị trong phần thống kê (dùng lại `lib/sm2.ts`) */
export function describeIntervalLabel(intervalDays: number): string {
  return describeInterval(intervalDays);
}

/** Tỉ lệ nhớ của một thẻ (0-1) — hàm thuần từ `lib/sm2.ts` */
export function cardRetention(card: Flashcard): number | null {
  return retentionRate(card.sm2);
}

export { vnToday };
