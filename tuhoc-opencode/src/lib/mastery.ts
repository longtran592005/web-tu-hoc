import { MASTERY } from './constants';
import type {
  Concept,
  ConceptMastery,
  ID,
  ISODateString,
  MasteryEvidence,
  MasteryLevel,
} from '@/types';

/**
 * Tính **mức thành thạo** cho từng khái niệm (mốc 4, mục 5) — logic thuần, không AI.
 *
 * Bốn nguồn bằng chứng được kết hợp theo trọng số (`MASTERY.weights`):
 * 1. Độ chính xác trắc nghiệm gần đây (có trọng số theo thời gian).
 * 2. Điểm bài kiểm tra đầu vào.
 * 3. Tỉ lệ ôn thẻ thành công.
 * 4. Tỉ lệ học liệu (tài liệu/video) đã học xong.
 *
 * Sau đó điểm bị **suy giảm theo thời gian** nếu lâu không tương tác, và xếp mức:
 * `chưa học` → `đang học` → `vững` / `yếu`.
 */

/** Trọng số suy giảm theo ngày cho từng lần làm bài (bán suy giảm ~35 ngày) */
const QUIZ_RECENCY_BASE = 0.98;

export interface QuizEvidence {
  conceptId: ID;
  correct: number;
  total: number;
  occurredAt: ISODateString;
}

export interface PlacementEvidence {
  conceptId: ID;
  /** 0-100 */
  percentage: number;
  occurredAt: ISODateString;
}

export interface CardEvidence {
  conceptId: ID;
  reviews: number;
  correct: number;
  lastReviewedAt?: ISODateString;
}

export interface CoverageEvidence {
  conceptId: ID;
  /** 0-1 */
  coverageRatio: number;
  lastActivityAt?: ISODateString;
}

/**
 * Bằng chứng từ **bài code** (mốc 5).
 * Một dòng gộp cho mỗi khái niệm: số lần nộp và tỉ lệ bài đã đạt.
 */
export interface CodeEvidence {
  conceptId: ID;
  /** Số lần nộp bài code cho khái niệm này */
  attempts: number;
  /** Số bài code đã đạt */
  solved: number;
  /** Tổng số bài code gắn với khái niệm */
  totalProblems: number;
  /** Đã từng xem lời giải (bị trừ trọng số) */
  solutionViewed: boolean;
  lastActivityAt?: ISODateString;
}

export interface MasteryInput {
  concepts: Concept[];
  quizEvidence?: QuizEvidence[];
  placementEvidence?: PlacementEvidence[];
  cardEvidence?: CardEvidence[];
  coverageEvidence?: CoverageEvidence[];
  /** Bằng chứng bài code — mốc 5 */
  codeEvidence?: CodeEvidence[];
}

function daysBetween(from: ISODateString | undefined, now: Date): number {
  if (!from) return 0;
  const diff = now.getTime() - new Date(from).getTime();
  return Math.max(0, diff / 86_400_000);
}

/** Hệ số suy giảm theo thời gian (1 = không suy giảm) */
export function decayFactor(lastActivityAt: ISODateString | undefined, now: Date): number {
  if (!lastActivityAt) return 1;
  const days = daysBetween(lastActivityAt, now);
  if (days <= MASTERY.decayAfterDays) return 1;
  const weeks = (days - MASTERY.decayAfterDays) / 7;
  return Math.max(1 - MASTERY.maxDecay, 1 - weeks * MASTERY.decayPerWeek);
}

