import { formatTimecode } from '@/lib/format';
import { classifyQuestion, similarity, tokenize } from '@/lib/ai-questions';
import { corpusAudience, type CorpusAudience } from './data/ai-corpus';
import type {
  AdvisorContext,
  AiAnswerOrigin,
  AiCacheEntry,
  AiChatMode,
  AiCitation,
  AiConfig,
  AiCorpusChunk,
  AiForumThread,
  AiRouteDecision,
  AiRouteMatch,
  AiScopeConfig,
  FaqEntry,
} from '@/types';

/**
 * ĐƯỜNG ỐNG PHÂN LUỒNG TIẾT KIỆM AI (mốc 3, mục 3).
 *
 * Thứ tự xử lý (dừng ở bước đầu tiên đủ tin cậy):
 *   1. FAQ do giảng viên xác nhận  → miễn phí
 *   2. Cache ngữ nghĩa dùng chung   → miễn phí
 *   3. Câu hỏi tương tự trên diễn đàn → miễn phí
 *   4. Truy xuất tài liệu (top 3–5)  → nếu dưới ngưỡng thì KHÔNG gọi model
 *   5. Model nhỏ (tra cứu) hoặc model mạnh (suy luận/gỡ lỗi) → tốn đúng 1 lượt
 *
 * Toàn bộ logic ở đây là hàm thuần (không chạm store/mạng) nên kiểm thử được
 * độc lập. Backend thật chỉ cần thay các bước 1–5 bằng truy vấn thật nhưng giữ
 * nguyên thứ tự và hợp đồng trả về (`AiRouteDecision`).
 */

/** Thứ tự các bước phân luồng, hiển thị trong tài liệu và kiểm thử */
export const ROUTE_ORDER = ['faq', 'cache', 'forum', 'retrieval', 'model'] as const;

/* ============================ LỌC THEO PHẠM VI ============================ */

export interface ScopeTargets {
  audiences: CorpusAudience[] | 'all';
  courseId?: string;
  documentId?: string;
}

export function resolveScope(scope: AiScopeConfig, context?: AdvisorContext): ScopeTargets {
  switch (scope.scope) {
    case 'school-only':
      return { audiences: ['school'], courseId: scope.courseId };
    case 'personal-only':
      return { audiences: ['personal'], courseId: scope.courseId };
    case 'course':
      return { audiences: 'all', courseId: scope.courseId ?? context?.courseId, documentId: scope.documentId };
    case 'document':
      return { audiences: 'all', courseId: scope.courseId ?? context?.courseId, documentId: scope.documentId ?? context?.documentId };
    default:
      return { audiences: 'all', courseId: scope.courseId, documentId: scope.documentId };
  }
}

export function chunkInScope(chunk: AiCorpusChunk, targets: ScopeTargets): boolean {
  if (targets.documentId && chunk.documentId !== targets.documentId) return false;
  if (targets.courseId && chunk.courseId !== targets.courseId) return false;
  if (targets.audiences !== 'all' && !targets.audiences.includes(corpusAudience(chunk.documentId))) return false;
  return true;
}

function faqInScope(entry: FaqEntry, targets: ScopeTargets): boolean {
  if (targets.documentId) return false;
  if (targets.courseId && entry.courseId !== targets.courseId) return false;
  if (targets.audiences !== 'all' && targets.audiences.length === 1 && targets.audiences[0] === 'personal') return false;
  return true;
}

function forumInScope(thread: AiForumThread, targets: ScopeTargets): boolean {
  // Chỉ dùng bài diễn đàn có đáp án được chọn hoặc giảng viên xác nhận
  if (!thread.hasAcceptedAnswer && !thread.verifiedByTeacher) return false;
  if (targets.courseId && thread.courseId !== targets.courseId) return false;
  if (targets.audiences !== 'all' && targets.audiences.length === 1 && targets.audiences[0] === 'personal') return false;
  return true;
}

function cacheInScope(entry: AiCacheEntry, targets: ScopeTargets): boolean {
  if (targets.documentId && entry.documentId !== targets.documentId) return false;
  if (targets.courseId && entry.courseId !== targets.courseId) return false;
  return true;
}

/* ============================ ĐIỂM TRUY XUẤT ============================ */

