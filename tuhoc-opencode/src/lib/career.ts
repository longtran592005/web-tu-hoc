import { CAREER } from './constants';
import type {
  CareerMatch,
  CareerSurveyAnswer,
  CareerSurveyQuestion,
  CareerTrack,
  CareerTrackId,
  Concept,
  ConceptMastery,
  ID,
} from '@/types';

/**
 * Cố vấn nghề nghiệp **theo luật** (mốc 4, mục 6) — logic thuần, **không gọi AI**.
 *
 * Điểm phù hợp `fitScore` = `interestScore × 0.45 + masteryScore × 0.55`:
 * - `interestScore` lấy từ bài khảo sát sở thích (trọng số từng đáp án theo hướng nghề).
 * - `masteryScore` lấy từ mức thành thạo các khái niệm mà hướng nghề yêu cầu, có pha
 *   nhẹ thời gian học và số bài code đã giải (nếu có).
 *
 * Kết quả chỉ mang tính **tham khảo**: UI phải nói rõ điều này.
 */

export interface CareerScoringInput {
  questions: CareerSurveyQuestion[];
  answers: CareerSurveyAnswer[];
  tracks: CareerTrack[];
  concepts: Concept[];
  /** Khái niệm then chốt của từng hướng nghề */
  requiredConceptsByTrack: Record<string, ID[]>;
  mastery: Record<ID, ConceptMastery>;
  metrics?: { studyMinutes?: number; codeSolved?: number };
}

/** Điểm sở thích 0-100 cho từng hướng (chuẩn hoá theo hướng cao nhất) */
export function computeInterestScores(
  questions: CareerSurveyQuestion[],
  answers: CareerSurveyAnswer[],
): Record<string, number> {
  const raw: Record<string, number> = {};
  // Khởi tạo 0 cho mọi hướng xuất hiện trong bộ câu hỏi để kết quả luôn đủ khoá
  questions.forEach((question) => {
    question.options.forEach((option) => {
      Object.keys(option.weight).forEach((trackId) => {
        raw[trackId] = raw[trackId] ?? 0;
      });
    });
  });

  const bump = (trackId: string, value: number) => {
    raw[trackId] = (raw[trackId] ?? 0) + value;
  };

  questions.forEach((question) => {
    const answer = answers.find((item) => item.questionId === question.id);
    if (!answer) return;

    const scale = question.type === 'scale' ? Math.max(0, Math.min(5, answer.scale ?? 3)) : null;
    const factor = scale === null ? 1 : scale / 3;
    const values =
      question.type === 'scale' && answer.values.length === 0
        ? question.options.map((option) => option.value)
        : answer.values;

    values.forEach((value) => {
      const option = question.options.find((item) => item.value === value);
      if (!option) return;
      Object.entries(option.weight).forEach(([trackId, weight]) => {
        bump(trackId, (weight ?? 0) * factor);
      });
    });
  });

  const max = Math.max(0, ...Object.values(raw));
  if (max <= 0) {
    return Object.fromEntries(Object.keys(raw).map((trackId) => [trackId, 0]));
  }
  return Object.fromEntries(
    Object.entries(raw).map(([trackId, value]) => [trackId, Math.round((value / max) * 100)]),
  );
}

/** Điểm năng lực 0-100 cho từng hướng dựa trên mức thành thạo khái niệm yêu cầu */
export function computeMasteryScores(
  requiredConceptsByTrack: Record<string, ID[]>,
  mastery: Record<ID, ConceptMastery>,
  metrics?: { studyMinutes?: number; codeSolved?: number },
): Record<string, number> {
  const metricsScore = metrics
    ? Math.min(100, Math.round(((metrics.studyMinutes ?? 0) / 600) * 50 + ((metrics.codeSolved ?? 0) / 50) * 50))
    : 0;

  const result: Record<string, number> = {};
  Object.entries(requiredConceptsByTrack).forEach(([trackId, conceptIds]) => {
    if (conceptIds.length === 0) {
      result[trackId] = metricsScore;
      return;
    }
    const total = conceptIds.reduce((sum, conceptId) => sum + (mastery[conceptId]?.score ?? 0), 0);
    const average = total / conceptIds.length;
    result[trackId] = metrics
      ? Math.round(average * 0.85 + metricsScore * 0.15)
      : Math.round(average);
  });
  return result;
}