/** Điểm thành thạo 0-100 từ bằng chứng (chưa áp suy giảm) */
export function rawMasteryScore(evidence: MasteryEvidence, now: Date): number {
  const parts: Array<{ value: number; weight: number }> = [];

  if (evidence.quizAttempts > 0) {
    parts.push({ value: evidence.quizAccuracy, weight: MASTERY.weights.quizAccuracy });
  }
  if (typeof evidence.placementScore === 'number') {
    parts.push({ value: evidence.placementScore, weight: MASTERY.weights.placementScore });
  }
  if (evidence.flashcardReviews > 0) {
    parts.push({ value: evidence.flashcardRetention, weight: MASTERY.weights.flashcardRetention });
  }
  if (evidence.coverageRatio > 0) {
    parts.push({ value: evidence.coverageRatio, weight: MASTERY.weights.coverageRatio });
  }
  if ((evidence.codeAttempts ?? 0) > 0) {
    const penalty = evidence.codeSolutionViewed ? MASTERY.codeSolutionViewedPenalty : 1;
    parts.push({ value: (evidence.codeSolvedRatio ?? 0) * penalty, weight: MASTERY.weights.codeSolved });
  }

  if (parts.length === 0) return 0;

  const weightSum = parts.reduce((sum, part) => sum + part.weight, 0);
  const weighted = parts.reduce((sum, part) => sum + part.value * part.weight, 0) / weightSum;
  const decayed = weighted * decayFactor(evidence.lastActivityAt, now);
  return Math.round(Math.min(1, Math.max(0, decayed)) * 100);
}

/** Có bằng chứng hoạt động nào chưa */
export function hasActivity(evidence: MasteryEvidence): boolean {
  return (
    evidence.quizAttempts >= MASTERY.minActivityForLearning ||
    evidence.flashcardReviews >= MASTERY.minActivityForLearning ||
    evidence.coverageRatio > 0 ||
    (evidence.codeAttempts ?? 0) >= MASTERY.minActivityForLearning ||
    typeof evidence.placementScore === 'number'
  );
}

/** Xếp mức thành thạo từ điểm và bằng chứng */
export function classifyMastery(score: number, evidence: MasteryEvidence): MasteryLevel {
  if (!hasActivity(evidence)) return 'not-started';
  if (score >= MASTERY.strongScore) return 'strong';
  if (score < MASTERY.weakScore) return 'weak';
  return 'learning';
}

function weakSignalsOf(evidence: MasteryEvidence, level: MasteryLevel, now: Date): string[] {
  const signals: string[] = [];
  if (evidence.quizAttempts > 0 && evidence.quizAccuracy < 0.6) signals.push('quiz-low');
  if (evidence.quizAttempts === 0 && level !== 'not-started') signals.push('quiz-missing');
  if (evidence.flashcardReviews > 0 && evidence.flashcardRetention < 0.7) signals.push('cards-low');
  if (evidence.flashcardReviews === 0 && level !== 'not-started') signals.push('cards-missing');
  if (evidence.coverageRatio > 0 && evidence.coverageRatio < 0.6) signals.push('coverage-low');
  if ((evidence.codeAttempts ?? 0) > 0 && (evidence.codeSolvedRatio ?? 0) < 0.5) signals.push('code-low');
  if ((evidence.codeAttempts ?? 0) === 0 && level !== 'not-started') signals.push('code-missing');
  if (evidence.codeSolutionViewed) signals.push('solution-viewed');
  if (typeof evidence.placementScore === 'number' && evidence.placementScore < 0.5) signals.push('placement-low');

  const days = daysBetween(evidence.lastActivityAt, now);
  if (level !== 'not-started' && days > MASTERY.decayAfterDays) signals.push('stale');

  return signals;
}

/**
 * Tính mức thành thạo cho tất cả khái niệm.
 * Trả về bản đồ `conceptId → ConceptMastery` để dùng cho sơ đồ kiến thức, lộ
 * trình, cố vấn nghề nghiệp và thẻ gợi ý trên bảng điều khiển.
 */
