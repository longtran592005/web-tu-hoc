import { createId } from '@/lib/id';
import { cooldownRemainingMs } from '@/lib/judge';
import {
  computeMastery,
  type CardEvidence,
  type CodeEvidence,
  type CoverageEvidence,
  type PlacementEvidence,
  type QuizEvidence,
} from '@/lib/mastery';
import { isAnswerCorrect } from '@/lib/quiz-scoring';
import { isDue, isMasteredCard, isNewCard } from '@/lib/sm2';
import { vnDateKey } from '@/lib/vn-date';
import type {
  CodeLanguage,
  CodeProblem,
  ConceptMastery,
  DifficultyLevel,
  Flashcard,
  FlashcardDeck,
  ID,
  ISODateString,
  LearningEvent,
  LearningEventType,
  ProblemDraft,
} from '@/types';
import { db, resetMockDb } from './db';
import { mockConcepts, mockConceptRelations } from './data/concepts';
import { findMockQuestion, mockQuestions } from './data/questions';
import { mockCodeProblems } from './data/code';
import { defaultFlashcardPreferences } from './data/learning';
import {
  clearAllLearningSnapshots,
  clearAllSusSnapshots,
  clearLeaderboardAnonymity,
  clearSharedSnapshot,
  isLearningPersistenceEnabled,
  loadLearningSnapshot,
  loadSharedSnapshot,
  recordEventForUser,
  saveLearningSnapshot,
  saveSharedSnapshot,
  type PersistedCodeProblemState,
  type PersistedEssayDraft,
  type PersistedLearningSnapshot,
  type PersistedPlacementDraft,
  type PersistedPlaygroundDraft,
} from './persistence';

/**
 * Kho trạng thái **học tập thích ứng** của mốc 4 (mục 0 của đặc tả).
 *
 * Vai trò: gom mọi thứ mà sáu dịch vụ mốc 4 dùng chung —
 *   • nạp/lưu trạng thái theo `userId` (`alh:learning-state:<userId>`),
 *   • ghép bằng chứng từ nhiều nguồn thành mức thành thạo (`lib/mastery.ts`),
 *   • tính lại thống kê bộ thẻ, bản đồ khái niệm ↔ bộ thẻ,
 *   • dựng sẵn các chỉ số dùng lại ở Dashboard, Ctrl+K và cố vấn AI.
 *
 * Nguyên tắc: chế độ API thật **không** dùng localStorage — server là nguồn sự thật.
 */

let hydratedUserId: string | null = null;

function currentUserId(): ID {
  return db.currentUserId;
}

/* ============================ NẠP / LƯU TRẠNG THÁI ============================ */

function applySnapshot(snapshot: PersistedLearningSnapshot): void {
  db.decks = snapshot.decks;
  db.flashcards = snapshot.flashcards;
  db.flashcardReviews = snapshot.reviews;
  db.flashcardPreferences = snapshot.preferences ?? { ...defaultFlashcardPreferences };
  db.acceptedAiCardIds = snapshot.acceptedAiCardIds ?? [];
  db.quizAttempts = snapshot.quizAttempts ?? [];
  db.quizDrafts = snapshot.quizDrafts ?? {};
  db.placementDrafts = snapshot.placementDrafts ?? {};
  db.placementResults = snapshot.placementResults ?? [];
  db.learningPaths = snapshot.learningPaths ?? [];
  db.careerSurveys = snapshot.careerSurveys ?? [];
  db.careerMatches = snapshot.careerMatches ?? [];
  db.learningEvents = snapshot.learningEvents ?? [];

  /* ----- Mốc 6: trạng thái trò chơi hoá + công cụ cá nhân ----- */
  db.gamificationByUser = snapshot.gamificationByUser ?? {};
  db.gamification = db.gamificationByUser[currentUserId()] ?? null;
  db.notes = snapshot.notes ?? [];
  db.personalCalendarEvents = snapshot.personalCalendarEvents ?? [];
  db.pomodoroSessions = snapshot.pomodoroSessions ?? [];
  if (snapshot.pomodoroSettings) db.pomodoroSettings = snapshot.pomodoroSettings;
  db.searchHistory = snapshot.searchHistory ?? [];

  /* ----- Mốc 5: snapshot cũ không có các trường này nên luôn dùng giá trị mặc định ----- */
  db.codeProblemStates = Object.fromEntries(
    (snapshot.codeProblemStates ?? []).map((state) => [state.problemId, state]),
  );
  db.codeSubmissions = snapshot.codeSubmissions ?? [];
  db.codeDrafts = snapshot.codeDrafts ?? {};
  db.codeExplainCache = snapshot.codeExplainCache ?? [];
  db.playgroundDraft = snapshot.playgroundDraft ?? null;
  db.essayDrafts = snapshot.essayDrafts ?? {};
  /* Bài tự luận + tệp đính kèm là dữ liệu DÙNG CHUNG (giảng viên chấm bài của sinh
     viên) nên KHÔNG nạp từ snapshot theo tài khoản; xem `applySharedSnapshot()`. */
}

