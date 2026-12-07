import { describe, expect, it } from 'vitest';
import { CODE_JUDGE } from '@/lib/constants';
import {
  JUDGE0_STATUS_MAP,
  aggregateStatus,
  checkCodeSize,
  cooldownRemainingMs,
  compareSqlResult,
  isPendingStatus,
  judge0StatusToSubmissionStatus,
  normalizeOutput,
  outputsMatch,
  parseSqlRows,
  scoreFromResults,
  submissionStatusOf,
  testCaseStatusPriority,
  truncateOutput,
} from '@/lib/judge';
import type { SubmissionStatus, TestCaseStatus } from '@/types';

/**
 * Kiểm thử **logic chấm bài thuần** (mốc 5, mục 1 & mục 7).
 *
 * Đây là "trái tim" của phần chấm tự động: đúng/sai do test case quyết định. Mọi
 * quy tắc ở đây đều thuần nên kiểm thử được mà không cần Web Worker/sql.js.
 */

describe('judge · chuẩn hoá output', () => {
  it('đổi CRLF và CR về LF rồi bỏ khoảng trắng thừa', () => {
    expect(normalizeOutput('3\r\n')).toBe('3');
    expect(normalizeOutput('a\rb')).toBe('a\nb');
    expect(normalizeOutput('  1 2  \n')).toBe('1 2');
  });

  it('bỏ dòng trống ở đầu/cuối nhưng giữ dòng trống ở giữa', () => {
    expect(normalizeOutput('\n\n1\n\n2\n\n')).toBe('1\n\n2');
  });

  it('coi null/undefined là chuỗi rỗng', () => {
    expect(normalizeOutput(null)).toBe('');
    expect(normalizeOutput(undefined)).toBe('');
  });

  it('so khớp bỏ qua khác biệt khoảng trắng xuống dòng', () => {
    expect(outputsMatch('3\r\n\r\n', '3')).toBe(true);
    expect(outputsMatch('  a b ', 'a  b')).toBe(false);
  });
});

describe('judge · so sánh kết quả SQL', () => {
  it('tách hàng/cột theo dấu | và tab', () => {
    expect(parseSqlRows('1 | An\n2\tBinh')).toEqual([
      ['1', 'An'],
      ['2', 'Binh'],
    ]);
    expect(parseSqlRows('')).toEqual([]);
  });

  it('khớp khi đúng thứ tự', () => {
    expect(compareSqlResult('1 | An\n2 | Binh', '1|An\n2|Binh')).toBe(true);
  });

  it('báo sai khi lệch thứ tự (chế độ so đúng thứ tự)', () => {
    expect(compareSqlResult('2 | Binh\n1 | An', '1|An\n2|Binh')).toBe(false);
  });

  it('bỏ qua thứ tự khi bật ignoreOrder (so như multiset)', () => {
    expect(compareSqlResult('2 | Binh\n1 | An', '1|An\n2|Binh', true)).toBe(true);
  });

  it('vẫn đếm đúng số lần xuất hiện của hàng trùng nhau', () => {
    expect(compareSqlResult('1\n1', '1\n1', true)).toBe(true);
    expect(compareSqlResult('1\n1', '1', true)).toBe(false);
  });

  it('sai khi số cột khác nhau', () => {
    expect(compareSqlResult('1 | An | extra', '1|An', true)).toBe(false);
  });
});

describe('judge · gộp trạng thái theo thứ tự ưu tiên', () => {
  it('tất cả test đạt ⇒ accepted', () => {
    expect(aggregateStatus(['passed', 'passed'])).toBe('accepted');
  });

  it('không có test hoặc toàn bỏ qua ⇒ accepted', () => {
    expect(aggregateStatus([])).toBe('accepted');
    expect(aggregateStatus(['skipped', 'skipped'])).toBe('accepted');
  });

  it('ưu tiên compile_error > runtime_error > time_limit > wrong_answer > accepted', () => {
    expect(aggregateStatus(['wrong_answer', 'time_limit'])).toBe('time_limit');
    expect(aggregateStatus(['time_limit', 'runtime_error'])).toBe('runtime_error');
    expect(aggregateStatus(['runtime_error', 'compile_error'])).toBe('compile_error');
    expect(aggregateStatus(['passed', 'wrong_answer'])).toBe('wrong_answer');
  });

  it('thứ tự ưu tiên tăng dần đúng đặc tả', () => {
    expect(testCaseStatusPriority('passed')).toBeLessThan(testCaseStatusPriority('wrong_answer'));
    expect(testCaseStatusPriority('wrong_answer')).toBeLessThan(testCaseStatusPriority('time_limit'));
    expect(testCaseStatusPriority('time_limit')).toBeLessThan(testCaseStatusPriority('runtime_error'));
    expect(testCaseStatusPriority('runtime_error')).toBeLessThan(testCaseStatusPriority('compile_error'));
  });

  it('ánh xạ trạng thái test sang trạng thái bài nộp', () => {
    const mapping: Array<[TestCaseStatus, SubmissionStatus]> = [
      ['passed', 'accepted'],
      ['skipped', 'accepted'],
      ['wrong_answer', 'wrong_answer'],
      ['time_limit', 'time_limit'],
      ['memory_limit', 'memory_limit'],
      ['runtime_error', 'runtime_error'],
      ['compile_error', 'compile_error'],
    ];
    mapping.forEach(([from, to]) => expect(submissionStatusOf(from)).toBe(to));
  });
});

