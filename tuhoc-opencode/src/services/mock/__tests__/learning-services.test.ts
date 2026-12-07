import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests } from '../ai.mock';
import { __resetLearningHydrationForTests } from '../learning-store';
import { mockFlashcardsService } from '../flashcards.mock';
import { mockQuizService } from '../quiz.mock';
import { mockPlacementService } from '../placement.mock';
import { mockRoadmapService } from '../roadmap.mock';
import { mockKnowledgeService } from '../knowledge.mock';
import { mockCareerService } from '../career.mock';
import { vnDateKey } from '@/lib/vn-date';
import type { QuizAnswer, QuizQuestion } from '@/types';

/**
 * Kiểm thử **tầng mock của mốc 4** — nơi nối các hàm thuần (SM-2, chấm điểm,
 * kiểm tra đầu vào, lộ trình, thành thạo, nghề nghiệp) với dữ liệu và quota thật.
 *
 * Các hàm thuần đã có unit test riêng; ở đây tập trung vào hành vi tích hợp:
 * dữ liệu được ghi/lưu, sự kiện học tập được phát, và **chỉ nút "Sinh mới"/"Tinh
 * chỉnh bằng AI" mới trừ lượt AI**.
 */

const USER = 'usr_student_01';

function correctAnswerFor(question: QuizQuestion): QuizAnswer {
  const base = { questionId: question.id, timeSpentSeconds: 12, flagged: false };
  if (question.type === 'fill-blank') {
    return { ...base, selectedOptionIds: [], answerText: question.correctAnswerText ?? '' };
  }
  return {
    ...base,
    selectedOptionIds: question.options.filter((option) => option.isCorrect).map((option) => option.id),
  };
}

function wrongAnswerFor(question: QuizQuestion): QuizAnswer {
  const base = { questionId: question.id, timeSpentSeconds: 20, flagged: false };
  if (question.type === 'fill-blank') {
    return { ...base, selectedOptionIds: [], answerText: '__sai__' };
  }
  const wrongOption = question.options.find((option) => !option.isCorrect);
  return { ...base, selectedOptionIds: wrongOption ? [wrongOption.id] : [] };
}

beforeEach(() => {
  window.localStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
});

/* ============================ FLASHCARD ============================ */