export function computeMastery(
  input: MasteryInput,
  now: Date = new Date(),
): Record<ID, ConceptMastery> {
  const result: Record<ID, ConceptMastery> = {};
  const computedAt = now.toISOString();

  input.concepts.forEach((concept) => {
    const quizRows = (input.quizEvidence ?? []).filter((row) => row.conceptId === concept.id);
    const cardRows = (input.cardEvidence ?? []).filter((row) => row.conceptId === concept.id);
    const coverageRows = (input.coverageEvidence ?? []).filter((row) => row.conceptId === concept.id);
    const placementRows = (input.placementEvidence ?? [])
      .filter((row) => row.conceptId === concept.id)
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

    // Độ chính xác trắc nghiệm: bình quân gia quyền theo độ gần đây
    let weightedCorrect = 0;
    let weightedTotal = 0;
    let quizAttempts = 0;
    quizRows.forEach((row) => {
      const age = daysBetween(row.occurredAt, now);
      const recency = QUIZ_RECENCY_BASE ** age;
      weightedCorrect += row.correct * recency;
      weightedTotal += row.total * recency;
      quizAttempts += row.total;
    });

    const reviews = cardRows.reduce((sum, row) => sum + row.reviews, 0);
    const reviewCorrect = cardRows.reduce((sum, row) => sum + row.correct, 0);
    const coverageRatio = coverageRows.reduce((max, row) => Math.max(max, row.coverageRatio), 0);

    const codeRows = (input.codeEvidence ?? []).filter((row) => row.conceptId === concept.id);
    const codeAttempts = codeRows.reduce((sum, row) => sum + row.attempts, 0);
    const codeSolved = codeRows.reduce((sum, row) => sum + row.solved, 0);
    const codeTotalProblems = Math.max(
      codeRows.reduce((max, row) => Math.max(max, row.totalProblems), 0),
      0,
    );
    const codeSolvedRatio = codeTotalProblems > 0 ? Math.min(1, codeSolved / codeTotalProblems) : 0;
    const codeSolutionViewed = codeRows.some((row) => row.solutionViewed);

    const timestamps = [
      ...quizRows.map((row) => row.occurredAt),
      ...cardRows.map((row) => row.lastReviewedAt).filter((value): value is string => Boolean(value)),
      ...coverageRows.map((row) => row.lastActivityAt).filter((value): value is string => Boolean(value)),
      ...codeRows.map((row) => row.lastActivityAt).filter((value): value is string => Boolean(value)),
      ...placementRows.map((row) => row.occurredAt),
    ].sort();
    const lastActivityAt = timestamps.length > 0 ? timestamps[timestamps.length - 1] : undefined;

    const evidence: MasteryEvidence = {
      quizAccuracy: weightedTotal > 0 ? weightedCorrect / weightedTotal : 0,
      quizAttempts,
      placementScore: placementRows[0] ? placementRows[0].percentage / 100 : undefined,
      flashcardRetention: reviews > 0 ? reviewCorrect / reviews : 0,
      flashcardReviews: reviews,
      coverageRatio,
      codeSolvedRatio,
      codeAttempts,
      codeSolutionViewed,
      lastActivityAt,
    };

    const score = rawMasteryScore(evidence, now);
    const level = classifyMastery(score, evidence);

    result[concept.id] = {
      conceptId: concept.id,
      level,
      score: level === 'not-started' ? 0 : score,
      evidence,
      weakSignals: level === 'not-started' ? [] : weakSignalsOf(evidence, level, now),
      computedAt,
    };
  });

  return result;
}

/** Mức thành thạo tổng hợp của một tập khái niệm (ví dụ theo môn) */
export function aggregateMastery(masteries: ConceptMastery[]): {
  score: number;
  level: MasteryLevel;
  strongCount: number;
  learningCount: number;
  weakCount: number;
  notStartedCount: number;
} {
  const counts = { strong: 0, learning: 0, weak: 0, 'not-started': 0 } as Record<MasteryLevel, number>;
  masteries.forEach((item) => {
    counts[item.level] += 1;
  });

  const tracked = masteries.filter((item) => item.level !== 'not-started');
  const score = tracked.length === 0 ? 0 : Math.round(tracked.reduce((sum, item) => sum + item.score, 0) / tracked.length);
  const level: MasteryLevel =
    counts['not-started'] === masteries.length
      ? 'not-started'
      : score >= MASTERY.strongScore
        ? 'strong'
        : score < MASTERY.weakScore
          ? 'weak'
          : 'learning';

  return {
    score,
    level,
    strongCount: counts.strong,
    learningCount: counts.learning,
    weakCount: counts.weak,
    notStartedCount: counts['not-started'],
  };
}

/** Bảng màu mức thành thạo (kèm icon/nhãn ở UI, không bao giờ chỉ dùng màu) */
export const MASTERY_COLORS: Record<MasteryLevel, string> = {
  'not-started': '#94a3b8',
  learning: '#f59e0b',
  strong: '#10b981',
  weak: '#ef4444',
};
