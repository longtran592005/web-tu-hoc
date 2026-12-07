import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { initialSm2State, isDue, previewReviews } from '@/lib/sm2';
import { nextVnMidnight } from '@/lib/vn-date';
import { computePlacementOutcome } from '@/lib/placement';
import { isAnswerCorrect, QuizQuestionPanel } from '../../quiz/quiz-question-panel';
import { RadarScoreChart } from '@/components/common/radar-score-chart';
import type { QuizQuestion } from '@/types';

/**
 * Kiểm thử component của mốc 4 (mục 8):
 * - SM-2: 4 nút đánh giá có **xem trước khoảng cách ôn** đúng thứ tự tăng dần.
 * - Khung câu hỏi trắc nghiệm: chọn đáp án, hiện giải thích đã lưu sẵn.
 * - Biểu đồ radar của kết quả kiểm tra đầu vào (dữ liệu thật, luật thuần).
 */

/* --------------------------------- Fixtures --------------------------------- */

const question: QuizQuestion = {
  id: 'q_1',
  quizId: 'bank_crs_dsa',
  index: 0,
  type: 'single-choice',
  content: 'Độ phức tạp của tìm kiếm tuần tự trong trường hợp xấu nhất là gì?',
  options: [
    { id: 'opt_a', label: 'O(1)', isCorrect: false },
    { id: 'opt_b', label: 'O(log n)', isCorrect: false },
    { id: 'opt_c', label: 'O(n)', isCorrect: true },
    { id: 'opt_d', label: 'O(n²)', isCorrect: false },
  ],
  explanation: 'Phải duyệt hết n phần tử nên tối đa n phép so sánh.',
  difficulty: 'easy',
  topic: 'Tìm kiếm',
  points: 1,
  suggestedSeconds: 30,
  createdBy: 'teacher',
  approved: true,
};

const answerFor = (questionId: string, selectedOptionIds: string[]) => ({
  questionId,
  selectedOptionIds,
  timeSpentSeconds: 12,
  flagged: false,
});

/* ------------------------------ SM-2 (phiên ôn thẻ) ------------------------------ */

describe('previewReviews · xem trước khoảng ôn của 4 nút', () => {
  it('thứ tự khoảng ôn luôn tăng dần từ Quên → Dễ', () => {
    const now = new Date('2026-01-15T10:00:00.000Z');
    const state = { ...initialSm2State(now), repetitions: 1, intervalDays: 6, easeFactor: 2.5 };
    const previews = previewReviews(state, now);

    expect(previews.map((preview) => preview.rating)).toEqual([0, 1, 2, 3]);
    expect(previews[0]!.intervalDays).toBeLessThanOrEqual(previews[1]!.intervalDays);
    expect(previews[1]!.intervalDays).toBeLessThanOrEqual(previews[2]!.intervalDays);
    expect(previews[2]!.intervalDays).toBeLessThanOrEqual(previews[3]!.intervalDays);

    // Nhãn hiển thị dưới mỗi nút: Quên luôn "< 1 ngày", các nút khác ghi số ngày
    expect(previews[0]!.label).toBe('< 1 ngày');
    expect(previews[1]!.label).toBe('6 ngày');
    expect(previews[2]!.label).toBe('6 ngày');
    expect(previews[3]!.label).toBe('8 ngày');
  });

  it('thẻ đến hạn thì isDue = true theo ranh giới ngày Việt Nam', () => {
    const now = new Date('2026-01-15T16:30:00.000Z'); // 23:30 ICT ngày 15
    const dueToday = { ...initialSm2State(now), dueDate: '2026-01-15' };
    const dueTomorrow = { ...initialSm2State(now), dueDate: '2026-01-16' };

    expect(isDue(dueToday, now)).toBe(true);
    expect(isDue(dueTomorrow, now)).toBe(false);
  });

  it('nextVnMidnight luôn ở ranh giới ngày theo giờ Việt Nam (UTC+7)', () => {
    const now = new Date('2026-01-15T16:30:00.000Z');
    const midnight = nextVnMidnight(now);
    expect(midnight.getUTCDate()).toBe(15);
    expect(midnight.getUTCHours()).toBe(17); // 00:00 ICT ngày 16 = 17:00 UTC ngày 15
  });
});