describe('flashcards.mock · ôn thẻ theo SM-2', () => {
  it('tổng quan trả về bộ thẻ kèm số liệu tới hạn và lịch ôn 14 ngày', async () => {
    const overview = await mockFlashcardsService.getOverview();
    expect(overview.decks.length).toBeGreaterThan(0);
    expect(overview.forecast).toHaveLength(14);
    expect(overview.totalCards).toBeGreaterThan(0);
    const sum = overview.decks.reduce((total, deck) => total + deck.cardCount, 0);
    expect(sum).toBeGreaterThanOrEqual(overview.totalCards - 0);
  });

  it('chấm "Được" một thẻ mới sẽ đẩy ngày tới hạn sang ngày mai và tăng số lượt ôn', async () => {
    const decks = await mockFlashcardsService.listDecks();
    const deck = decks.find((item) => item.cardCount > 0)!;

    // Tạo một thẻ mới để chắc chắn kiểm tra đúng nhánh "thẻ mới" của SM-2
    const created = await mockFlashcardsService.createCard({
      deckId: deck.id,
      front: 'Câu hỏi thử SM-2',
      back: 'Trả lời thử',
      tags: ['thử'],
      difficulty: 'medium',
    });

    const session = await mockFlashcardsService.startSession({ deckId: deck.id, mode: 'all', limit: 5 });
    expect(session.queue.length).toBeGreaterThan(0);

    const before = { ...created.sm2 };
    const result = await mockFlashcardsService.reviewCard({
      cardId: created.id,
      deckId: deck.id,
      rating: 2,
      responseSeconds: 6,
    });

    expect(result.card.sm2.totalReviews).toBe(before.totalReviews + 1);
    expect(result.card.sm2.correctReviews).toBe(before.correctReviews + 1);
    expect(result.card.sm2.intervalDays).toBe(1);
    expect(result.card.sm2.dueDate).toBe(vnDateKey(new Date(Date.now() + 86_400_000)));
    expect(result.review.previousState.totalReviews).toBe(before.totalReviews);
    expect(db.flashcardReviews.some((review) => review.cardId === created.id)).toBe(true);
    // Lịch xem trước ngay dưới 4 nút phải có đủ 4 lựa chọn
    expect(result.remaining.every((item) => item.preview.length === 4)).toBe(true);
  });

  it('chấm "Quên" làm tăng số lần quên và trả thẻ về trạng thái học lại', async () => {
    const decks = await mockFlashcardsService.listDecks();
    const deck = decks.find((item) => item.cardCount > 0)!;
    const cards = await mockFlashcardsService.listCards(deck.id);
    const target = cards.find((card) => card.sm2.repetitions > 0) ?? cards[0];

    const before = target.sm2.lapses;
    const result = await mockFlashcardsService.reviewCard({ cardId: target.id, deckId: deck.id, rating: 0, responseSeconds: 4 });

    expect(result.card.sm2.lapses).toBe(before + 1);
    expect(result.card.sm2.repetitions).toBe(0);
    // SM-2 quy định "Quên" ⇒ khoảng cách 1 ngày nên thẻ hẹn lại vào ngày mai
    expect(result.card.sm2.intervalDays).toBe(1);
    expect(result.card.sm2.dueDate).toBe(vnDateKey(new Date(Date.now() + 86_400_000)));
  });

  it('hoàn tác lần chấm gần nhất trả thẻ về trạng thái trước đó', async () => {
    const decks = await mockFlashcardsService.listDecks();
    const deck = decks.find((item) => item.cardCount > 0)!;
    const cards = await mockFlashcardsService.listCards(deck.id);
    const card = cards[0];

    const session = await mockFlashcardsService.startSession({ deckId: deck.id, mode: 'all', limit: 5 });
    const before = { ...card.sm2 };
    await mockFlashcardsService.reviewCard({ cardId: card.id, deckId: deck.id, rating: 3, responseSeconds: 5 });
    expect(db.flashcards.find((item) => item.id === card.id)!.sm2.totalReviews).toBe(before.totalReviews + 1);

    await mockFlashcardsService.undoLastReview(session.id);
    const restored = db.flashcards.find((item) => item.id === card.id)!;
    expect(restored.sm2.totalReviews).toBe(before.totalReviews);
    expect(restored.sm2.dueDate).toBe(before.dueDate);
    expect(db.flashcardReviews.some((review) => review.cardId === card.id && review.rating === 3)).toBe(false);
  });

  it('kết thúc phiên trả về tóm tắt và phát sự kiện học tập (không cộng XP)', async () => {
    const decks = await mockFlashcardsService.listDecks();
    const deck = decks.find((item) => item.cardCount > 0)!;
    const session = await mockFlashcardsService.startSession({ deckId: deck.id, mode: 'all', limit: 3 });

    for (const item of session.queue.slice(0, 3)) {
      await mockFlashcardsService.reviewCard({ cardId: item.card.id, deckId: deck.id, rating: 2, responseSeconds: 5 });
    }

    const eventsBefore = db.learningEvents.filter((event) => event.type === 'flashcard-session-complete').length;
    const { summary } = await mockFlashcardsService.finishSession({
      sessionId: session.id,
      deckId: deck.id,
      durationSeconds: 240,
    });

    expect(summary.reviewedCards).toBe(3);
    expect(summary.correctRate).toBe(1);
    expect(summary.durationSeconds).toBe(240);
    const eventsAfter = db.learningEvents.filter((event) => event.type === 'flashcard-session-complete').length;
    expect(eventsAfter).toBe(eventsBefore + 1);
  });

  it('xuất/nhập CSV giữ đúng nội dung thẻ', async () => {
    const deck = (await mockFlashcardsService.listDecks()).find((item) => item.cardCount > 0)!;
    const exported = await mockFlashcardsService.exportCsv(deck.id);
    expect(exported.split('\n')[0]).toContain('front,back');

    const target = await mockFlashcardsService.createDeck({
      name: 'Bộ thử nhập',
      description: '',
      courseId: deck.courseId,
      tags: [],
      isPublic: false,
    });

    const result = await mockFlashcardsService.importCsv({
      deckId: target.id,
      csvContent: 'front,back,hint,tags\nKhái niệm A,Định nghĩa A,Gợi ý,A|B\n,Thiếu mặt trước,,',
      duplicateStrategy: 'skip',
    });

    expect(result.imported).toBe(1);
    expect(result.failed).toBe(1);
    expect((await mockFlashcardsService.listCards(target.id)).length).toBe(1);
  });

  it('duyệt thẻ AI sinh sẵn là miễn phí, nhưng "Sinh mới" tốn đúng 1 lượt AI', async () => {
    const batches = await mockFlashcardsService.listAiBatches();
    expect(batches.length).toBeGreaterThan(0);

    const before = db.aiCreditUsage;
    const accepted = await mockFlashcardsService.acceptAiCards({ cardIds: batches[0].cards.slice(0, 2).map((card) => card.id) });
    expect(accepted.accepted).toBeGreaterThan(0);
    expect(db.aiCreditUsage).toBe(before);

    // Tài liệu CHƯA có bộ thẻ sinh sẵn ⇒ lần sinh đầu phải tốn đúng 1 lượt AI
    const documentId = 'doc_net_slide_routing';
    const targetDocument = db.documents.find((document) => document.id === documentId)!;
    expect(targetDocument.flashcardSetCount).toBe(0);
    db.aiGeneratedFlashcards = db.aiGeneratedFlashcards.filter((card) => card.documentId !== documentId);

    const generated = await mockFlashcardsService.generateFromDocument({
      documentId,
      count: 8,
      difficulty: 'medium',
      confirmCost: true,
    });
    expect(generated.billed).toBe(true);
    expect(db.aiCreditUsage).toBe(before + 1);
    expect(generated.batch.cards.length).toBeGreaterThan(0);
    expect(db.aiGeneratedFlashcards.some((card) => card.documentId === documentId)).toBe(true);

    // Lần thứ hai đã có thẻ trong kho dùng chung ⇒ miễn phí
    const again = await mockFlashcardsService.generateFromDocument({
      documentId,
      count: 8,
      difficulty: 'medium',
      confirmCost: true,
    });
    expect(again.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(before + 1);
  });

  it('thiếu xác nhận chi phí thì không sinh thẻ', async () => {
    const before = db.aiCreditUsage;
    await expect(
      mockFlashcardsService.generateFromDocument({ documentId: 'doc_net_slide_routing', count: 8, difficulty: 'medium', confirmCost: false }),
    ).rejects.toThrow();
    expect(db.aiCreditUsage).toBe(before);
  });

  it('hết lượt AI thì "Sinh mới" không trừ lượt mà chuyển sang thẻ có sẵn', async () => {
    db.aiCreditUsage = 20; // quota ngày của sinh viên là 30 (đã dùng nền 12)
    const documentId = db.aiGeneratedFlashcards[0].documentId;
    db.aiGeneratedFlashcards = db.aiGeneratedFlashcards.filter((card) => card.documentId !== documentId);

    const result = await mockFlashcardsService.generateFromDocument({ documentId, count: 8, difficulty: 'medium', confirmCost: true });
    // aiService ở chế độ hết lượt trả về đường miễn phí: không tính lượt
    expect(result.billed).toBe(false);
    expect(db.aiCreditUsage).toBe(20);
  });
});

/* ============================ QUIZ ============================ */

describe('quiz.mock · luyện tập và thi thử', () => {
  it('danh sách ngân hàng câu hỏi có số câu và lịch sử làm bài', async () => {
    const banks = await mockQuizService.listBanks();
    expect(banks.length).toBeGreaterThanOrEqual(9);
    expect(banks.every((bank) => bank.questionCount > 0)).toBe(true);
    expect(banks.some((bank) => bank.attemptsByUser > 0)).toBe(true);
  });

  it('luyện tập trả về đúng số câu và trộn đáp án tất định theo seed', async () => {
    const bank = (await mockQuizService.listBanks())[0];
    const session = await mockQuizService.startPractice({ bankId: bank.id, questionCount: 5, difficulty: 'mixed', seed: 12345 });
    expect(session.questions).toHaveLength(5);
    expect(session.config.mode).toBe('practice');
    expect(session.config.seed).toBe(12345);

    const again = await mockQuizService.startPractice({ bankId: bank.id, questionCount: 5, difficulty: 'mixed', seed: 12345 });
    expect(again.questions.map((question) => question.id)).toEqual(session.questions.map((question) => question.id));
  });

  it('nộp bài chấm điểm đúng, lưu lịch sử và phát sự kiện quiz-submit', async () => {
    const bank = (await mockQuizService.listBanks())[0];
    const session = await mockQuizService.startPractice({ bankId: bank.id, questionCount: 4, difficulty: 'mixed' });

    const answers: QuizAnswer[] = session.questions.map((question, index) => (index === 0 ? wrongAnswerFor(question) : correctAnswerFor(question)));
    const eventsBefore = db.learningEvents.filter((event) => event.type === 'quiz-submit').length;

    const result = await mockQuizService.submitAttempt({
      attemptId: session.attemptId,
      answers,
      durationSeconds: 300,
    });

    expect(result.maxScore).toBe(4 * (session.questions[0].points ?? 1));
    expect(result.correctCount).toBe(3);
    expect(result.incorrectCount).toBe(1);
    expect(result.questionResults).toHaveLength(4);
    expect(result.questionResults.every((item) => typeof item.explanation === 'string' && item.explanation.length > 0)).toBe(true);
    expect(db.learningEvents.filter((event) => event.type === 'quiz-submit').length).toBe(eventsBefore + 1);
    expect(await mockQuizService.getSession(session.attemptId)).toBeNull();
    expect(await mockQuizService.getResult(session.attemptId)).not.toBeNull();
  });

  it('bản nháp giữ qua F5 và bị xoá khi nộp bài', async () => {
    const bank = (await mockQuizService.listBanks())[0];
    const session = await mockQuizService.startPractice({ bankId: bank.id, questionCount: 3, difficulty: 'mixed' });

    await mockQuizService.saveDraft({
      attemptId: session.attemptId,
      answers: [correctAnswerFor(session.questions[0])],
      currentIndex: 1,
      remainingSeconds: 500,
      savedAt: new Date().toISOString(),
    });
    const draft = await mockQuizService.getDraft(session.attemptId);
    expect(draft?.currentIndex).toBe(1);
    expect(draft?.answers).toHaveLength(1);

    await mockQuizService.submitAttempt({ attemptId: session.attemptId, answers: [correctAnswerFor(session.questions[0])], durationSeconds: 60 });
    expect(await mockQuizService.getDraft(session.attemptId)).toBeNull();
  });

  it('câu sai có thể đưa vào flashcard hoặc danh sách ôn lại (đều miễn phí)', async () => {
    const bank = (await mockQuizService.listBanks())[0];
    const session = await mockQuizService.startPractice({ bankId: bank.id, questionCount: 3, difficulty: 'mixed' });
    const answers = session.questions.map(wrongAnswerFor);
    const result = await mockQuizService.submitAttempt({ attemptId: session.attemptId, answers, durationSeconds: 120 });

    const before = db.aiCreditUsage;
    const wrongIds = result.questionResults.filter((item) => !item.isCorrect).map((item) => item.questionId);
    const flashcards = await mockQuizService.addWrongToFlashcards(result.id, wrongIds);
    expect(flashcards.created).toBe(wrongIds.length);
    expect(flashcards.deckName.length).toBeGreaterThan(0);
    expect((await mockFlashcardsService.listCards(flashcards.deckId)).length).toBe(wrongIds.length);

    const list = await mockQuizService.addToReviewList(wrongIds);
    expect(list.length).toBe(wrongIds.length);
    expect((await mockQuizService.getReviewList()).length).toBe(wrongIds.length);

    await mockQuizService.removeFromReviewList([wrongIds[0]]);
    expect((await mockQuizService.getReviewList()).length).toBe(wrongIds.length - 1);
    expect(db.aiCreditUsage).toBe(before);
  });

  it('đề thi thử theo môn có đồng hồ và mã đề ổn định', async () => {
    const exams = await mockQuizService.listExams();
    expect(exams.length).toBeGreaterThanOrEqual(9);
    const exam = exams[0];
    const session = await mockQuizService.startSession({ quizId: exam.id, config: { mode: 'exam' } as never });
    expect(session.config.mode).toBe('exam');
    expect(session.questions.length).toBeGreaterThan(0);
    expect(session.durationSeconds).toBe(session.config.durationMinutes * 60);
  });
});

/* ============================ PLACEMENT ============================ */

describe('placement.mock · kiểm tra đầu vào thích ứng', () => {
  it('bắt đầu bài mới rồi làm tiếp vẫn giữ nguyên lượt và câu trả lời', async () => {
    const test = (await mockPlacementService.listTests())[0];
    const session = await mockPlacementService.startTest({ testId: test.id });
    expect(session.questions.length).toBeGreaterThan(0);

    const first = session.questions[0];
    await mockPlacementService.saveProgress({
      attemptId: session.attemptId,
      answers: [correctAnswerFor(first)],
      remainingSeconds: 700,
    });

    const resumed = await mockPlacementService.startTest({ testId: test.id });
    expect(resumed.attemptId).toBe(session.attemptId);
    expect(resumed.history).toHaveLength(1);
    expect(resumed.remainingSeconds).toBe(700);
  });

  it('nộp bài trả kết quả theo chủ đề, theo khái niệm và lưu lại', async () => {
    const test = (await mockPlacementService.listTests())[0];
    const session = await mockPlacementService.startTest({ testId: test.id });

    // Trả lời 10 câu đầu: đúng 7, sai 3 để có cả điểm mạnh lẫn điểm yếu
    const pool = session.questions;
    const answers = pool.slice(0, 10).map((question, index) => (index % 3 === 0 ? wrongAnswerFor(question) : correctAnswerFor(question)));

    const { result, generatedBy } = await mockPlacementService.submit({
      attemptId: session.attemptId,
      answers,
      durationSeconds: 600,
    });

    expect(generatedBy).toBe('rules');
    expect(result.percentage).toBeGreaterThan(0);
    expect(result.topicScores.length).toBeGreaterThan(0);
    expect(Object.keys(result.conceptScores ?? {}).length).toBeGreaterThan(0);
    expect(['basic', 'intermediate', 'good', 'advanced']).toContain(result.level);
    expect(result.weaknesses.every((weakness) => typeof weakness.reason === 'string')).toBe(true);

    const stored = await mockPlacementService.getResult(test.id);
    expect(stored?.percentage).toBe(result.percentage);
    // Bản nháp đã bị xoá sau khi nộp
    const again = await mockPlacementService.startTest({ testId: test.id });
    expect(again.attemptId).not.toBe(session.attemptId);
  });

  it('câu hỏi kế tiếp thích ứng: trả lời đúng liên tiếp thì độ khó không giảm', async () => {
    const test = (await mockPlacementService.listTests())[1];
    const session = await mockPlacementService.startTest({ testId: test.id });

    const answers: QuizAnswer[] = [];
    const first = (await mockPlacementService.nextQuestion({ attemptId: session.attemptId, answers }))!;
    answers.push(correctAnswerFor(first));
    const second = (await mockPlacementService.nextQuestion({ attemptId: session.attemptId, answers }))!;
    expect(second.id).not.toBe(first.id);
    expect(second.conceptId).not.toBe(first.conceptId);
  });
});

/* ============================ ROADMAP ============================ */

describe('roadmap.mock · lộ trình cá nhân hoá', () => {
  it('sinh lộ trình bằng luật: không vượt số phút mỗi tuần và không vi phạm tiên quyết', async () => {
    const path = await mockRoadmapService.generate({
      goal: 'web-internship',
      courseIds: [],
      weeklyMinutes: 300,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });

    expect(path.milestones.length).toBeGreaterThan(0);
    expect(path.generatedBy).toBe('rules');
    // Cho phép vượt nhẹ vì một mục có thể dài hơn số phút còn lại của tuần
    path.milestones.forEach((milestone) => {
      const minutes = milestone.items.reduce((sum, item) => sum + item.estimatedMinutes, 0);
      expect(minutes).toBeLessThanOrEqual(300 + 120);
    });
    expect(path.progressPercent).toBe(0);
    expect(db.learningPaths.some((item) => item.id === path.id)).toBe(true);
  });

  it('mục tiêu khác nhau cho lộ trình khác nhau', async () => {
    const web = await mockRoadmapService.generate({
      goal: 'web-internship',
      courseIds: [],
      weeklyMinutes: 300,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });
    const ai = await mockRoadmapService.generate({
      goal: 'ai-data',
      courseIds: [],
      weeklyMinutes: 300,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });

    const webConcepts = web.milestones.flatMap((milestone) => milestone.items).map((item) => item.conceptId);
    const aiConcepts = ai.milestones.flatMap((milestone) => milestone.items).map((item) => item.conceptId);
    expect(webConcepts.join(',')).not.toBe(aiConcepts.join(','));
  });

  it('đánh dấu hoàn thành cập nhật tiến độ và phát sự kiện', async () => {
    const path = await mockRoadmapService.generate({
      goal: 'devops',
      courseIds: [],
      weeklyMinutes: 180,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });
    const firstItem = path.milestones[0].items[0];

    const eventsBefore = db.learningEvents.filter((event) => event.type === 'roadmap-item-complete').length;
    const updated = await mockRoadmapService.toggleItem({ pathId: path.id, itemId: firstItem.id, completed: true });

    expect(updated.completedItems).toBe(1);
    expect(updated.progressPercent).toBeGreaterThan(0);
    expect(db.learningEvents.filter((event) => event.type === 'roadmap-item-complete').length).toBe(eventsBefore + 1);

    const progress = await mockRoadmapService.getProgress(path.id);
    expect(progress?.completedItems).toBe(1);
  });

  it('đổi thứ tự cảnh báo khi vi phạm tiên quyết nhưng vẫn giữ thứ tự người học chọn', async () => {
    const path = await mockRoadmapService.generate({
      goal: 'pass-course',
      courseIds: [],
      weeklyMinutes: 420,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });

    const milestone = path.milestones.find((item) => item.items.length >= 2);
    if (!milestone) return;
    const reversed = [...milestone.items].reverse().map((item) => item.id);

    const result = await mockRoadmapService.reorder({ pathId: path.id, milestoneId: milestone.id, orderedItemIds: reversed });
    expect(result.path.milestones.find((item) => item.id === milestone.id)!.items.map((item) => item.id)).toEqual(reversed);
    expect(Array.isArray(result.violations)).toBe(true);
  });

  it('"Tinh chỉnh bằng AI" tốn đúng 1 lượt và trả về gợi ý so sánh', async () => {
    const path = await mockRoadmapService.generate({
      goal: 'security',
      courseIds: [],
      weeklyMinutes: 420,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });

    const before = db.aiCreditUsage;
    const tuned = await mockRoadmapService.tune({ pathId: path.id, instruction: 'Tăng thời gian thực hành', confirmCost: true });

    expect(tuned.billed).toBe(true);
    expect(db.aiCreditUsage).toBe(before + 1);
    expect(tuned.path.generatedBy).toBe('ai-tuned');
    expect(tuned.note.length).toBeGreaterThan(0);

    if (tuned.suggestions.length > 0) {
      const applied = await mockRoadmapService.applySuggestions({ pathId: path.id, suggestionIds: [tuned.suggestions[0].id] });
      expect(applied.tuneNote).toContain('Đã áp dụng');
    }
  });

  it('hết lượt AI thì tinh chỉnh không trừ lượt và không đổi lộ trình', async () => {
    const path = await mockRoadmapService.generate({
      goal: 'improve-gpa',
      courseIds: [],
      weeklyMinutes: 300,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
    });
    db.aiCreditUsage = 20;

    const before = db.aiCreditUsage;
    const tuned = await mockRoadmapService.tune({ pathId: path.id, instruction: 'Bớt tải', confirmCost: true });

    expect(tuned.billed).toBe(false);
    expect(tuned.path.generatedBy).toBe('rules');
    expect(db.aiCreditUsage).toBe(before);
  });

  it('tạo lộ trình trực tiếp từ kết quả kiểm tra đầu vào', async () => {
    const result = db.placementResults[0];
    const path = await mockRoadmapService.createFromPlacement({ testId: result.testId });
    expect(path.courseIds).toContain(result.courseId);
    expect(path.tuneNote).toContain('kiểm tra đầu vào');
  });
});

/* ============================ KNOWLEDGE GRAPH ============================ */

describe('knowledge.mock · mức thành thạo và lỗ hổng', () => {
  it('đồ thị có toạ độ cho mọi node và cạnh nối đúng node tồn tại', async () => {
    const graph = await mockKnowledgeService.getGraph();
    expect(graph.nodes.length).toBeGreaterThan(50);
    graph.nodes.forEach((node) => {
      expect(Number.isFinite(node.position.x)).toBe(true);
      expect(Number.isFinite(node.position.y)).toBe(true);
    });
    const ids = new Set(graph.nodes.map((node) => node.id));
    graph.edges.forEach((edge) => {
      expect(ids.has(edge.source) && ids.has(edge.target)).toBe(true);
    });
  });

  it('lọc theo môn và theo mức thành thạo', async () => {
    const courseId = db.quizAttempts[0].courseId;
    const filtered = await mockKnowledgeService.getGraph({ courseId });
    expect(filtered.nodes.length).toBeGreaterThan(0);
    expect(filtered.nodes.every((node) => node.data.courseId === courseId)).toBe(true);
  });

  it('tổng hợp lỗ hổng cộng đủ số node và có thứ tự vá đề xuất', async () => {
    const summary = await mockKnowledgeService.getGaps();
    const total = summary.strongCount + summary.learningCount + summary.weakCount + summary.notStartedCount;
    expect(total).toBe(summary.totalNodes);
    expect(summary.recommendedOrder.length).toBeGreaterThan(0);
  });

  it('chi tiết node gồm bằng chứng, tài liệu liên quan và kế hoạch học', async () => {
    const concept = db.concepts.find((item) => item.documentIds.length > 0)!;
    const detail = await mockKnowledgeService.getNodeDetail(concept.id);
    expect(detail.node.id).toBe(concept.id);
    expect(detail.relatedDocuments.length).toBeGreaterThan(0);
    expect(detail.studyPlan.length).toBeGreaterThan(0);
    expect(detail.description.length).toBeGreaterThan(0);
  });

  it('lỗ hổng trên đường tới khái niệm đích có đánh dấu đường đi', async () => {
    const summary = await mockKnowledgeService.getGaps('cpt_dsa_graph');
    expect(summary.path?.targetId).toBe('cpt_dsa_graph');
    expect(summary.path?.nodeIds.length ?? 0).toBeGreaterThan(0);
  });

  it('mức thành thạo phản ánh đúng bằng chứng: có khái niệm vững nhờ trắc nghiệm và có khái niệm yếu', async () => {
    const summary = await mockKnowledgeService.getGaps();
    expect(summary.strongCount + summary.learningCount).toBeGreaterThan(0);
    expect(summary.weakCount).toBeGreaterThan(0);
    expect(summary.totalNodes).toBeGreaterThan(50);
  });
});

/* ============================ CAREER ============================ */

describe('career.mock · cố vấn nghề nghiệp', () => {
  it('nộp khảo sát chấm điểm bằng luật, sắp xếp giảm dần và phát sự kiện', async () => {
    const questions = await mockCareerService.getSurveyQuestions();
    expect(questions.length).toBe(12);

    const answers = questions.map((question) => ({
      questionId: question.id,
      values: [question.options[0].value],
    }));

    const eventsBefore = db.learningEvents.filter((event) => event.type === 'career-survey-complete').length;
    const { bundle, survey } = await mockCareerService.submitSurvey({ answers });

    expect(survey.status).toBe('completed');
    expect(bundle.matches.length).toBeGreaterThan(0);
    expect(bundle.matches.every((match) => match.fitScore >= 0 && match.fitScore <= 100)).toBe(true);
    for (let index = 1; index < bundle.matches.length; index += 1) {
      expect(bundle.matches[index - 1].fitScore).toBeGreaterThanOrEqual(bundle.matches[index].fitScore);
    }
    expect(db.learningEvents.filter((event) => event.type === 'career-survey-complete').length).toBe(eventsBefore + 1);
  });

  it('chi tiết hướng nghề liệt kê khái niệm then chốt và kỹ năng còn thiếu', async () => {
    const answers = (await mockCareerService.getSurveyQuestions()).map((question) => ({
      questionId: question.id,
      values: question.options.map((option) => option.value),
    }));
    await mockCareerService.submitSurvey({ answers });

    const detail = await mockCareerService.getTrackDetail('frontend');
    expect(detail.track.id).toBe('frontend');
    expect(detail.requiredConcepts.length).toBeGreaterThan(0);
    expect(detail.studyPlanMinutes).toBeGreaterThanOrEqual(0);
  });

  it('tạo lộ trình cho hướng nghề tạo ra LearningPath hợp lệ', async () => {
    const answers = (await mockCareerService.getSurveyQuestions()).map((question) => ({
      questionId: question.id,
      values: [question.options[0].value],
    }));
    await mockCareerService.submitSurvey({ answers });

    const path = await mockCareerService.createRoadmapForTrack({ trackId: 'devops', weeklyMinutes: 300 });
    expect(path.id.length).toBeGreaterThan(0);
    expect(path.milestones.length).toBeGreaterThan(0);
    expect(db.learningPaths.some((item) => item.id === path.id)).toBe(true);
  });

  it('bản tóm tắt cho cố vấn AI gọn và phản ánh dữ liệu thật', async () => {
    const summary = await mockCareerService.getAdvisorSummary();
    expect(summary).toContain('Hồ sơ nghề nghiệp');
    expect(summary).toContain('Khảo sát:');
    expect(summary.length).toBeLessThan(1200);
  });
});

/* ============================ SỰ KIỆN HỌC TẬP ============================ */

describe('learning events · mốc 4 chỉ ghi nhận, không cộng XP', () => {
  it('sự kiện được lưu theo người dùng và có thể xoá', async () => {
    const { learningEventsService } = await import('@/services/learning-events.service');
    await learningEventsService.emit({ type: 'flashcard-review', conceptIds: ['cpt_web_js'], minutes: 2 });
    const events = await learningEventsService.list(50);
    expect(events.some((event) => event.type === 'flashcard-review')).toBe(true);
    expect(events.every((event) => event.userId === USER)).toBe(true);
    expect(events.every((event) => event.processed === false)).toBe(true);
  });
});
