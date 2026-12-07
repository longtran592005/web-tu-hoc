import { describe, expect, it } from 'vitest';
import { MODERATION } from '@/lib/constants';
import { buildReport, checkContentAllowed, checkPostRateLimit, containsBannedWord, countPostsInWindow, matchedBannedWords, shouldAutoHide } from '@/lib/moderation';

describe('moderation · lọc từ cấm', () => {
  it('phát hiện từ cấm kể cả khi có dấu/không dấu', () => {
    expect(containsBannedWord('đây là nội dung SPAM nha')).toBe(true);
    expect(containsBannedWord('nem chua thơm')).toBe(false);
    expect(containsBannedWord('mua điểm giữa kỳ')).toBe(true);
  });

  it('không báo sai từ có chứa chuỗi con vô tình', () => {
    /* "scam" là từ cấm, nhưng "scanner" thì không (có ranh giới từ) */
    expect(containsBannedWord('máy scanner mới mua')).toBe(false);
  });

  it('trả về danh sách từ cấm khớp', () => {
    expect(matchedBannedWords('từ cấm là hack diem')).toEqual(['hack diem']);
  });

  it('danh sách từ cấm có sẵn trong cấu hình', () => {
    expect(MODERATION.bannedWords.length).toBeGreaterThan(5);
  });
});

describe('moderation · giới hạn tần suất đăng', () => {
  const NOW = new Date('2026-10-19T02:00:00.000Z');

  it('cho phép đăng lần đầu', () => {
    expect(checkPostRateLimit([], NOW)).toEqual({ allowed: true, waitMinutes: 0 });
  });

  it('chặn đăng quá nhanh và báo số phút phải chờ', () => {
    const result = checkPostRateLimit([new Date(NOW.getTime() - 2 * 60_000).toISOString()], NOW, 5);
    expect(result).toEqual({ allowed: false, waitMinutes: 3, reason: 'too-frequent' });
  });

  it('cho phép khi đã đủ giãn cách', () => {
    const result = checkPostRateLimit([new Date(NOW.getTime() - 10 * 60_000).toISOString()], NOW, 5);
    expect(result.allowed).toBe(true);
  });

  it('đếm đúng số bài trong cửa sổ thời gian', () => {
    const postedAt = [
      new Date(NOW.getTime() - 1 * 60_000).toISOString(),
      new Date(NOW.getTime() - 2 * 60_000).toISOString(),
      new Date(NOW.getTime() - 30 * 60_000).toISOString(),
    ];
    expect(countPostsInWindow(postedAt, NOW, 10)).toBe(2);
  });
});

describe('moderation · kiểm tra nội dung', () => {
  it('chấp nhận nội dung hợp lệ', () => {
    expect(checkContentAllowed({ title: 'Câu hỏi về con trỏ', content: 'Cho em hỏi con trỏ trong C dùng thế nào cho mảng động ạ?' })).toEqual({ ok: true });
  });

  it('chặn nội dung ngắn hơn ngưỡng', () => {
    expect(checkContentAllowed({ content: 'ngắn quá' })).toMatchObject({ ok: false, reason: 'too-short' });
  });

  it('chặn nội dung quá dài', () => {
    const result = checkContentAllowed({ content: 'x'.repeat(12_001) });
    expect(result).toMatchObject({ ok: false, reason: 'too-long' });
  });

  it('chặn nội dung có từ cấm', () => {
    const result = checkContentAllowed({ title: 'Hướng dẫn hack diem', content: 'Bài viết hướng dẫn chi tiết về cách làm bộ đề nhẹ nhàng' });
    expect(result).toMatchObject({ ok: false, reason: 'banned-word' });
  });
});

describe('moderation · tự ẩn và báo cáo', () => {
  it('ẩn nội dung khi đủ lượt báo cáo', () => {
    expect(shouldAutoHide(3)).toBe(true);
    expect(shouldAutoHide(2)).toBe(false);
  });

  it('tạo bản ghi báo cáo với thông tin người báo', () => {
    const report = buildReport(
      { targetId: 'q_1', targetType: 'forum-question', reason: 'spam', description: 'Nội dung spam' },
      'usr_1',
      'Trần Văn Long',
      'Tiêu đề bài',
      '2026-10-19T02:00:00.000Z',
    );
    expect(report.status).toBe('new');
    expect(report.targetId).toBe('q_1');
    expect(report.createdAt).toBe('2026-10-19T02:00:00.000Z');
  });
});
