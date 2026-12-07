import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { configure } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import viMessages from '@/messages/vi.json';
import { ReviewSessionView } from '../review-session-view';
import type { Flashcard, ReviewRating, ReviewSessionState } from '@/types';

/* Toàn bộ suite chạy song song trên CI/Windows có thể chậm hơn 1s mặc định. */
configure({ asyncUtilTimeout: 10_000 });

/**
 * Kiểm thử **phiên ôn thẻ** (mốc 4, mục 8) với service giả lập trong bộ nhớ:
 * - Space lật thẻ, 1–4 chấm điểm, Z hoàn tác (gửi `keydown` lên `window`).
 * - Mỗi nút đánh giá đều **xem trước khoảng cách ôn** theo SM-2.
 * - Phiên ghi thời gian học qua `useStudyTracker` (hoạt động `flashcard`).
 *
 * Trang `@/i18n/navigation`, `@/services` và `@/hooks/use-study-tracker` được thay bằng
 * bản giả lập để test không phụ thuộc mock DB và router của Next.js.
 */

/**
 * Toàn bộ dữ liệu fixture nằm trong `vi.hoisted` để `vi.mock` (được đưa lên đầu file
 * bởi Vitest) tham chiếu được. Bên trong `vi.hoisted` **không** gọi hàm đã import vì
 * khối này chạy trước khi các import của test file được khởi tạo.
 */
const fixture = vi.hoisted(() => {
  const NOW = new Date('2026-01-15T10:00:00.000Z');

  function makeCard(id: string, front: string, back: string, dueInDays: number): Flashcard {
    return {
      id,
      deckId: 'deck_1',
      front,
      back,
      tags: ['dsa'],
      difficulty: 'medium',
      sm2: {
        easeFactor: 2.5,
        repetitions: 1,
        intervalDays: 6,
        lastReviewedAt: '2026-01-14T10:00:00.000Z',
        dueDate: dueInDays === 0 ? '2026-01-15' : dueInDays === 1 ? '2026-01-16' : '2026-01-20',
        lapses: 0,
        totalReviews: 2,
        correctReviews: 1,
      },
      createdBy: 'user',
      isAiGenerated: false,
      suspended: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-14T00:00:00.000Z',
    };
  }

  const cardA = makeCard('card_a', 'Câu hỏi 1', 'Đáp án 1', 0);
  const cardB = makeCard('card_b', 'Câu hỏi 2', 'Đáp án 2', 1);

  // previewReviews(sm2, now) với repetitions=1, intervalDays=6, EF=2.5:
  // Quên → 1 ngày, Khó → 6, Được → 6, Dễ → round(6 × 1.3) = 8
  const previews: Array<{ rating: ReviewRating; label: string; intervalDays: number; dueDate: string }> = [
    { rating: 0, label: '< 1 ngày', intervalDays: 1, dueDate: '2026-01-16' },
    { rating: 1, label: '6 ngày', intervalDays: 6, dueDate: '2026-01-21' },
    { rating: 2, label: '6 ngày', intervalDays: 6, dueDate: '2026-01-21' },
    { rating: 3, label: '8 ngày', intervalDays: 8, dueDate: '2026-01-23' },
  ];

  const reviews: Array<{ cardId: string; deckId: string; rating: number }> = [];
  const state = { reviewCalls: 0 };

  function buildSession(index = 0): ReviewSessionState {
    return {
      id: 'sess_1',
      deckId: 'deck_1',
      deckName: 'CTDL & GT',
      mode: 'due',
      queue: [cardA, cardB].map((card) => ({ card, reason: 'due' as const, preview: previews })),
      currentIndex: index,
      flipped: false,
      results: [],
      startedAt: NOW.toISOString(),
      activeSeconds: 42,
    };
  }

  return { NOW, cardA, cardB, reviews, state, buildSession };
});

const { reviews, state } = fixture;

