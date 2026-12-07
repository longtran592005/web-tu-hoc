import { describe, expect, it } from 'vitest';
import { QUEST_TEMPLATES } from '@/lib/constants';
import { buildQuestBoard, claimableQuest, isoWeekKey, questRewards, type QuestMetrics } from '@/lib/quests';

const NOW = new Date('2026-10-19T02:00:00.000Z');

function metrics(overrides: Partial<QuestMetrics> = {}): QuestMetrics {
  return {
    dueCardsReviewed: 0,
    codeAttemptsToday: 0,
    studyMinutesToday: 0,
    quizAnsweredToday: 0,
    codeSolvedThisWeek: 0,
    cardsReviewedThisWeek: 0,
    forumAnswersThisWeek: 0,
    studyMinutesThisWeek: 0,
    ...overrides,
  };
}

describe('quests · sinh nhiệm vụ theo luật', () => {
  it('có đủ nhiệm vụ ngày và tuần theo mẫu cấu hình', () => {
    const board = buildQuestBoard(metrics(), { now: NOW });
    expect(board.daily).toHaveLength(QUEST_TEMPLATES.daily.length);
    expect(board.weekly).toHaveLength(QUEST_TEMPLATES.weekly.length);
    expect(board.dailyTotal).toBe(board.daily.length);
    expect(board.weeklyTotal).toBe(board.weekly.length);
  });

  it('nhiệm vụ hoàn thành khi đủ chỉ số', () => {
    const board = buildQuestBoard(metrics({ dueCardsReviewed: 10, codeAttemptsToday: 3 }), { now: NOW });
    const dueCards = board.daily.find((quest) => quest.id.startsWith('daily-due-cards'))!;
    const code = board.daily.find((quest) => quest.id.startsWith('daily-code'))!;
    expect(dueCards.completed).toBe(true);
    expect(dueCards.current).toBe(dueCards.target);
    expect(code.completed).toBe(true);
    expect(board.dailyCompleted).toBeGreaterThan(0);
  });

  it('chưa đủ chỉ số thì chưa hoàn thành', () => {
    const board = buildQuestBoard(metrics({ dueCardsReviewed: 2 }), { now: NOW });
    const dueCards = board.daily.find((quest) => quest.id.startsWith('daily-due-cards'))!;
    expect(dueCards.completed).toBe(false);
    expect(dueCards.current).toBe(2);
  });

  it('id nhiệm vụ theo ngày/tuần nên tự "reset" sang ngày mới', () => {
    const today = buildQuestBoard(metrics(), { now: NOW });
    const tomorrow = buildQuestBoard(metrics(), { now: new Date('2026-10-20T02:00:00.000Z') });
    expect(today.daily[0]!.id).not.toBe(tomorrow.daily[0]!.id);
  });

  it('đã nhận thưởng thì không nhận lại (mỗi nhiệm vụ một lần)', () => {
    const board = buildQuestBoard(metrics({ dueCardsReviewed: 10 }), {
      now: NOW,
      claimedIds: [`daily-due-cards:${new Date(NOW.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)}`],
    });
    const dueCards = board.daily.find((quest) => quest.id.startsWith('daily-due-cards'))!;
    expect(dueCards.claimed).toBe(true);
    expect(claimableQuest(dueCards)).toBe(false);
  });

  it('nhiệm vụ hoàn thành nhưng chưa nhận thì có thể nhận', () => {
    const board = buildQuestBoard(metrics({ studyMinutesThisWeek: 200 }), { now: NOW });
    const weekly = board.weekly.find((quest) => quest.id.startsWith('weekly-study-time'))!;
    expect(claimableQuest(weekly)).toBe(true);
  });

  it('đếm đúng phần thưởng còn lại', () => {
    const board = buildQuestBoard(metrics({ dueCardsReviewed: 10, codeAttemptsToday: 5 }), { now: NOW });
    const rewards = questRewards(board);
    expect(rewards.remaining).toBe(2);
    expect(rewards.xp).toBe(0);
  });

  it('khoá tuần ISO đúng định dạng', () => {
    expect(isoWeekKey(NOW)).toMatch(/^\d{4}-W\d{2}$/);
  });
});
