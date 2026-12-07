import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { mockAuthUsers, DEFAULT_MOCK_USER_ID } from '@/services/mock/data/users';
import { authorOf } from '@/services/mock/data/community';
import { setMockSession } from '@/services/mock/auth.mock';
import { sessionStore } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/constants';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/test/render-with-providers';
import { ForumView } from '../forum-view';
import { QuestionDetailView } from '../question-detail-view';
import type { AuthSession, ForumAnswer } from '@/types';

/* ForumView/QuestionDetailView dùng useRouter (next-intl) — môi trường test không có App Router */
vi.mock('@/i18n/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/i18n/navigation')>();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  };
});

/**
 * Kiểm thử **UI diễn đàn** (mốc 6, mục 3):
 *  - danh sách câu hỏi + nút đặt câu hỏi;
 *  - dialog "Đặt câu hỏi" gợi ý bài tương tự TRƯỚC khi đăng (demo miễn phí);
 *  - kiểm soát chọn đáp án theo vai trò: không phải người hỏi ⇒ khoá;
 *    tự chọn đáp án của chính mình ⇒ khoá; đáp án AI ⇒ khoá.
 */

function loginAsUser(userId: string): void {
  const user = mockAuthUsers.find((item) => item.id === userId);
  if (!user) throw new Error(`Không có tài khoản demo ${userId}`);
  const session: AuthSession = {
    user,
    accessToken: 'mock-token',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
  sessionStore.set(STORAGE_KEYS.mockSession, session);
  setMockSession(session);
  db.currentUserId = userId;
}

function pushAnswer(answer: Pick<ForumAnswer, 'questionId' | 'content'> & { authorId: string; isAiGenerated?: boolean }): void {
  const createdAt = new Date().toISOString();
  db.forumAnswers.push({
    id: `as_test_${db.forumAnswers.length + 1}`,
    questionId: answer.questionId,
    content: answer.content,
    author: authorOf(answer.authorId),
    createdAt,
    updatedAt: createdAt,
    voteCount: 0,
    isAccepted: false,
    isAiGenerated: answer.isAiGenerated ?? false,
    isTeacherVerified: false,
    userVote: null,
    comments: [],
  });
}

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  __resetLearningHydrationForTests();
  useAuthStore.setState({ user: null, status: 'idle', initialized: false, error: null });
  loginAsUser(DEFAULT_MOCK_USER_ID);
});

afterEach(() => {
  cleanup();
  sessionStore.remove(STORAGE_KEYS.mockSession);
  setMockSession(null);
});

describe('ForumView — danh sách câu hỏi', () => {
  it('tìm kiếm thu hẹp danh sách về đúng câu hỏi và nút đặt câu hỏi luôn hiện', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ForumView />);

    expect(await screen.findByRole('button', { name: 'Đặt câu hỏi' })).toBeInTheDocument();

    /* Lọc theo từ khoá (debounce 300ms): chỉ còn câu q_06 về deadlock */
    await user.type(screen.getByLabelText('Tìm trong diễn đàn…'), 'Deadlock');
    await waitFor(
      () => {
        expect(screen.getByText(/Deadlock: 4 điều kiện/)).toBeInTheDocument();
        expect(screen.queryByText(/Quick sort đếm cặp/)).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it('dialog "Đặt câu hỏi" gợi ý câu hỏi tương tự trước khi đăng', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ForumView />);

    await user.click(await screen.findByRole('button', { name: 'Đặt câu hỏi' }));
    await user.type(screen.getByLabelText('Tiêu đề'), 'Quick sort đếm cặp nghịch thế khi mảng trùng');

    /* Đề xuất xuất hiện (miễn phí, demo trước khi đăng) */
    expect(await screen.findByText(/Có thể giống các câu hỏi/)).toBeInTheDocument();
    expect(screen.getByText(/Quick sort đếm cặp nghịch thế/)).toBeInTheDocument();
  }, 15_000);
});

describe('QuestionDetailView — kiểm soát chọn đáp án', () => {
  it('khoá nút "Chọn đáp án" cho người không phải chủ câu hỏi', async () => {
    /* q_01 do usr_student_03 hỏi → student_01 chỉ xem, không chọn */
    renderWithProviders(<QuestionDetailView questionId="q_01" />);

    const buttons = await screen.findAllByRole('button', { name: 'Chọn đáp án' });
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }
  });

  it('người hỏi có thể chọn đáp án người khác NHƯNG khoá với đáp án do chính mình viết và đáp án AI', async () => {
    loginAsUser('usr_student_02'); /* q_02 do student_02 hỏi */
    /* thêm 1 đáp án của chính mình + 1 đáp án AI vào q_02 */
    pushAnswer({ questionId: 'q_02', authorId: 'usr_student_02', content: 'Đây là trả lời do chính tôi viết — không được tự chọn.' });
    pushAnswer({ questionId: 'q_02', authorId: 'usr_student_05', isAiGenerated: true, content: 'Gợi ý của AI về partition Lomuto/Hoare.' });

    renderWithProviders(<QuestionDetailView questionId="q_02" />);

    await waitFor(() => {
      const buttons = screen.getAllByRole('button', { name: 'Chọn đáp án' }).map((button) => button as HTMLButtonElement);
      /* 3 đáp án: giảng viên (bật), của tôi (khoá), AI (khoá) */
      expect(buttons.length).toBe(3);
      expect(buttons.filter((button) => button.disabled).length).toBe(2);
      expect(buttons.some((button) => !button.disabled)).toBe(true);
    });
  });
});