vi.mock('@/services', () => ({
  flashcardsService: {
    getOverview: async () => ({
      decks: [{ id: 'deck_1', name: 'CTDL & GT', courseId: 'crs_dsa', courseName: 'CTDL & GT', courseShortName: 'CTDL', colorHex: '#6366f1', cardCount: 2, dueCount: 1, newCount: 1, learningCount: 0, masteredCount: 0, suspendedCount: 0, progressPercent: 0, createdAt: '', updatedAt: '' }],
      totalCards: 2,
      dueToday: 1,
      newAvailable: 1,
      learningCount: 0,
      masteredCount: 0,
      reviewedToday: 0,
      forecast: [],
      preferences: { newCardsPerDay: 20, showHintBeforeAnswer: true, shuffleCards: true },
      aiBatches: [],
    }),
    startSession: async () => fixture.buildSession(),
    reviewCard: async (payload: { cardId: string; deckId: string; rating: number }) => {
      state.reviewCalls += 1;
      fixture.reviews.push({ cardId: payload.cardId, deckId: payload.deckId, rating: payload.rating });
      return {
        card: payload.cardId === 'card_a' ? fixture.cardB : fixture.cardA,
        review: { id: `rev_${state.reviewCalls}` },
        remaining: [],
        reviewedCount: state.reviewCalls,
        deck: { id: 'deck_1' },
        session: fixture.buildSession(state.reviewCalls),
      };
    },
    undoLastReview: async () => fixture.buildSession(Math.max(0, state.reviewCalls - 1)),
    finishSession: async () => ({
      summary: {
        sessionId: 'sess_1',
        totalCards: 2,
        reviewedCards: state.reviewCalls,
        correctRate: 0.5,
        durationSeconds: 90,
        nextDueDate: null,
        masteredToday: 0,
        deckProgressPercent: 50,
      },
    }),
    updatePreferences: async (patch: Record<string, number>) => ({
      newCardsPerDay: 20,
      showHintBeforeAnswer: true,
      shuffleCards: true,
      ...patch,
    }),
  },
}));

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

vi.mock('@/hooks/use-study-tracker', () => ({
  useStudyTracker: () => ({ activeSeconds: 42, todayMinutes: 2, pauseReason: null }),
}));

function renderSession() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="vi" messages={viMessages}>
        <ReviewSessionView initialDeckId="deck_1" initialMode="due" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** Bấm phím tắt như người dùng thật (keydown lên window) */
function press(key: string, code?: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
}

beforeEach(() => {
  reviews.length = 0;
  state.reviewCalls = 0;
});

describe('ReviewSessionView · phiên ôn thẻ', () => {
  it('Space lật thẻ, 4 nút đánh giá kèm xem trước khoảng ôn', async () => {
    renderSession();

    expect(await screen.findByText('Câu hỏi 1')).toBeInTheDocument();

    press(' ', 'Space');

    expect(await screen.findByText('Đáp án 1')).toBeInTheDocument();

    const again = screen.getByRole('button', { name: /Quên/ });
    expect(again).toHaveTextContent('dưới 1 ngày');
    expect(screen.getByRole('button', { name: /Khó/ })).toHaveTextContent('6 ngày');
    expect(screen.getByRole('button', { name: /Được/ })).toHaveTextContent('6 ngày');
    expect(screen.getByRole('button', { name: /Dễ/ })).toHaveTextContent('8 ngày');
  });

  it('phím 1–4 chấm điểm đúng nút tương ứng và chuyển sang thẻ kế tiếp', async () => {
    renderSession();

    await screen.findByText('Câu hỏi 1');
    press(' ', 'Space');
    await screen.findByText('Đáp án 1');

    press('3'); // "Được"

    await waitFor(() => {
      expect(screen.getByText('Câu hỏi 2')).toBeInTheDocument();
    });
    expect(state.reviewCalls).toBe(1);
    expect(reviews[0]).toMatchObject({ cardId: 'card_a', deckId: 'deck_1', rating: 2 });
  });

  it('Z hoàn tác lần chấm gần nhất và quay lại thẻ trước', async () => {
    const user = userEvent.setup();
    renderSession();

    await screen.findByText('Câu hỏi 1');
    press(' ', 'Space');
    await screen.findByText('Đáp án 1');
    press('3');
    await screen.findByText('Câu hỏi 2');

    await user.keyboard('z');
    expect(await screen.findByText('Câu hỏi 1')).toBeInTheDocument();
  });

  it('bấm nút đánh giá bằng chuột cũng chấm được và tiến độ tăng', async () => {
    const user = userEvent.setup();
    renderSession();

    await screen.findByText('Câu hỏi 1');
    press(' ', 'Space');
    await screen.findByText('Đáp án 1');

    await user.click(screen.getByRole('button', { name: /Được/ }));

    await waitFor(() => {
      expect(state.reviewCalls).toBe(1);
    });
    expect(reviews[0]).toMatchObject({ cardId: 'card_a', rating: 2 });
  });

  it('hoàn tác bằng nút Z trên bàn phím quay lại thẻ trước', async () => {
    renderSession();

    await screen.findByText('Câu hỏi 1');
    press(' ', 'Space');
    await screen.findByText('Đáp án 1');
    press('3');
    await screen.findByText('Câu hỏi 2');

    press('z', 'KeyZ');

    expect(await screen.findByText('Câu hỏi 1')).toBeInTheDocument();
  });
});
