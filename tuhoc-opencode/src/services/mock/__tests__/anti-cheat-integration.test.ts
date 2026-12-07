import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/lib/constants';
import { decideTick } from '@/lib/study-clock';
import {
  acquireStudyLock,
  isLockHeldByOther,
  LOCK_TTL_MS,
  releaseStudyLock,
} from '@/lib/study-lock';
import { storage } from '@/lib/storage';
import { db, resetMockDb } from '../db';
import { __resetHydrationForTests } from '../ai.mock';
import { __resetLearningHydrationForTests } from '../learning-store';
import { mockStudyService } from '../study.mock';
import { mockFlashcardsService } from '../flashcards.mock';
import { mockCodeService } from '../code.mock';
import { mockForumService } from '../forum.mock';

/**
 * Kiểm thử tích hợp chống gian lận (Mốc 8c).
 *
 * Các bài ở đây cố tình đi qua nhiều lớp thật (store + service mock + tiện ích
 * thuần) thay vì chỉ kiểm tra một hàm. Mục tiêu là chứng minh các hành vi gian
 * lận phổ biến đều bị chặn hoặc không làm tăng dữ liệu học tập.
 */

const STUDENT = 'usr_student_01';

const C_ACCEPTED = [
  'int tinhTong(int a[], int n) {',
  '    int tong = 0;',
  '    for (int i = 0; i < n; i++) tong += a[i];',
  '    return tong;',
  '}',
].join('\n');

beforeEach(() => {
  window.localStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
  db.currentUserId = STUDENT;
});

afterEach(() => {
  vi.useRealTimers();
  releaseStudyLock('tab_a');
  releaseStudyLock('tab_b');
});

describe('chống gian lận · thời gian xem video', () => {
  it('tua nhanh tới cuối video không đủ điều kiện hoàn thành', async () => {
    const videoId = 'doc_dsa_youtube_linkedlist';
    const video = db.documents.find((item) => item.id === videoId)!;
    const duration = video.durationSeconds!;

    // Chỉ xem 30 giây cuối rồi tua tới cuối; coverage phải tính theo đoạn thật.
    const progress = await mockStudyService.saveVideoProgress({
      videoId,
      positionSeconds: duration - 1,
      watchedSeconds: 30,
      segments: [{ start: duration - 30, end: duration }],
      coveragePercent: 2,
    });

    expect(progress.coveragePercent).toBeLessThan(10);
    await expect(mockStudyService.markCompleted(videoId, 'video')).rejects.toThrow(/80%/);
  });

  it('xem trùng một đoạn không làm tăng coverage', async () => {
    const videoId = 'doc_dsa_youtube_linkedlist';
    const video = db.documents.find((item) => item.id === videoId)!;
    const duration = video.durationSeconds!;
    const half = Math.floor(duration / 2);

    const first = await mockStudyService.saveVideoProgress({
      videoId,
      positionSeconds: half,
      watchedSeconds: half,
      segments: [{ start: 0, end: half }],
      coveragePercent: 50,
    });
    const repeated = await mockStudyService.saveVideoProgress({
      videoId,
      positionSeconds: half,
      watchedSeconds: half,
      segments: [{ start: 0, end: half }],
      coveragePercent: 50,
    });

    expect(first.coveragePercent).toBe(50);
    expect(repeated.coveragePercent).toBe(50);
  });
});

describe('chống gian lận · tab treo và hai tab', () => {
  it('tab bị treo/không tương tác không được cộng thời gian', () => {
    const now = 1_700_000_000_000;
    const decision = decideTick({
      now,
      state: 'active',
      visible: true,
      focused: true,
      trackOnlyWhenFocused: false,
      playing: true,
      requireInteraction: false,
      lastActivityAt: now - 30 * 60_000,
      idleTimeoutMs: 5 * 60_000,
      idleCountdown: null,
    });

    expect(decision.count).toBe(false);
    expect(decision.nextState).toBe('idle-warning');
    expect(decision.reason).toBe('no-interaction');
  });

  it('chỉ một tab được giữ khóa học; tab thứ hai bị chặn cho tới khi khóa hết hạn', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);

    expect(acquireStudyLock('tab_a', 'Video')).toBe(true);
    expect(acquireStudyLock('tab_b', 'Video')).toBe(false);
    expect(isLockHeldByOther('tab_b')).toBe(true);

    // Tab A bị treo/đóng đột ngột: sau TTL, tab B được phép tiếp quản.
    vi.setSystemTime(1_700_000_000_000 + LOCK_TTL_MS + 1);
    expect(isLockHeldByOther('tab_b')).toBe(false);
    expect(acquireStudyLock('tab_b', 'Video')).toBe(true);

    const lock = storage.get<{ tabId: string } | null>(STORAGE_KEYS.studyLock, null);
    expect(lock?.tabId).toBe('tab_b');
  });
});

describe('chống gian lận · dữ liệu học tập', () => {
  it('không cho chấm lặp cùng một thẻ trong một phiên ôn', async () => {
    const deck = (await mockFlashcardsService.listDecks()).find((item) => item.cardCount > 0)!;
    const session = await mockFlashcardsService.startSession({ deckId: deck.id, mode: 'all', limit: 5 });
    const card = session.queue[0]!.card;

    await mockFlashcardsService.reviewCard({
      cardId: card.id,
      deckId: deck.id,
      rating: 2,
      responseSeconds: 5,
    });

    await expect(
      mockFlashcardsService.reviewCard({
        cardId: card.id,
        deckId: deck.id,
        rating: 2,
        responseSeconds: 5,
      }),
    ).rejects.toThrow(/đã được chấm trong phiên/i);
  });

  it('chặn nộp trùng liên tiếp trong thời gian cooldown', async () => {
    await mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED });
    await expect(
      mockCodeService.submitCode({ problemId: 'cp_c_01', language: 'c', code: C_ACCEPTED }),
    ).rejects.toThrow(/chờ/i);
  });

  it('chặn tự bầu cho câu hỏi do chính mình đăng', async () => {
    const question = await mockForumService.createQuestion({
      title: 'Câu hỏi kiểm thử tự bầu',
      content: 'Nội dung đủ dài để tạo câu hỏi kiểm thử chống tự bầu phiếu.',
      courseId: 'crs_dsa',
      tags: ['kiem-thu'],
    });

    await expect(
      mockForumService.vote({ targetId: question.id, targetType: 'question', value: 'up' }),
    ).rejects.toThrow(/tự bầu/i);
  });
});