/** Nạp kho bản ghi dùng chung (bài tự luận) — luôn gọi sau `applySnapshot()` */
function applySharedSnapshot(): void {
  const shared = loadSharedSnapshot();
  if (!shared) return;
  db.essaySubmissions = shared.essaySubmissions;
  db.essayAttachments = shared.essayAttachments;
  /* Mốc 6.1: cộng đồng cũng là dữ liệu DÙNG CHUNG nhưng `applySharedSnapshot`
     trước đây chỉ nạp bài tự luận — bài hỏi/đáp trên diễn đàn, nhóm, đóng góp
     do A tạo biến mất ngay khi B/GV tải lại trang ("Không tìm thấy câu hỏi…"). */
  if (shared.forumThreads) db.forumThreads = shared.forumThreads;
  if (shared.forumAnswers) db.forumAnswers = shared.forumAnswers;
  if (shared.forumVotes) db.forumVotes = shared.forumVotes;
  if (shared.studyGroups) db.studyGroups = shared.studyGroups;
  if (shared.groupMessages) db.groupMessages = shared.groupMessages;
  if (shared.contributions) db.contributions = shared.contributions;
  if (shared.moderationReports) db.moderationReports = shared.moderationReports;
}

/** Nạp trạng thái học tập của người dùng hiện tại (chỉ một lần cho mỗi tài khoản) */
export function ensureLearningHydrated(): void {
  const userId = currentUserId();
  if (hydratedUserId === userId) return;
  hydratedUserId = userId;

  if (!isLearningPersistenceEnabled()) return;
  const snapshot = loadLearningSnapshot(userId);
  if (snapshot) applySnapshot(snapshot);
  applySharedSnapshot();
}

/**
 * **Ghi sự kiện học tập cho một người cụ thể** (mốc 6, mục 1/3).
 *
 * Dùng cho hành động của người A mang lại XP cho người B (giảng viên duyệt
 * đóng góp, người hỏi chọn đáp án của người B). Sự kiện được:
 *  - thêm vào `db.learningEvents` nếu người nhận đang hoạt động;
 *  - luôn ghi vào snapshot bền theo **người nhận** để khi họ mở lại trang
 *    (nạp snapshot của mình) động cơ XP nhìn thấy và tính thưởng đúng một lần.
 */
export function emitLearningEventFor(
  type: LearningEventType,
  payload: Record<string, string | number | boolean>,
  options?: { userId?: ID },
): LearningEvent {
  ensureLearningHydrated();
  const userId = options?.userId ?? currentUserId();
  const event: LearningEvent = {
    id: makeId('lev'),
    type,
    userId,
    conceptIds: [],
    payload,
    occurredAt: new Date().toISOString(),
    processed: false,
  };
  if (userId === db.currentUserId) {
    db.learningEvents = [...db.learningEvents, event];
  }
  recordEventForUser(userId, event);
  return event;
}