describe('judge · tính điểm theo trọng số', () => {
  it('cộng trọng số đạt được và tổng trọng số', () => {
    const summary = scoreFromResults([
      { status: 'passed', weight: 10, earnedWeight: 10 },
      { status: 'wrong_answer', weight: 10, earnedWeight: 0 },
      { status: 'passed', weight: 5, earnedWeight: 5 },
    ]);
    expect(summary.maxScore).toBe(25);
    expect(summary.score).toBe(15);
    expect(summary.passedCount).toBe(2);
    expect(summary.totalCount).toBe(3);
  });

  it('test ẩn vẫn được tính điểm dù không hiển thị dữ liệu', () => {
    const summary = scoreFromResults([
      { status: 'passed', weight: 1, earnedWeight: 1 },
      { status: 'passed', weight: 3, earnedWeight: 3 },
    ]);
    expect(summary.score).toBe(4);
    expect(summary.maxScore).toBe(4);
  });

  it('bỏ qua trọng số âm và làm tròn 2 chữ số', () => {
    const summary = scoreFromResults([
      { status: 'passed', weight: 10, earnedWeight: 10 },
      { status: 'passed', weight: 5, earnedWeight: 5 },
      { status: 'passed', weight: -5, earnedWeight: -5 },
    ]);
    expect(summary.maxScore).toBe(15);
    expect(summary.score).toBe(15);

    const rounded = scoreFromResults([{ status: 'passed', weight: 1.234, earnedWeight: 1.234 }]);
    expect(rounded.maxScore).toBe(1.23);
    expect(rounded.score).toBe(1.23);
  });
});

describe('judge · bảo vệ và cooldown', () => {
  it('từ chối mã rỗng', () => {
    expect(checkCodeSize('   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('từ chối mã vượt số ký tự tối đa', () => {
    const code = 'a'.repeat(CODE_JUDGE.maxCodeChars + 1);
    expect(checkCodeSize(code).reason).toBe('too-large');
  });

  it('từ chối mã vượt số dòng tối đa', () => {
    const code = new Array(CODE_JUDGE.maxCodeLines + 2).fill('x;').join('\n');
    expect(checkCodeSize(code).reason).toBe('too-many-lines');
  });

  it('chấp nhận mã trong giới hạn', () => {
    expect(checkCodeSize('console.log(1);')).toEqual({ ok: true });
  });

  it('cắt gọn output quá dài và ghi chú số ký tự đã bỏ', () => {
    const long = 'a'.repeat(50);
    const truncated = truncateOutput(long, 10);
    expect(truncated.startsWith('aaaaaaaaaa')).toBe(true);
    expect(truncated).toContain('đã cắt bớt 40 ký tự');
    expect(truncateOutput('ngắn', 100)).toBe('ngắn');
    expect(truncateOutput(null)).toBe('');
  });

  it('cooldown đếm lùi từ lần nộp gần nhất', () => {
    const now = new Date('2026-03-14T01:00:00.000Z');
    expect(cooldownRemainingMs(null, now)).toBe(0);
    expect(cooldownRemainingMs('2026-03-14T00:59:55.000Z', now)).toBe(5_000);
    expect(cooldownRemainingMs('2026-03-14T00:59:00.000Z', now)).toBe(0);
  });
});

describe('judge · ánh xạ Judge0', () => {
  it('đi và về đúng với bảng trạng thái', () => {
    (Object.entries(JUDGE0_STATUS_MAP) as Array<[SubmissionStatus, number]>).forEach(([status, id]) => {
      expect(judge0StatusToSubmissionStatus(id)).toBe(status);
    });
  });

  it('mã lạ quy về runtime_error và pending được nhận diện', () => {
    expect(judge0StatusToSubmissionStatus(999)).toBe('runtime_error');
    expect(isPendingStatus('pending')).toBe(true);
    expect(isPendingStatus('accepted')).toBe(false);
  });
});
