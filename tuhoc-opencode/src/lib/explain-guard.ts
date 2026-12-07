import { CODE_JUDGE } from './constants';
import type { CodeExplainContext, CodeLanguage } from '@/types';

/**
 * Chính sách đầu ra của **AI giải thích lỗi** (mốc 5, mục 4) — hàm thuần.
 *
 * AI chỉ được **chỉ ra lỗi, giải thích nguyên nhân và gợi ý hướng sửa**. Nó KHÔNG
 * được viết lại bài hoàn chỉnh. Guard này:
 *  - cắt/ thay thế mọi khối code dài hơn `CODE_JUDGE.explainMaxAnswerLines` dòng;
 *  - phát hiện & từ chối khối code trùng/ gần trùng lời giải tham khảo;
 *  - trả về `refusedFullSolution` để giao diện ghi rõ "đã lược bỏ lời giải".
 */

export const EXPLAIN_REFUSAL_NOTE =
  '> ⚠️ **Đã lược bỏ đoạn mã** vì nội dung vượt giới hạn hoặc trùng lời giải tham khảo. Hãy đọc phần phân tích rồi tự sửa bài của bạn.';

export interface ExplainGuardOptions {
  /** Lời giải tham khảo (server giữ) để so khớp */
  solutionCode?: string[];
  maxCodeLines?: number;
}

export interface ExplainGuardResult {
  text: string;
  /** Guard đã lược bỏ/ từ chối ít nhất một khối code */
  refusedFullSolution: boolean;
  /** Các lý do đã can thiệp */
  reasons: Array<'too-long' | 'matches-solution'>;
}

const FENCE_PATTERN = /```([\w+-]*)\n([\s\S]*?)```/g;

function normalizeForCompare(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Tỉ lệ dòng trùng nhau giữa hai đoạn code */
function lineOverlapRatio(left: string, right: string): number {
  const leftLines = left
    .split('\n')
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line.length > 3);
  if (leftLines.length === 0) return 0;
  const rightSet = new Set(
    right
      .split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter((line) => line.length > 3),
  );
  const shared = leftLines.filter((line) => rightSet.has(line)).length;
  return shared / leftLines.length;
}

function matchesAnySolution(blockCode: string, solutions: string[]): boolean {
  const block = normalizeForCompare(blockCode);
  if (block.length < 60) return false;
  return solutions.some((solution) => {
    const normalized = normalizeForCompare(solution);
    if (normalized.length === 0) return false;
    if (normalized.includes(block) || block.includes(normalized)) return true;
    return lineOverlapRatio(blockCode, solution) >= 0.8;
  });
}

/**
 * Áp chính sách lên câu trả lời thô của AI.
 * Nội dung trả về đã an toàn để hiển thị (đã cắt khối code quá dài/ trùng lời giải).
 */
export function guardExplanation(raw: string, options: ExplainGuardOptions = {}): ExplainGuardResult {
  const maxCodeLines = options.maxCodeLines ?? CODE_JUDGE.explainMaxAnswerLines;
  const solutions = options.solutionCode ?? [];
  const reasons: ExplainGuardResult['reasons'] = [];
  let refusedFullSolution = false;

  const text = raw.replace(FENCE_PATTERN, (match, language: string, code: string) => {
    const lines = code.replace(/\n$/, '').split('\n').length;
    if (lines > maxCodeLines) {
      reasons.push('too-long');
      refusedFullSolution = true;
      return EXPLAIN_REFUSAL_NOTE;
    }
    if (matchesAnySolution(code, solutions)) {
      reasons.push('matches-solution');
      refusedFullSolution = true;
      return EXPLAIN_REFUSAL_NOTE;
    }
    return match;
  });

  return { text, refusedFullSolution, reasons };
}

/* ============================ NGỮ CẢNH GỬI AI ============================ */

/** Đoán số dòng bị lỗi từ thông báo lỗi của trình biên dịch/máy chạy */
export function detectErrorLine(errorOutput: string): number | undefined {
  if (!errorOutput) return undefined;
  const patterns = [
    /(?:^|\s)(?:line|dòng)\s*[:#]?\s*(\d+)/i,
    /* Định dạng phổ biến `tệp: dòng: cột` (gcc/clang/javac/Node) — lấy DÒNG, không lấy cột */
    /[A-Za-z0-9_.>\-"]:(\d+):\d+/,
    /:(\d+):(?:\d+)?\s*(?:error|warning|SyntaxError|Traceback)/i,
    /\bat\s+\S*\s*\(.*?:(\d+):\d+\)/,
    /File "[^"]+",\s*line\s+(\d+)/,
  ];
  for (const pattern of patterns) {
    const match = errorOutput.match(pattern);
    if (match?.[1]) {
      const line = Number.parseInt(match[1], 10);
      if (Number.isFinite(line) && line > 0) return line;
    }
  }
  return undefined;
}

export interface BuildExplainContextInput {
  language: CodeLanguage;
  problemTitle: string;
  code: string;
  errorOutput: string;
  /** Số dòng quanh vị trí lỗi (mặc định `CODE_JUDGE.explainContextLines`) */
  contextLines?: number;
  /** Số ký tự tối đa của thông báo lỗi */
  maxErrorChars?: number;
}

/**
 * Dựng **đúng phần dữ liệu sẽ gửi cho AI**: thông báo lỗi (cắt gọn) + đoạn code
 * quanh vị trí lỗi. KHÔNG gửi đề bài đầy đủ hay lời giải.
 *
 * Giao diện hiển thị kết quả của hàm này để sinh viên xem trước chính xác.
 */
export function buildExplainContext(input: BuildExplainContextInput): CodeExplainContext {
  const contextLines = input.contextLines ?? CODE_JUDGE.explainContextLines;
  const maxErrorChars = input.maxErrorChars ?? 600;

  const allLines = input.code.replace(/\r\n?/g, '\n').split('\n');
  const totalLines = allLines.length;
  const errorLine = detectErrorLine(input.errorOutput);

  const center = errorLine ?? Math.min(totalLines, 1);
  const half = Math.floor(contextLines / 2);
  const startLine = Math.max(1, center - half);
  const endLine = Math.min(totalLines, startLine + contextLines - 1);

  const codeExcerpt = allLines
    .slice(startLine - 1, endLine)
    .map((line, index) => `${startLine + index}: ${line}`)
    .join('\n');

  const errorExcerpt = input.errorOutput.length > maxErrorChars
    ? `${input.errorOutput.slice(0, maxErrorChars)}\n… (đã cắt bớt)`
    : input.errorOutput;

  return {
    language: input.language,
    problemTitle: input.problemTitle,
    errorExcerpt,
    codeExcerpt,
    startLine,
    endLine,
    totalLines,
    line: errorLine,
  };
}