function gapLevelOf(score: number): 'low' | 'medium' | 'high' {
  if (score < CAREER.gapThresholds.low) return 'high';
  if (score < CAREER.gapThresholds.medium) return 'medium';
  return 'low';
}

/** Kỹ năng còn thiếu của một hướng nghề, xếp theo mức thiếu hụt */
export function missingSkillsFor(
  requiredConceptIds: ID[],
  concepts: Concept[],
  mastery: Record<ID, ConceptMastery>,
): CareerMatch['missingSkills'] {
  const byId = new Map(concepts.map((concept) => [concept.id, concept]));
  return requiredConceptIds
    .map((conceptId) => {
      const state = mastery[conceptId];
      const level = state?.level ?? 'not-started';
      const score = state?.score ?? 0;
      return {
        conceptId,
        level,
        score,
        skill: byId.get(conceptId)?.name ?? conceptId,
        gapLevel: gapLevelOf(score),
      };
    })
    .filter((item) => item.level !== 'strong' && item.score < CAREER.gapThresholds.medium)
    .sort((a, b) => a.score - b.score || a.conceptId.localeCompare(b.conceptId))
    .map((item) => ({
      skill: item.skill,
      gapLevel: item.gapLevel,
      conceptIds: [item.conceptId],
    }));
}

function reasonsFor(
  track: CareerTrack,
  interestScore: number,
  masteryScore: number,
  strongCount: number,
  requiredCount: number,
): string[] {
  const reasons: string[] = [];
  if (interestScore >= 70) reasons.push(`Sở thích của bạn rất khớp hướng ${track.name} (${interestScore}%).`);
  else if (interestScore >= 40) reasons.push(`Sở thích của bạn khá phù hợp với hướng ${track.name}.`);
  if (requiredCount > 0) {
    reasons.push(`Bạn đã vững ${strongCount}/${requiredCount} khái niệm then chốt của hướng này.`);
  }
  if (masteryScore >= 70) reasons.push('Nền tảng kiến thức hiện tại đã đủ để bắt đầu.');
  else if (masteryScore < 40) reasons.push('Cần bổ sung thêm kiến thức nền trước khi theo hướng này.');
  if (track.demandLevel === 'very-high') reasons.push('Nhu cầu tuyển dụng của hướng này đang rất cao.');
  return reasons;
}

/** Chấm điểm và xếp hạng tất cả hướng nghề theo mức phù hợp giảm dần */
export function buildCareerMatches(input: CareerScoringInput): CareerMatch[] {
  const interest = computeInterestScores(input.questions, input.answers);
  const masteryScores = computeMasteryScores(input.requiredConceptsByTrack, input.mastery, input.metrics);

  return input.tracks
    .map((track) => {
      const interestScore = interest[track.id] ?? 0;
      const masteryScore = masteryScores[track.id] ?? 0;
      const fitScore = Math.round(
        interestScore * CAREER.weights.interest + masteryScore * CAREER.weights.mastery,
      );
      const requiredConceptIds = input.requiredConceptsByTrack[track.id] ?? [];
      const strongCount = requiredConceptIds.filter(
        (conceptId) => input.mastery[conceptId]?.level === 'strong',
      ).length;

      return {
        trackId: track.id as CareerTrackId,
        track,
        fitScore,
        interestScore,
        masteryScore,
        reasons: reasonsFor(track, interestScore, masteryScore, strongCount, requiredConceptIds.length),
        missingSkills: missingSkillsFor(requiredConceptIds, input.concepts, input.mastery),
      } satisfies CareerMatch;
    })
    .sort((a, b) => b.fitScore - a.fitScore || a.track.name.localeCompare(b.track.name, 'vi'));
}

/** Hướng phù hợp nhất (dùng cho nút "Tạo lộ trình cho hướng này") */
export function topMatch(matches: CareerMatch[]): CareerMatch | null {
  return matches[0] ?? null;
}

/** Khoảng ước lượng phù hợp để UI hiển thị độ tin cậy */
export function confidenceLabel(matches: CareerMatch[]): 'high' | 'medium' | 'low' {
  const first = matches[0]?.fitScore ?? 0;
  const second = matches[1]?.fitScore ?? 0;
  if (first - second >= 15) return 'high';
  if (first >= 50) return 'medium';
  return 'low';
}
