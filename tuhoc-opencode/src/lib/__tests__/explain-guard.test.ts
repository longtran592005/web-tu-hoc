import { describe, expect, it } from 'vitest';
import {
  EXPLAIN_REFUSAL_NOTE,
  buildExplainContext,
  detectErrorLine,
  guardExplanation,
} from '@/lib/explain-guard';
import { CODE_JUDGE } from '@/lib/constants';

/**
 * Kiểm thử **chính sách đầu ra của AI giải thích lỗi** (mốc 5, mục 4).
 *
 * AI chỉ được chỉ ra lỗi/nguyên nhân/hướng sửa, KHÔNG được viết lại bài. Guard cắt
 * khối code quá dài hoặc trùng lời giải, và `buildExplainContext` quyết định chính
 * xác phần dữ liệu gửi đi (đề bài đầy đủ và lời giải không bao giờ bị gửi).
 */

describe('explain-guard · cắt khối code quá dài', () => {
  it('giữ nguyên khối code ngắn', () => {
    const answer = ['Lý do: biến chưa khởi tạo.', '```js', 'let x;', '```'].join('\n');
    const result = guardExplanation(answer);
    expect(result.refusedFullSolution).toBe(false);
    expect(result.text).toBe(answer);
  });

  it('thay khối code vượt số dòng cho phép bằng ghi chú từ chối', () => {
    const long = new Array(CODE_JUDGE.explainMaxAnswerLines + 5).fill('console.log(1);');
    const answer = ['Phân tích:', '```js', ...long, '```'].join('\n');
    const result = guardExplanation(answer);
    expect(result.refusedFullSolution).toBe(true);
    expect(result.reasons).toContain('too-long');
    expect(result.text).toContain(EXPLAIN_REFUSAL_NOTE);
    expect(result.text).not.toContain('console.log(1);');
  });

  it('tôn trọng giới hạn số dòng tuỳ chỉnh', () => {
    const answer = ['```python', 'a = 1', 'b = 2', '```'].join('\n');
    expect(guardExplanation(answer, { maxCodeLines: 1 }).refusedFullSolution).toBe(true);
    expect(guardExplanation(answer, { maxCodeLines: 10 }).refusedFullSolution).toBe(false);
  });
});

describe('explain-guard · từ chối lời giải tham khảo', () => {
  const solution = [
    'function solve(input) {',
    '  const numbers = input.split(" ").map(Number);',
    '  let total = 0;',
    '  for (const value of numbers) {',
    '    total += value;',
    '  }',
    '  return total;',
    '}',
  ].join('\n');

  it('cắt khối code trùng lời giải tham khảo', () => {
    const answer = ['Đây là hướng sửa:', '```js', solution, '```'].join('\n');
    const result = guardExplanation(answer, { solutionCode: [solution], maxCodeLines: 50 });
    expect(result.refusedFullSolution).toBe(true);
    expect(result.reasons).toContain('matches-solution');
    expect(result.text).toContain(EXPLAIN_REFUSAL_NOTE);
  });

  it('cắt cả khi khối code chỉ là một phần của lời giải', () => {
    const partial = solution.split('\n').slice(0, 6).join('\n');
    const result = guardExplanation(['```js', partial, '```'].join('\n'), { solutionCode: [solution], maxCodeLines: 50 });
    expect(result.refusedFullSolution).toBe(true);
  });

  it('không cắt đoạn code ngắn khác nội dung', () => {
    const answer = ['```js', 'const x = 1;', '```'].join('\n');
    expect(guardExplanation(answer, { solutionCode: [solution] }).refusedFullSolution).toBe(false);
  });
});

describe('explain-guard · dò dòng lỗi', () => {
  it('đọc được nhiều định dạng thông báo lỗi', () => {
    expect(detectErrorLine('main.cpp:12:5: error: expected ;')).toBe(12);
    expect(detectErrorLine('SyntaxError: dòng 7 — thiếu dấu :')).toBe(7);
    expect(detectErrorLine('  File "solve.py", line 9, in <module>')).toBe(9);
    expect(detectErrorLine('at solve (main.js:15:3)')).toBe(15);
  });

  it('trả về undefined khi không tìm thấy dòng', () => {
    expect(detectErrorLine('')).toBeUndefined();
    expect(detectErrorLine('error: lỗi chung chung')).toBeUndefined();
  });
});

describe('explain-guard · ngữ cảnh gửi AI', () => {
  const code = new Array(100).fill(0).map((_, index) => `const line${index + 1} = ${index};`).join('\n');

  it('chỉ gửi thông báo lỗi và đoạn code quanh vị trí lỗi', () => {
    const context = buildExplainContext({
      language: 'javascript',
      problemTitle: 'Tính tổng',
      code,
      errorOutput: 'main.js:50:1: error: lỗi tại dòng 50',
    });
    expect(context.language).toBe('javascript');
    expect(context.problemTitle).toBe('Tính tổng');
    expect(context.line).toBe(50);
    expect(context.totalLines).toBe(100);
    const excerptLines = context.codeExcerpt.split('\n');
    expect(excerptLines).toHaveLength(CODE_JUDGE.explainContextLines);
    expect(context.codeExcerpt).toContain('50: const line50 = 49;');
  });

  it('không gửi toàn bộ mã nguồn khi bài rất dài', () => {
    const context = buildExplainContext({ language: 'c', problemTitle: 'X', code, errorOutput: '' });
    expect(context.codeExcerpt.length).toBeLessThan(code.length);
  });

  it('cắt gọn thông báo lỗi quá dài', () => {
    const context = buildExplainContext({
      language: 'python',
      problemTitle: 'X',
      code: 'print(1)',
      errorOutput: 'e'.repeat(1_000),
    });
    expect(context.errorExcerpt).toContain('đã cắt bớt');
  });

  it('kẹp phạm vi dòng trong khoảng hợp lệ khi lỗi ở đầu tệp', () => {
    const context = buildExplainContext({ language: 'c', problemTitle: 'X', code, errorOutput: 'main.c:1:1: error' });
    expect(context.startLine).toBe(1);
    expect(context.endLine).toBe(CODE_JUDGE.explainContextLines);
  });
});
