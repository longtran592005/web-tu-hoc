import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { db } from './db';
import { ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import type { EmitLearningEventInput, LearningEvent, LearningEventType } from '@/types';
import type { LearningEventsService } from '@/services/learning-events.service';

/**
 * Bản mock của **nhật ký sự kiện học tập** (mốc 4, mục 0).
 *
 * Sự kiện được ghi vào `db.learningEvents` và lưu bền theo người dùng ở chế độ
 * mock. Không cộng XP — đó là việc của mốc 6.
 */

export const mockLearningEventsService: LearningEventsService = {
  async emit(input: EmitLearningEventInput): Promise<LearningEvent> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();

    const event: LearningEvent = {
      id: makeId('lev'),
      type: input.type,
      userId: db.currentUserId,
      courseId: input.courseId,
      conceptIds: input.conceptIds ?? [],
      minutes: input.minutes,
      payload: input.payload ?? {},
      occurredAt: new Date().toISOString(),
      processed: false,
    };

    db.learningEvents = [event, ...db.learningEvents];
    persistLearning();
    return event;
  },

  async list(limit = 50, type?: LearningEventType): Promise<LearningEvent[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return db.learningEvents
      .filter((event) => event.userId === db.currentUserId)
      .filter((event) => (type ? event.type === type : true))
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
      .slice(0, limit);
  },

  async clear(): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    db.learningEvents = [];
    persistLearning();
  },
};

/** Đếm sự kiện theo loại trong N ngày gần nhất (Dashboard mốc 4 dùng để hiển thị nhịp học) */
export function learningEventCounts(days = 7): Record<LearningEventType, number> {
  ensureLearningHydrated();
  const since = Date.now() - days * 86_400_000;
  const counts: Record<LearningEventType, number> = {
    'flashcard-review': 0,
    'flashcard-session-complete': 0,
    'quiz-submit': 0,
    'placement-complete': 0,
    'roadmap-item-complete': 0,
    'roadmap-generated': 0,
    'career-survey-complete': 0,
    'code-run': 0,
    'code-submit': 0,
    'code-solved': 0,
    'code-hint': 0,
    'code-solution-view': 0,
    'code-ai-explain': 0,
    'essay-submit': 0,
    'essay-precheck': 0,
    'essay-ai-feedback': 0,
    'essay-graded': 0,
    /* ------------------------- Mốc 6: cộng đồng & công cụ ------------------------- */
    'forum-question-posted': 0,
    'forum-answer-posted': 0,
    'forum-accepted': 0,
    'forum-teacher-verified': 0,
    'contribution-submitted': 0,
    'contribution-approved': 0,
    'contribution-rejected': 0,
    'group-joined': 0,
    'pomodoro-complete': 0,
  };
  db.learningEvents
    .filter((event) => event.userId === db.currentUserId)
    .filter((event) => new Date(event.occurredAt).getTime() >= since)
    .forEach((event) => {
      counts[event.type] += 1;
    });
  return counts;
}

/** Tổng số phút học ghi qua sự kiện trong N ngày gần nhất */
export function learningMinutesIn(days = 7): number {
  ensureLearningHydrated();
  const since = Date.now() - days * 86_400_000;
  return db.learningEvents
    .filter((event) => event.userId === db.currentUserId)
    .filter((event) => new Date(event.occurredAt).getTime() >= since)
    .reduce((sum, event) => sum + (event.minutes ?? 0), 0);
}