/** Ghi trạng thái học tập hiện tại xuống localStorage (chế độ mock) */
export function persistLearning(): void {
  if (!isLearningPersistenceEnabled()) return;
  ensureLearningHydrated();
  saveLearningSnapshot({
    version: 1,
    userId: currentUserId(),
    decks: db.decks,
    flashcards: db.flashcards,
    reviews: db.flashcardReviews,
    preferences: db.flashcardPreferences,
    acceptedAiCardIds: db.acceptedAiCardIds,
    quizAttempts: db.quizAttempts,
    quizDrafts: db.quizDrafts,
    placementDrafts: db.placementDrafts,
    placementResults: db.placementResults,
    learningPaths: db.learningPaths,
    careerSurveys: db.careerSurveys,
    careerMatches: db.careerMatches,
    learningEvents: db.learningEvents,
    codeProblemStates: Object.values(db.codeProblemStates),
    codeSubmissions: db.codeSubmissions,
    codeDrafts: db.codeDrafts,
    codeExplainCache: db.codeExplainCache,
    playgroundDraft: db.playgroundDraft,
    essayDrafts: db.essayDrafts,
    /* ----- Mốc 6 ----- */
    gamificationByUser: db.gamificationByUser,
    notes: db.notes,
    personalCalendarEvents: db.personalCalendarEvents,
    pomodoroSessions: db.pomodoroSessions,
    pomodoroSettings: db.pomodoroSettings,
    searchHistory: db.searchHistory,
    savedAt: new Date().toISOString(),
  });
  /* Bài tự luận + dữ liệu cộng đồng là dữ liệu dùng chung giữa mọi vai trò */
  saveSharedSnapshot({
    essaySubmissions: db.essaySubmissions,
    essayAttachments: db.essayAttachments,
    forumThreads: db.forumThreads,
    forumAnswers: db.forumAnswers,
    forumVotes: db.forumVotes,
    studyGroups: db.studyGroups,
    groupMessages: db.groupMessages,
    contributions: db.contributions,
    moderationReports: db.moderationReports,
  });
}

/** Đặt lại toàn bộ dữ liệu học tập của demo (nút trong Cài đặt, chỉ chế độ mock) */
export function resetLearningDemoData(): void {
  clearAllLearningSnapshots();
  clearSharedSnapshot();
  clearLeaderboardAnonymity(); // mốc 6.1: kho tuỳ chọn ẩn danh dùng chung cũng phải xoá cùng bộ
  clearAllSusSnapshots(); // mốc 7a: khảo sát SUS reset cùng bộ dữ liệu demo
  hydratedUserId = null;
  resetMockDb();
}

/** Cho unit test chủ động làm mới trạng thái đã nạp */
export function __resetLearningHydrationForTests(): void {
  hydratedUserId = null;
}

/* ============================ BẢN ĐỒ KHÁI NIỆM ============================ */

export const conceptById: Map<ID, (typeof mockConcepts)[number]> = new Map(
  mockConcepts.map((concept) => [concept.id, concept]),
);

export const questionById: Map<ID, ReturnType<typeof findMockQuestion>> = new Map(
  mockQuestions.map((question) => [question.id, question]),
);

/** Bộ thẻ ↔ khái niệm: khai báo ở `concept.deckIds` nên đây là phép ghép chuẩn */
export const conceptIdByDeckId: Record<ID, ID> = mockConcepts.reduce((accumulator, concept) => {
  concept.deckIds.forEach((deckId) => {
    accumulator[deckId] = concept.id;
  });
  return accumulator;
}, {} as Record<ID, ID>);

/** Khái niệm ↔ tài liệu/video (khoá là `resourceId` trong `readingProgress`/`videoProgress`) */
const conceptIdsByResourceId: Record<ID, ID[]> = mockConcepts.reduce((accumulator, concept) => {
  concept.documentIds.forEach((documentId) => {
    accumulator[documentId] = [...(accumulator[documentId] ?? []), concept.id];
  });
  return accumulator;
}, {} as Record<ID, ID[]>);

export function conceptIdsOfResource(resourceId: ID): ID[] {
  return conceptIdsByResourceId[resourceId] ?? [];
}

/* ============================ BẰNG CHỨNG CHO MỨC THÀNH THẠO ============================ */

/** Độ chính xác trắc nghiệm theo khái niệm, gộp theo từng lượt làm (đã hoàn thành) */
export function quizEvidenceRows(): QuizEvidence[] {
  const rows: QuizEvidence[] = [];
  db.quizAttempts
    .filter((attempt) => attempt.status === 'submitted')
    .forEach((attempt) => {
      const occurredAt = attempt.submittedAt ?? attempt.startedAt;
      const buckets = new Map<ID, { correct: number; total: number }>();

      attempt.answers.forEach((answer) => {
        const question = questionById.get(answer.questionId);
        if (!question?.conceptId) return;
        const bucket = buckets.get(question.conceptId) ?? { correct: 0, total: 0 };
        bucket.total += 1;
        if (isAnswerCorrect(question, answer)) bucket.correct += 1;
        buckets.set(question.conceptId, bucket);
      });

      buckets.forEach((bucket, conceptId) => {
        rows.push({ conceptId, correct: bucket.correct, total: bucket.total, occurredAt });
      });
    });
  return rows;
}

