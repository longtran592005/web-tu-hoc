import type { EssayPrecheckCheck, EssayPrecheckResult } from '@/types';

/**
 * Tự kiểm tra bài tự luận — **MIỄN PHÍ, KHÔNG gọi AI** (mốc 5, mục 5.1).
 *
 * Kiểm tra: độ dài, bố cục (mở bài/kết luận/ví dụ code), độ phủ từ khoá/khái niệm
 * bắt buộc và số trích dẫn. Kết quả là một checklist đạt/chưa đạt kèm gợi ý — hoàn
 * toàn thuần nên có unit test riêng.
 *
 * Đây KHÔNG phải điểm chính thức; điểm chính thức do giảng viên chốt.
 */

export interface EssayPrecheckInput {
  content: string;
  wordLimitMin: number;
  wordLimitMax: number;
  requiredKeywords: string[];
  /** Bố cục bắt buộc, ví dụ ['mở bài', 'kết luận', 'ví dụ code'] */
  requiredSections: string[];
  minReferences: number;
  /** Thang điểm để quy đổi `suggestedScore` (mặc định 10) */
  maxScore?: number;
}

const WEIGHT_LENGTH = 0.2;
const WEIGHT_STRUCTURE = 0.4;
const WEIGHT_KEYWORDS = 0.25;
const WEIGHT_REFERENCES = 0.15;

function stripDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Đếm số từ (bỏ khoảng trắng thừa; tách theo khoảng trắng) */
export function countWords(content: string): number {
  const trimmed = content.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** Phát hiện có ví dụ code trong bài (khối ``` hoặc ≥3 dòng trông như code) */
export function hasCodeExample(content: string): boolean {
  if (/```[\s\S]*?```/.test(content)) return true;
  const codeishLines = content
    .split('\n')
    .filter((line) => /^\s{2,}|[{};=]\s*$|^\s*(def|class|public|private|function|const|let|var|for|while|if|return)\b/.test(line));
  return codeishLines.length >= 3;
}

/** Đếm số trích dẫn: markdown link, `[n]`, hoặc "Tài liệu tham khảo" */
export function countReferences(content: string): number {
  const markdownLinks = content.match(/\[[^\]]+\]\((https?:|\/)[^)]+\)/g)?.length ?? 0;
  const bracketed = content.match(/\[\d+\]/g)?.length ?? 0;
  const referencesSection = /tài liệu tham khảo|tham khảo|references/i.test(content);
  const citations = content.match(/\([A-ZÀ-Ỹ][^)]{2,40},\s*\d{4}[a-z]?\)/g)?.length ?? 0;
  return markdownLinks + bracketed + citations + (referencesSection ? 1 : 0);
}

function hasSection(content: string, section: string): boolean {
  const normalized = stripDiacritics(content);
  const target = stripDiacritics(section);
  if (target.includes('vi du') || target.includes('code')) {
    return hasCodeExample(content);
  }
  return normalized.includes(target);
}

/** So khớp từ khoá bỏ dấu, không phân biệt hoa thường */
export function containsKeyword(content: string, keyword: string): boolean {
  return stripDiacritics(content).includes(stripDiacritics(keyword.trim()));
}

export function runEssayPrecheck(input: EssayPrecheckInput): EssayPrecheckResult {
  const wordCount = countWords(input.content);
  const maxScore = input.maxScore ?? 10;
  const checks: EssayPrecheckCheck[] = [];

  /* ------------------------------- Độ dài ------------------------------- */
  const withinMin = wordCount >= input.wordLimitMin;
  const withinMax = wordCount <= input.wordLimitMax;
  const lengthPassed = withinMin && withinMax;
  checks.push({
    id: 'length',
    category: 'length',
    label: `Độ dài trong khoảng ${input.wordLimitMin}–${input.wordLimitMax} từ`,
    passed: lengthPassed,
    detail: lengthPassed
      ? `Bài có ${wordCount} từ, nằm trong khoảng cho phép.`
      : withinMin
        ? `Bài dài ${wordCount} từ, vượt giới hạn ${input.wordLimitMax} từ.`
        : `Bài mới ${wordCount} từ, cần thêm ít nhất ${input.wordLimitMin - wordCount} từ.`,
    weight: WEIGHT_LENGTH,
    score: lengthPassed ? WEIGHT_LENGTH : 0,
  });

  /* ------------------------------- Bố cục ------------------------------- */
  const sections = input.requiredSections.length > 0 ? input.requiredSections : ['mở bài', 'kết luận'];
  const sectionWeight = WEIGHT_STRUCTURE / sections.length;
  let structureScore = 0;
  sections.forEach((section, index) => {
    const passed = hasSection(input.content, section);
    if (passed) structureScore += sectionWeight;
    checks.push({
      id: `structure-${index}`,
      category: 'structure',
      label: `Có ${section}`,
      passed,
      detail: passed ? `Đã tìm thấy "${section}" trong bài.` : `Chưa thấy rõ "${section}" trong bài.`,
      weight: sectionWeight,
      score: passed ? sectionWeight : 0,
    });
  });

  /* ---------------------------- Từ khoá bắt buộc ---------------------------- */
  if (input.requiredKeywords.length > 0) {
    const keywordWeight = WEIGHT_KEYWORDS / input.requiredKeywords.length;
    let keywordScore = 0;
    input.requiredKeywords.forEach((keyword, index) => {
      const passed = containsKeyword(input.content, keyword);
      if (passed) keywordScore += keywordWeight;
      checks.push({
        id: `keyword-${index}`,
        category: 'keywords',
        label: `Đề cập "${keyword}"`,
        passed,
        detail: passed ? `Đã đề cập "${keyword}".` : `Bài chưa nhắc tới "${keyword}".`,
        weight: keywordWeight,
        score: passed ? keywordWeight : 0,
      });
    });
  }

  /* ------------------------------ Trích dẫn ------------------------------ */
  const references = countReferences(input.content);
  const referencePassed = references >= input.minReferences;
  checks.push({
    id: 'references',
    category: 'references',
    label: `Có ít nhất ${input.minReferences} trích dẫn`,
    passed: referencePassed,
    detail: referencePassed
      ? `Đã tìm thấy ${references} trích dẫn.`
      : `Hiện có ${references} trích dẫn, cần thêm ${input.minReferences - references}.`,
    weight: WEIGHT_REFERENCES,
    score: referencePassed ? WEIGHT_REFERENCES : 0,
  });

  const totalWeight = checks.reduce((sum, check) => sum + check.weight, 0);
  const totalScore = checks.reduce((sum, check) => sum + check.score, 0);
  const score = totalWeight > 0 ? Math.round((totalScore / totalWeight) * 100) : 0;

  return {
    wordCount,
    checks,
    passedCount: checks.filter((check) => check.passed).length,
    totalCount: checks.length,
    score,
    suggestedScore: Math.round((score / 100) * maxScore * 10) / 10,
    ranAt: new Date().toISOString(),
  };
}
