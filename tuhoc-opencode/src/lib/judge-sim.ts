import type { CodeLanguage, ProblemSimulationRules } from '@/types';

/**
 * Chấm **mô phỏng xác định** cho C/C++/Java/Python (mốc 5, mục 1).
 *
 * Bản demo không có sandbox biên dịch thật, nên nhóm ngôn ngữ này được chấm bằng
 * luật cấu trúc **tất định**:
 *   1. Kiểm tra lỗi cú pháp cơ bản (ngoặc không cân bằng, thiếu `;`, thiếu `:`,
 *      chuỗi chưa đóng…) ⇒ `compile_error`.
 *   2. Kiểm tra hàm bắt buộc còn nguyên, từ khoá bắt buộc/bị cấm, và mã nguồn đã
 *      được viết (không còn nguyên khung starter) ⇒ nếu sai coi như `wrong_answer`.
 *   3. Đạt hết cấu trúc ⇒ tất cả test `passed`.
 *
 * Kết quả LUÔN kèm badge "Chấm mô phỏng (demo)" trên giao diện. Hàm ở đây thuần
 * (không DOM/Worker) nên có unit test riêng.
 */

export interface SimulatedCompileResult {
  ok: boolean;
  compileError?: string;
}

const BRACE_LANGUAGES: CodeLanguage[] = ['c', 'cpp', 'java', 'javascript'];

/** Bỏ chuỗi ký tự và chú thích để kiểm tra cú pháp không bị nhiễu */
function stripStringsAndComments(code: string, language: CodeLanguage): string {
  let text = code;
  if (language === 'python') {
    text = text.replace(/#[^\n]*/g, '');
  } else {
    text = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '');
  }
  // Xoá nội dung trong chuỗi (kể cả chuỗi nhiều dòng của Python)
  text = text.replace(/'[^'\n]*'/g, "''").replace(/"[^"\n]*"/g, '""').replace(/"""[\s\S]*?"""/g, '""');
  return text;
}

function bracketBalance(text: string, open: string, close: string): { balanced: boolean; missingClose: boolean } {
  let depth = 0;
  let missingClose = false;
  for (const char of text) {
    if (char === open) depth += 1;
    if (char === close) {
      depth -= 1;
      if (depth < 0) missingClose = true;
    }
  }
  return { balanced: depth === 0 && !missingClose, missingClose };
}

/** Phát hiện dấu `;` bị thiếu trên một dòng lệnh (C/C++/Java) */
function findMissingSemicolon(text: string): number | undefined {
  const lines = text.split('\n');
  const statementPattern = /^\s*(?:return|break|continue|[A-Za-z_][\w:<>\[\]\*&.\s]*=[^=]|[A-Za-z_][\w:<>\[\]\*&.]*\s+[A-Za-z_]\w*\s*(?:=[^=]|\())/;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!.trim();
    if (!line) continue;
    if (/[;{}:,]$/.test(line)) continue;
    if (/\)\s*$/.test(line) || /[\-+*/%&|=<>!]\s*$/.test(line)) continue;
    if (statementPattern.test(line)) return index + 1;
  }
  return undefined;
}

/**
 * Kiểm tra lỗi biên dịch **mô phỏng**.
 * Không thay thế trình biên dịch thật (đã ghi rõ trong API_CONTRACT).
 */
export function simulateCompile(language: CodeLanguage, code: string): SimulatedCompileResult {
  const text = stripStringsAndComments(code, language);

  const braces = bracketBalance(text, '{', '}');
  if (!braces.balanced) {
    return {
      ok: false,
      compileError: 'error: số dấu ngoặc nhọn `{` và `}` không cân bằng (thiếu hoặc thừa một dấu).',
    };
  }
  const parens = bracketBalance(text, '(', ')');
  if (!parens.balanced) {
    return {
      ok: false,
      compileError: 'error: số dấu ngoặc tròn `(` và `)` không cân bằng.',
    };
  }
  const brackets = bracketBalance(text, '[', ']');
  if (!brackets.balanced) {
    return {
      ok: false,
      compileError: 'error: số dấu ngoặc vuông `[` và `]` không cân bằng.',
    };
  }

  if (language === 'java' && !/\bclass\s+\w+/.test(text)) {
    return { ok: false, compileError: 'error: không tìm thấy khai báo `class` trong tệp Java.' };
  }

  if (BRACE_LANGUAGES.includes(language)) {
    const missingSemicolon = findMissingSemicolon(text);
    if (missingSemicolon !== undefined) {
      return {
        ok: false,
        compileError: `error: dòng ${missingSemicolon} có thể thiếu dấu \`;\` ở cuối câu lệnh.`,
      };
    }
  }

  if (language === 'python') {
    const lines = text.split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]!;
      const trimmed = line.trim();
      if (/^(def|if|elif|else|for|while|try|except|finally|with|class)\b/.test(trimmed) && !trimmed.endsWith(':')) {
        return {
          ok: false,
          compileError: `SyntaxError: dòng ${index + 1} — câu lệnh \`${trimmed.split(/\s/)[0]}\` phải kết thúc bằng dấu \`:\`.`,
        };
      }
    }
  }

  return { ok: true };
}

export type StructureFailure =
  | 'placeholder'
  | 'missing-functions'
  | 'missing-keywords'
  | 'forbidden'
  | 'unchanged-starter';

export interface SimulatedStructureResult {
  ok: boolean;
  failure?: StructureFailure;
  /** Chi tiết để hiển thị cho sinh viên (mô phỏng) */
  detail?: string;
}

/** Chuẩn hoá mã nguồn để so sánh "còn nguyên starter hay không" */
function canonical(code: string): string {
  return code.replace(/\s+/g, ' ').trim();
}

/**
 * Kiểm tra cấu trúc bài nộp theo luật mô phỏng.
 *
 * @param code mã nguồn sinh viên nộp
 * @param rules luật của bài (hàm/từ khoá bắt buộc)
 * @param starterCode khung mã gốc của ngôn ngữ tương ứng
 */
export function checkSimulatedStructure(
  code: string,
  rules: ProblemSimulationRules | undefined,
  starterCode?: string,
): SimulatedStructureResult {
  if (starterCode && canonical(code) === canonical(starterCode)) {
    return { ok: false, failure: 'unchanged-starter', detail: 'Bài nộp vẫn còn nguyên khung mã gốc, chưa viết thêm nội dung.' };
  }

  const requiredFunctions = rules?.requiredFunctions ?? [];
  const missing = requiredFunctions.filter((name) => !new RegExp(`\\b${name}\\s*\\(`).test(code));
  if (missing.length > 0) {
    return {
      ok: false,
      failure: 'missing-functions',
      detail: `Thiếu hàm bắt buộc: ${missing.join(', ')}.`,
    };
  }

  const requiredKeywords = rules?.requiredKeywords ?? [];
  const missingKeywords = requiredKeywords.filter((keyword) => !code.includes(keyword));
  if (missingKeywords.length > 0) {
    return {
      ok: false,
      failure: 'missing-keywords',
      detail: `Bài làm chưa dùng: ${missingKeywords.join(', ')}.`,
    };
  }

  const forbidden = rules?.forbiddenKeywords ?? [];
  const used = forbidden.filter((keyword) => code.includes(keyword));
  if (used.length > 0) {
    return { ok: false, failure: 'forbidden', detail: `Không được dùng: ${used.join(', ')}.` };
  }

  return { ok: true };
}