/* ------------------------- Khung câu hỏi trắc nghiệm ------------------------ */

describe('QuizQuestionPanel · khung câu hỏi', () => {
  it('chọn đáp án đúng rồi bật trạng thái đúng + giải thích đã lưu sẵn', () => {
    const onAnswer = vi.fn();
    renderWithProviders(
      <QuizQuestionPanel
        question={question}
        index={0}
        total={1}
        onAnswer={onAnswer}
        revealed
        answer={answerFor(question.id, ['opt_c'])}
      />,
    );

    expect(screen.getByText('Chính xác!')).toBeInTheDocument();
    expect(screen.getByText(/Giải thích/)).toBeInTheDocument();
    expect(screen.getByText(/Phải duyệt hết n phần tử/)).toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('chọn đáp án sai thì callback trả về đúng lựa chọn', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    renderWithProviders(<QuizQuestionPanel question={question} index={0} total={1} onAnswer={onAnswer} revealed />);

    await user.click(screen.getByRole('radio', { name: /O\(1\)/ }));
    expect(onAnswer).toHaveBeenCalledWith({ selectedOptionIds: ['opt_a'] });
  });

  it('isAnswerCorrect so sánh đúng với dữ liệu trắc nghiệm', () => {
    expect(isAnswerCorrect(question, answerFor(question.id, ['opt_c']))).toBe(true);
    expect(isAnswerCorrect(question, answerFor(question.id, ['opt_a']))).toBe(false);
    expect(isAnswerCorrect(question, undefined)).toBe(false);
  });
});

/* --------------------------- Biểu đồ radar kết quả -------------------------- */

describe('RadarScoreChart · biểu đồ radar kết quả đầu vào', () => {
  it('biểu đồ có role img kèm bảng dữ liệu thay thế cho trình đọc màn hình', () => {
    renderWithProviders(
      <RadarScoreChart
        data={[{ topic: 'Tìm kiếm', percentage: 100 }, { topic: 'Sắp xếp', percentage: 0 }]}
        ariaLabel="Biểu đồ radar thử nghiệm"
        tableCaption="Bảng dữ liệu thay thế"
      />,
    );

    expect(screen.getByRole('img', { name: 'Biểu đồ radar thử nghiệm' })).toBeInTheDocument();
    // Bảng sr-only luôn tồn tại để trình đọc màn hình đọc được số liệu
    expect(screen.getByText('Chủ đề')).toBeInTheDocument();
    expect(screen.getByText('Tỉ lệ đúng')).toBeInTheDocument();
  });
});

/* --------------------------- Kết quả thật từ service ------------------------ */

describe('computePlacementOutcome · kết quả thật dùng cho radar', () => {
  it('tính điểm theo chủ đề và ước lượng thời gian bù kiến thức', () => {
    const pool: QuizQuestion[] = [
      question,
      {
        ...question,
        id: 'q_2',
        topic: 'Sắp xếp',
        conceptId: 'dsa-sort',
        options: [
          { id: 'opt_a', label: 'A', isCorrect: true },
          { id: 'opt_b', label: 'B', isCorrect: false },
        ],
      },
    ];

    const outcome = computePlacementOutcome(pool, [answerFor('q_1', ['opt_c']), answerFor('q_2', ['opt_b'])], {
      weeks: 4,
    });

    expect(outcome.score).toBe(1);
    expect(outcome.maxScore).toBe(2);
    expect(outcome.percentage).toBe(50);
    expect(outcome.level).toBe('intermediate');
    expect(outcome.topicScores).toEqual([
      { topic: 'Tìm kiếm', correct: 1, total: 1, percentage: 100 },
      { topic: 'Sắp xếp', correct: 0, total: 1, percentage: 0 },
    ]);
    expect(outcome.weakTopics).toEqual(['Sắp xếp']);
    expect(outcome.strongTopics).toEqual(['Tìm kiếm']);
    expect(outcome.conceptScores).toEqual({ 'dsa-sort': 0 });
    expect(outcome.estimatedTotalMinutes).toBeGreaterThan(0);
    expect(outcome.recommendedWeeklyMinutes).toBeGreaterThanOrEqual(120);
  });
});