/** Điểm bài kiểm tra đầu vào theo khái niệm */
export function placementEvidenceRows(): PlacementEvidence[] {
  const rows: PlacementEvidence[] = [];
  db.placementResults.forEach((result) => {
    Object.entries(result.conceptScores ?? {}).forEach(([conceptId, percentage]) => {
      rows.push({ conceptId, percentage, occurredAt: result.completedAt });
    });
  });
  return rows;
}

/** Tỉ lệ ôn thẻ thành công theo khái niệm */
export function cardEvidenceRows(): CardEvidence[] {
  const rows: CardEvidence[] = [];
  Object.entries(conceptIdByDeckId).forEach(([deckId, conceptId]) => {
    const cards = db.flashcards.filter((card) => card.deckId === deckId);
    const reviews = cards.reduce((sum, card) => sum + card.sm2.totalReviews, 0);
    const correct = cards.reduce((sum, card) => sum + card.sm2.correctReviews, 0);
    const lastReviewedAt = cards
      .map((card) => card.sm2.lastReviewedAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1);
    if (reviews === 0) return;
    rows.push({ conceptId, reviews, correct, lastReviewedAt });
  });
  return rows;
}

/** Tỉ lệ học xong tài liệu/video quy về từng khái niệm */
export function coverageEvidenceRows(): CoverageEvidence[] {
  const best = new Map<ID, { ratio: number; lastActivityAt?: string }>();

  const push = (resourceId: ID, coveragePercent: number, lastActivityAt?: string) => {
    const ratio = Math.max(0, Math.min(1, coveragePercent / 100));
    conceptIdsOfResource(resourceId).forEach((conceptId) => {
      const current = best.get(conceptId);
      if (!current || ratio > current.ratio) {
        best.set(conceptId, { ratio, lastActivityAt: lastActivityAt ?? current?.lastActivityAt });
      }
    });
  };

  db.readingProgress.forEach((progress) => push(progress.resourceId, progress.coveragePercent, progress.updatedAt));
  db.videoProgress.forEach((progress) => push(progress.videoId, progress.coveragePercent, progress.lastWatchedAt));

  return [...best.entries()].map(([conceptId, value]) => ({
    conceptId,
    coverageRatio: value.ratio,
    lastActivityAt: value.lastActivityAt,
  }));
}

/* ============================ MỐC 5: BẰNG CHỨNG TỪ BÀI CODE ============================ */

/** Số bài code gắn với mỗi khái niệm (mẫu số của `solvedRatio`) */
export const codeProblemCountByConcept: Record<ID, number> = mockCodeProblems.reduce(
  (accumulator, problem) => {
    accumulator[problem.conceptId] = (accumulator[problem.conceptId] ?? 0) + 1;
    return accumulator;
  },
  {} as Record<ID, number>,
);

/** Một dòng bằng chứng cho mỗi khái niệm có bài code */
export function codeEvidenceRows(): CodeEvidence[] {
  ensureLearningHydrated();
  const byConcept = new Map<ID, CodeEvidence>();

  mockCodeProblems.forEach((problem) => {
    const state = db.codeProblemStates[problem.id];
    const attempts = state?.attemptCount ?? 0;
    const solved = state?.status === 'solved' ? 1 : 0;
    if (attempts === 0 && solved === 0 && !state?.solutionViewed) return;

    const current = byConcept.get(problem.conceptId) ?? {
      conceptId: problem.conceptId,
      attempts: 0,
      solved: 0,
      totalProblems: codeProblemCountByConcept[problem.conceptId] ?? 1,
      solutionViewed: false,
      lastActivityAt: undefined,
    };
    current.attempts += attempts;
    current.solved += solved;
    current.solutionViewed = current.solutionViewed || Boolean(state?.solutionViewed);
    const activity = state?.lastSubmittedAt ?? state?.solvedAt;
    if (activity && (!current.lastActivityAt || activity > current.lastActivityAt)) {
      current.lastActivityAt = activity;
    }
    byConcept.set(problem.conceptId, current);
  });

  return [...byConcept.values()];
}