/** Điểm khớp từ khoá (0-1), ổn định cho kho mock */
export function keywordScore(question: string, chunk: AiCorpusChunk): number {
  const tokens = tokenize(question);
  if (tokens.size === 0) return 0;
  let hits = 0;
  chunk.keywords.forEach((keyword) => {
    if (tokens.has(keyword)) hits += 1;
  });
  if (hits === 0) return 0;
  // Giới hạn mẫu số để các chunk có nhiều từ khoá không bị "loãng" điểm.
  const denominator = Math.max(3, Math.min(chunk.keywords.length, 6));
  return Math.min(1, hits / denominator);
}

/** Điểm tương đồng cuối cùng: max giữa ngữ nghĩa (token + tri-gram) và từ khoá */
export function retrievalScore(question: string, chunk: AiCorpusChunk): number {
  const semantic = similarity(question, chunk.text);
  const keyword = keywordScore(question, chunk) * 0.95;
  return Number(Math.max(semantic, keyword).toFixed(4));
}

/** Truy xuất top đoạn phù hợp nhất, đã sắp xếp giảm dần theo điểm */
export function retrieveMatches(
  question: string,
  corpus: AiCorpusChunk[],
  targets: ScopeTargets,
  limit = 5,
): AiRouteMatch[] {
  return corpus
    .filter((chunk) => chunkInScope(chunk, targets))
    .map<AiRouteMatch>((chunk) => ({
      kind: chunk.kind,
      documentId: chunk.documentId,
      documentTitle: chunk.documentTitle,
      courseId: chunk.courseId,
      courseName: chunk.courseName,
      pageNumber: chunk.pageNumber,
      timeSeconds: chunk.timeSeconds,
      text: chunk.text,
      score: retrievalScore(question, chunk),
      chunkId: chunk.id,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/* ============================ TRÍCH DẪN & CÂU TRẢ LỜI ============================ */

function truncate(text: string, maxLength = 240): string {
  const clean = text.trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 1)}…` : clean;
}

/** Chuyển một đoạn truy xuất thành trích dẫn hiển thị được */
export function matchToCitation(match: AiRouteMatch, index: number): AiCitation {
  return {
    id: `cit_${match.chunkId ?? index}`,
    kind: match.kind === 'video' ? 'video' : match.kind === 'forum' ? 'forum' : 'document',
    title: match.documentTitle ?? 'Nguồn học liệu',
    subtitle:
      match.kind === 'lecture-note'
        ? 'Nội dung bài giảng'
        : match.kind === 'personal-note'
          ? 'Ghi chú của bạn'
          : match.courseName,
    documentId: match.documentId,
    pageNumber: match.pageNumber,
    timeSeconds: match.timeSeconds,
    timeLabel: match.timeSeconds !== undefined ? formatTimecode(match.timeSeconds) : undefined,
    snippet: match.text,
    relevance: match.score,
    fromSharedCache: true,
  };
}

/** Model được chọn cho bước 5 */
export function modelFor(question: string, config: AiConfig): { model: string; origin: AiAnswerOrigin } {
  const kind = classifyQuestion(question);
  if (kind === 'reasoning') return { model: config.models.strong, origin: 'strong-model' };
  return { model: config.models.small, origin: 'document-small-model' };
}

function socraticHintsFor(question: string, matches: AiRouteMatch[]): string[] {
  const concept = extractConcept(question) || 'khái niệm này';
  const hints = [
    `Theo bạn, ${concept} giải quyết vấn đề gì và dùng trong tình huống nào?`,
    'Bạn thử nêu một ví dụ nhỏ (2–3 bước) rồi so sánh với định nghĩa trong tài liệu xem sao?',
  ];
  if (matches.length > 0) {
    hints.push(`Tài liệu ở mục [1] nhắc tới ${truncate(matches[0]!.text, 90)} — bạn thấy điểm mấu chốt là gì?`);
  }
  return hints.slice(0, 3);
}

function extractConcept(question: string): string {
  const words = question.replace(/\?/g, '').trim().split(/\s+/).slice(0, 6);
  return words.join(' ').replace(/^(vì sao|tại sao|why)\s+/i, '');
}

function followUpsFor(matches: AiRouteMatch[], mode: AiChatMode): string[] {
  if (mode === 'code-explain') {
    return ['Giải thích kỹ hơn dòng gây lỗi', 'Viết ví dụ tối thiểu đã sửa', 'Cách phòng lỗi này về sau'];
  }
  if (mode === 'career-advice') {
    return ['Kỹ năng nào nên học trước?', 'Cần dự án gì để chứng minh?', 'Mất bao lâu để đạt mức thực tập?'];
  }
  const first = matches[0];
  if (!first) return [];
  if (first.kind === 'video') {
    return ['Tóm tắt đoạn video này', 'Cho ví dụ khác tương tự', 'Cần lưu ý gì khi làm bài tập?'];
  }
  return ['Cho ví dụ minh hoạ cụ thể', 'Khác gì so với phần liền trước?', 'Bài tập tự luyện cho phần này'];
}

function composeSourceAnswer(input: {
  question: string;
  matches: AiRouteMatch[];
  origin: AiAnswerOrigin;
  mode: AiChatMode;
  generalKnowledge: boolean;
  revealAnswer: boolean;
}): { answer: string; citations: AiCitation[]; socraticHints: string[] } {
  const citations = input.matches.map((match, index) => matchToCitation(match, index + 1));
  const bullets = input.matches.map((match, index) => `- ${truncate(match.text, 260)} [${index + 1}]`);

  if (input.mode === 'socratic' && !input.revealAnswer) {
    const hints = socraticHintsFor(input.question, input.matches);
    const answer = [
      'Mình sẽ **không đưa đáp án ngay** để bạn tự suy luận trước nhé (chế độ gia sư gợi mở).',
      '',
      ...hints.map((hint) => `- ${hint}`),
    ].join('\n');
    return { answer, citations, socraticHints: hints };
  }

  if (input.generalKnowledge) {
    return {
      answer: [
        '⚠️ **Câu trả lời này dùng kiến thức chung, KHÔNG dựa trên tài liệu môn học.**',
        '',
        `Bạn hỏi: ${input.question}`,
        '',
        input.matches[0]
          ? `Cách hiểu phổ biến: ${truncate(input.matches[0].text, 320)}`
          : 'Mình tổng hợp từ kiến thức nền của mô hình; hãy kiểm chứng lại với giảng viên.',
        '',
        'Nếu cần bám sát chương trình, hãy gửi câu hỏi cho giảng viên hoặc đăng lên diễn đàn.',
      ].join('\n'),
      citations: [],
      socraticHints: [],
    };
  }

  const intro =
    input.origin === 'strong-model'
      ? 'Câu hỏi này cần **suy luận** nên mình dùng model mạnh để phân tích:'
      : 'Mình tổng hợp từ **học liệu của môn** như sau:';

  return {
    answer: [intro, '', ...bullets, '', 'Bạn muốn mình đi sâu vào ý nào? [1]'].join('\n'),
    citations,
    socraticHints: [],
  };
}

/* ============================ HÀM CHÍNH ============================ */

export interface RouterInput {
  question: string;
  mode: AiChatMode;
  scope: AiScopeConfig;
  config: AiConfig;
  faq: FaqEntry[];
  cache: AiCacheEntry[];
  forum: AiForumThread[];
  corpus: AiCorpusChunk[];
  context?: AdvisorContext;
  /** Người dùng đã đồng ý cho AI trả lời bằng kiến thức chung (tốn 1 lượt) */
  allowGeneralKnowledge?: boolean;
  /** Số lượt gợi ý Socratic đã có trong hội thoại */
  socraticTurns?: number;
}

function decision(partial: AiRouteDecision): AiRouteDecision {
  return partial;
}

/** Chạy đường ống phân luồng và trả về quyết định kèm câu trả lời dựng sẵn */
export function runRouter(input: RouterInput): AiRouteDecision {
  const question = input.question.trim();
  const targets = resolveScope(input.scope, input.context);
  const { config } = input;
  const revealAnswer = input.socraticTurns !== undefined && input.socraticTurns >= 2;

  /* -------- Bước 1: FAQ do giảng viên xác nhận -------- */
  let bestFaq: FaqEntry | undefined;
  let bestFaqScore = 0;
  input.faq.filter((entry) => faqInScope(entry, targets)).forEach((entry) => {
    const score = similarity(question, entry.question);
    if (score > bestFaqScore) {
      bestFaqScore = score;
      bestFaq = entry;
    }
  });
  if (bestFaq && bestFaqScore >= config.faqSimilarityThreshold) {
    const matchedFaq: FaqEntry = bestFaq;
    const composed = composeSourceAnswer({
      question,
      matches: [],
      origin: 'faq',
      mode: input.mode,
      generalKnowledge: false,
      revealAnswer,
    });
    const socratic = input.mode === 'socratic' && !revealAnswer;
    return decision({
      step: 'faq',
      origin: 'faq',
      billed: false,
      model: '',
      confidence: Number(bestFaqScore.toFixed(4)),
      threshold: config.faqSimilarityThreshold,
      matches: [],
      sourceId: matchedFaq.id,
      generalKnowledge: false,
      answer: socratic
        ? composed.answer
        : `**${matchedFaq.question}**\n\n${matchedFaq.answer}\n\n> Nguồn: FAQ môn ${matchedFaq.courseName}, do ${matchedFaq.createdBy.fullName} xác nhận.`,
      citations: [],
      socraticHints: composed.socraticHints,
      followUpQuestions: [],
      reason: 'Khớp câu hỏi đã được giảng viên xác nhận trong kho FAQ (miễn phí).',
    });
  }

  /* -------- Bước 2: Cache ngữ nghĩa -------- */
  let bestCache: AiCacheEntry | undefined;
  let bestCacheScore = 0;
  input.cache.filter((entry) => cacheInScope(entry, targets)).forEach((entry) => {
    const score = similarity(question, entry.question);
    if (score > bestCacheScore) {
      bestCacheScore = score;
      bestCache = entry;
    }
  });
  if (bestCache && bestCacheScore >= config.cacheSimilarityThreshold) {
    const entry = bestCache;
    const composed = composeSourceAnswer({
      question,
      matches: entry.citations.map((citation) => ({
        kind: citation.kind === 'video' ? 'video' : 'document',
        documentId: citation.documentId,
        documentTitle: citation.title,
        pageNumber: citation.pageNumber,
        timeSeconds: citation.timeSeconds,
        text: citation.snippet,
        score: citation.relevance,
      })),
      origin: 'cache',
      mode: input.mode,
      generalKnowledge: false,
      revealAnswer,
    });
    const socratic = input.mode === 'socratic' && !revealAnswer;
    return decision({
      step: 'cache',
      origin: 'cache',
      billed: false,
      model: '',
      confidence: Number(bestCacheScore.toFixed(4)),
      threshold: config.cacheSimilarityThreshold,
      matches: [],
      sourceId: entry.id,
      generalKnowledge: false,
      answer: socratic
        ? composed.answer
        : `Câu hỏi này đã có trong **kho câu trả lời dùng chung**, bạn không bị trừ lượt AI nhé.\n\n${entry.answer}`,
      citations: socratic ? [] : entry.citations,
      socraticHints: composed.socraticHints,
      followUpQuestions: [],
      reason: 'Khớp câu trả lời đã lưu trong cache dùng chung (miễn phí).',
    });
  }

  /* -------- Bước 3: Diễn đàn -------- */
  let bestThread: AiForumThread | undefined;
  let bestThreadScore = 0;
  input.forum.filter((thread) => forumInScope(thread, targets)).forEach((thread) => {
    const score = Math.max(similarity(question, thread.question), similarity(question, thread.title));
    if (score > bestThreadScore) {
      bestThreadScore = score;
      bestThread = thread;
    }
  });
  if (bestThread && bestThreadScore >= config.forumSimilarityThreshold) {
    const thread = bestThread;
    const citation: AiCitation = {
      id: `cit_${thread.id}`,
      kind: 'forum',
      /** Mốc 6.1: giữ id bài gốc để thẻ nguồn mở đúng trang câu hỏi diễn đàn. */
      threadId: thread.id,
      title: `Diễn đàn: ${thread.title}`,
      subtitle: `${thread.answerCount} câu trả lời${thread.verifiedByTeacher ? ', được giảng viên xác nhận' : thread.hasAcceptedAnswer ? ', có đáp án được chọn' : ''}`,
      documentId: thread.documentId,
      pageNumber: thread.pageNumber,
      timeSeconds: thread.timeSeconds,
      timeLabel: thread.timeSeconds !== undefined ? formatTimecode(thread.timeSeconds) : undefined,
      snippet: thread.answerPreview,
      relevance: Number(bestThreadScore.toFixed(4)),
      fromSharedCache: true,
    };
    const composed = composeSourceAnswer({
      question,
      matches: [
        {
          kind: thread.documentId ? 'document' : 'forum',
          documentId: thread.documentId,
          documentTitle: thread.title,
          courseName: thread.courseName,
          pageNumber: thread.pageNumber,
          timeSeconds: thread.timeSeconds,
          text: thread.answerPreview,
          score: bestThreadScore,
        },
      ],
      origin: 'forum',
      mode: input.mode,
      generalKnowledge: false,
      revealAnswer,
    });
    const socratic = input.mode === 'socratic' && !revealAnswer;
    return decision({
      step: 'forum',
      origin: 'forum',
      billed: false,
      model: '',
      confidence: Number(bestThreadScore.toFixed(4)),
      threshold: config.forumSimilarityThreshold,
      matches: [],
      sourceId: thread.id,
      generalKnowledge: false,
      answer: socratic
        ? composed.answer
        : `Câu hỏi này đã có trên **diễn đàn môn ${thread.courseName}** (${thread.answerCount} câu trả lời, ${thread.votes} lượt bình chọn).\n\n${thread.answerPreview}`,
      citations: [citation],
      socraticHints: composed.socraticHints,
      followUpQuestions: [],
      reason: 'Khớp chủ đề diễn đàn đã được thảo luận (miễn phí).',
    });
  }

  /* -------- Bước 4: Truy xuất tài liệu -------- */
  const matches = retrieveMatches(question, input.corpus, targets);
  const bestMatch = matches[0];
  const retrievalConfidence = bestMatch?.score ?? 0;
  const hasContext = retrievalConfidence >= config.documentRetrievalThreshold;

  if (!hasContext) {
    // Người dùng đã đồng ý dùng kiến thức chung ⇒ tốn 1 lượt (bước 5)
    if (input.allowGeneralKnowledge) {
      const general = composeSourceAnswer({
        question,
        matches: [],
        origin: 'strong-model',
        mode: input.mode,
        generalKnowledge: true,
        revealAnswer: true,
      });
      return decision({
        step: 'model',
        origin: 'strong-model',
        billed: true,
        model: config.models.strong,
        confidence: Number(retrievalConfidence.toFixed(4)),
        threshold: config.documentRetrievalThreshold,
        matches: [],
        generalKnowledge: true,
        answer: general.answer,
        citations: [],
        socraticHints: [],
        followUpQuestions: ['Gửi câu hỏi cho giảng viên', 'Đăng lên diễn đàn môn học'],
        reason: 'Không tìm thấy trong tài liệu; người dùng đã đồng ý dùng kiến thức chung (tốn 1 lượt).',
      });
    }

    return decision({
      step: 'no-context',
      origin: 'no-context',
      billed: false,
      model: '',
      confidence: Number(retrievalConfidence.toFixed(4)),
      threshold: config.documentRetrievalThreshold,
      matches: [],
      generalKnowledge: false,
      answer:
        'Mình không tìm thấy nội dung này trong tài liệu của môn. Bạn có thể gửi câu hỏi cho giảng viên, đăng lên diễn đàn, hoặc cho phép mình trả lời bằng kiến thức chung (tốn 1 lượt AI).',
      citations: [],
      socraticHints: [],
      followUpQuestions: [],
      reason: 'Điểm truy xuất thấp hơn ngưỡng nên KHÔNG gọi model và KHÔNG trừ lượt.',
    });
  }

  /* -------- Bước 5: Gọi model (tốn đúng 1 lượt) -------- */
  const { model, origin } = modelFor(question, config);
  // Ở chế độ gia sư gợi mở, chưa đủ lượt gợi ý thì vẫn KHÔNG cho đáp án trực tiếp
  // dù câu hỏi đã gọi model (mốc 3, mục 2).
  const composed = composeSourceAnswer({
    question,
    matches,
    origin,
    mode: input.mode,
    generalKnowledge: false,
    revealAnswer,
  });

  return decision({
    step: 'model',
    origin,
    billed: true,
    model,
    confidence: Number(retrievalConfidence.toFixed(4)),
    threshold: config.documentRetrievalThreshold,
    matches,
    generalKnowledge: false,
    answer: composed.answer,
    citations: composed.citations,
    socraticHints: composed.socraticHints,
    followUpQuestions: followUpsFor(matches, input.mode),
    reason:
      origin === 'strong-model'
        ? 'Câu hỏi cần suy luận nên dùng model mạnh (tốn 1 lượt).'
        : 'Tra cứu/định nghĩa từ tài liệu bằng model nhỏ (tốn 1 lượt).',
  });
}