/** Trạng thái luyện tập của một bài (mặc định "chưa làm") */
export function codeProblemStateOf(problemId: ID): PersistedCodeProblemState {
  ensureLearningHydrated();
  return (
    db.codeProblemStates[problemId] ?? {
      problemId,
      status: 'not-started',
      attemptCount: 0,
      hintsUsed: [],
      solutionViewed: false,
    }
  );
}

export function saveCodeProblemState(state: PersistedCodeProblemState): void {
  ensureLearningHydrated();
  db.codeProblemStates = { ...db.codeProblemStates, [state.problemId]: state };
  persistLearning();
}

/** Ghép trạng thái người dùng vào dữ liệu bài tĩnh để trả cho giao diện */
export function withUserState(problem: CodeProblem, lastSubmittedAt?: string): CodeProblem {
  const state = codeProblemStateOf(problem.id);
  const hintsUsed = state.hintsUsed.map((usage) => usage.level).sort((a, b) => a - b);
  const nextHintLevel = ([1, 2, 3] as const).find((level) => !hintsUsed.includes(level)) ?? null;
  const cooldownSeconds = cooldownSecondsFrom(lastSubmittedAt);

  /* Bỏ mọi trường lời giải khỏi payload mặc định. Chỉ API dành cho giảng viên
     (`getProblemForTeacher`) hoặc `getSolution` sau khi đủ điều kiện mới thêm lại. */
  const publicProblem: Record<string, unknown> = { ...problem };
  delete publicProblem.solutionCode;
  delete publicProblem.solutionApproach;

  return {
    ...(publicProblem as unknown as CodeProblem),
    /* Giữ đúng kiểu dữ liệu nhưng tuyệt đối không trả nội dung lời giải. */
    solutionCode: [],
    solutionApproach: '',
    userStatus: state.status,
    userAttemptCount: state.attemptCount,
    userBestScore: state.bestScore,
    userSolvedAt: state.solvedAt,
    hintsUsed,
    solutionViewed: state.solutionViewed,
    nextHintLevel,
    canViewSolution: state.solutionViewed || state.attemptCount >= problem.minSubmissionsForSolution,
    cooldownSeconds,
    /* Mốc 5 (mục 7): gợi ý tầng 3 CHÍNH LÀ lời giải nên không đi ra giao diện cùng
       hai gợi ý đầu; lời giải chỉ được cấp qua `codeService.getSolution()` sau khi
       người học đã đủ điều kiện (đã mở Gợi ý 2 + đủ số lần nộp). */
    hints: problem.hints.filter((hint) => hint.level !== 3),
  };
}

/** Số giây còn lại trước khi được nộp tiếp — tính thuần từ lần nộp gần nhất */
function cooldownSecondsFrom(lastSubmittedAt?: string): number {
  return Math.ceil(cooldownRemainingMs(lastSubmittedAt) / 1_000);
}

/* ============================ MỐC 5: BẢN NHÁP ============================ */

export function codeDraftKey(problemId: ID, language: CodeLanguage): string {
  return `${problemId}:${language}`;
}

export function readCodeDraft(problemId: ID, language: CodeLanguage): ProblemDraft | undefined {
  ensureLearningHydrated();
  return db.codeDrafts[codeDraftKey(problemId, language)];
}

export function saveCodeDraft(draft: ProblemDraft): void {
  ensureLearningHydrated();
  db.codeDrafts = { ...db.codeDrafts, [codeDraftKey(draft.problemId, draft.language)]: draft };
  persistLearning();
}

export function clearCodeDraft(problemId: ID, language: CodeLanguage): void {
  ensureLearningHydrated();
  const next = { ...db.codeDrafts };
  delete next[codeDraftKey(problemId, language)];
  db.codeDrafts = next;
  persistLearning();
}

export function readPlaygroundDraft(): PersistedPlaygroundDraft | null {
  ensureLearningHydrated();
  return db.playgroundDraft;
}

export function savePlaygroundDraft(draft: PersistedPlaygroundDraft): void {
  ensureLearningHydrated();
  db.playgroundDraft = draft;
  persistLearning();
}

export function readEssayDraft(assignmentId: ID): PersistedEssayDraft | undefined {
  ensureLearningHydrated();
  return db.essayDrafts[assignmentId];
}

export function saveEssayDraft(draft: PersistedEssayDraft): void {
  ensureLearningHydrated();
  db.essayDrafts = { ...db.essayDrafts, [draft.assignmentId]: draft };
  persistLearning();
}

export function clearEssayDraft(assignmentId: ID): void {
  ensureLearningHydrated();
  const next = { ...db.essayDrafts };
  delete next[assignmentId];
  db.essayDrafts = next;
  persistLearning();
}

/* ============================ MỨC THÀNH THẠO (GHÉP BẰNG CHỨNG) ============================ */

/** Mức thành thạo của **mọi** khái niệm (hàm thuần `lib/mastery.ts` + bằng chứng đã ghép) */
export function masteryMap(now: Date = new Date()): Record<ID, ConceptMastery> {
  ensureLearningHydrated();
  return computeMastery(
    {
      concepts: mockConcepts,
      quizEvidence: quizEvidenceRows(),
      placementEvidence: placementEvidenceRows(),
      cardEvidence: cardEvidenceRows(),
      coverageEvidence: coverageEvidenceRows(),
      codeEvidence: codeEvidenceRows(),
    },
    now,
  );
}

/** Số khái niệm cần vá trước (gợi ý trên Dashboard, không tốn AI) */
export function topWeakConceptIds(limit = 3, now: Date = new Date()): ID[] {
  const mastery = masteryMap(now);
  return Object.values(mastery)
    .filter((item) => item.level === 'weak' || item.level === 'not-started')
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((item) => item.conceptId);
}

/* ============================ THỐNG KÊ BỘ THẺ ============================ */

/** Tính lại `cardCount/dueCount/newCount/learningCount/masteredCount` cho một bộ thẻ */
export function recomputeDeckStats(deckId: ID, now: Date = new Date()): FlashcardDeck | undefined {
  const deck = db.decks.find((item) => item.id === deckId);
  if (!deck) return undefined;

  const cards = db.flashcards.filter((card) => card.deckId === deckId && !card.suspended);
  deck.cardCount = cards.length;
  deck.newCount = cards.filter((card) => isNewCard(card.sm2)).length;
  deck.learningCount = cards.filter((card) => !isNewCard(card.sm2) && !isMasteredCard(card.sm2)).length;
  deck.masteredCount = cards.filter((card) => isMasteredCard(card.sm2)).length;
  deck.dueCount = cards.filter((card) => !isNewCard(card.sm2) && isDue(card.sm2, now)).length;
  deck.updatedAt = new Date().toISOString();
  return deck;
}

/** Tính lại thống kê cho mọi bộ thẻ đang có */
export function recomputeAllDeckStats(now: Date = new Date()): void {
  db.decks.forEach((deck) => recomputeDeckStats(deck.id, now));
}

/** Tổng số thẻ tới hạn (dùng cho chip trên Topbar và thẻ Dashboard) */
export function totalDueCards(now: Date = new Date()): number {
  recomputeAllDeckStats(now);
  return db.decks.reduce((sum, deck) => sum + deck.dueCount, 0);
}

/* ============================ TIỆN ÍCH DÙNG CHUNG ============================ */

export function makeId(prefix: string): ID {
  return createId(prefix);
}

export function todayKey(now: Date = new Date()): string {
  return vnDateKey(now);
}

export function difficultyFromScore(score: number | null): DifficultyLevel {
  if (score === null) return 'medium';
  if (score >= 70) return 'easy';
  if (score >= 45) return 'medium';
  return 'hard';
}

export function readLearningPreferences(): typeof defaultFlashcardPreferences {
  ensureLearningHydrated();
  return db.flashcardPreferences;
}

export function upsertPlacementDraft(draft: PersistedPlacementDraft): void {
  db.placementDrafts = { ...db.placementDrafts, [draft.testId]: draft };
}

export function clearPlacementDraft(testId: ID): void {
  const next = { ...db.placementDrafts };
  delete next[testId];
  db.placementDrafts = next;
}

export function activeCardIdsOfDeck(deckId: ID): ID[] {
  return db.flashcards.filter((card) => card.deckId === deckId && !card.suspended).map((card) => card.id);
}

export { mockConcepts, mockConceptRelations };
