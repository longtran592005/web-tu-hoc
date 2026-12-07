import { describe, expect, it } from 'vitest';
import { mockAiConfig, mockFaqEntries } from '../data/ai';
import { mockCacheEntries, mockForumThreads, mockCorpusChunks } from '../data/ai-corpus';
import { ROUTE_ORDER, chunkInScope, modelFor, resolveScope, retrieveMatches, runRouter } from '../ai-router';
import type { AiConfig, AiCorpusChunk, AiScopeConfig, FaqEntry } from '@/types';

/**
 * ĐƯỜNG ỐNG PHÂN LUỒNG TIẾT KIỆM AI (mốc 3, mục 3).
 *
 * Nguyên tắc vàng: chỉ hai model (nhỏ/mạnh) mới tốn 1 lượt; FAQ, cache, diễn đàn
 * và truy xuất tài liệu luôn miễn phí. Test chốt đúng thứ tự và các ngưỡng.
 */

const config: AiConfig = mockAiConfig;

function route(
  question: string,
  options: {
    mode?: 'rag' | 'socratic' | 'code-explain' | 'career-advice';
    scope?: AiScopeConfig;
    allowGeneralKnowledge?: boolean;
    socraticTurns?: number;
    configOverride?: Partial<AiConfig>;
    faq?: FaqEntry[];
    cache?: typeof mockCacheEntries;
    forum?: typeof mockForumThreads;
    corpus?: AiCorpusChunk[];
  } = {},
) {
  return runRouter({
    question,
    mode: options.mode ?? 'rag',
    scope: options.scope ?? { scope: 'all', semanticEnabled: true },
    config: { ...config, ...options.configOverride },
    faq: options.faq ?? mockFaqEntries,
    cache: options.cache ?? mockCacheEntries,
    forum: options.forum ?? mockForumThreads,
    corpus: options.corpus ?? mockCorpusChunks,
    allowGeneralKnowledge: options.allowGeneralKnowledge,
    socraticTurns: options.socraticTurns,
  });
}

describe('ai-router · thứ tự các bước', () => {
  it('thứ tự cố định: FAQ → cache → diễn đàn → truy xuất → model', () => {
    expect([...ROUTE_ORDER]).toEqual(['faq', 'cache', 'forum', 'retrieval', 'model']);
  });
});

describe('ai-router · các bước miễn phí', () => {
  it('câu khớp FAQ được trả lời miễn phí và không dùng model', () => {
    const decision = route('Vì sao effect trong useEffect chạy hai lần?');
    expect(decision.step).toBe('faq');
    expect(decision.origin).toBe('faq');
    expect(decision.billed).toBe(false);
    expect(decision.model).toBe('');
    expect(decision.confidence).toBeGreaterThanOrEqual(config.faqSimilarityThreshold);
  });

  it('câu khớp cache được trả lời miễn phí và giữ nguyên trích dẫn', () => {
    const decision = route('Hàm cửa sổ trong SQL khác gì GROUP BY?');
    expect(decision.step).toBe('cache');
    expect(decision.billed).toBe(false);
    expect(decision.citations.length).toBeGreaterThan(0);
    expect(decision.citations[0]!.documentId).toBe('doc_db_slide_sql');
  });

  it('câu khớp diễn đàn được trả lời miễn phí kèm trích dẫn diễn đàn', () => {
    const decision = route('Em có nên bọc mọi giá trị tính toán bằng useMemo không?');
    expect(decision.step).toBe('forum');
    expect(decision.billed).toBe(false);
    expect(decision.citations[0]!.kind).toBe('forum');
  });

  it('câu ngoài phạm vi tài liệu bị từ chối và KHÔNG gọi model', () => {
    const decision = route('Thời tiết Hà Nội hôm nay thế nào?');
    expect(decision.step).toBe('no-context');
    expect(decision.origin).toBe('no-context');
    expect(decision.billed).toBe(false);
    expect(decision.citations).toEqual([]);
    expect(decision.confidence).toBeLessThan(config.documentRetrievalThreshold);
  });
});

describe('ai-router · bước gọi model (tốn đúng 1 lượt)', () => {
  it('câu tra cứu từ tài liệu dùng model nhỏ, tốn 1 lượt và có trích dẫn', () => {
    const decision = route('Cây nhị phân tìm kiếm là gì?');
    expect(decision.step).toBe('model');
    expect(decision.origin).toBe('document-small-model');
    expect(decision.model).toBe(config.models.small);
    expect(decision.billed).toBe(true);
    expect(decision.citations.length).toBeGreaterThan(0);
    expect(decision.citations.every((citation) => citation.pageNumber !== undefined || citation.timeSeconds !== undefined)).toBe(true);
  });

  it('câu về video trả về trích dẫn video kèm đúng mốc thời gian', () => {
    const decision = route('Giải phóng bộ nhớ khi xoá node trong danh sách liên kết');
    expect(decision.step).toBe('model');
    expect(decision.billed).toBe(true);
    const video = decision.citations.find((citation) => citation.kind === 'video');
    expect(video?.documentId).toBe('doc_dsa_youtube_linkedlist');
    expect(typeof video?.timeSeconds).toBe('number');
    expect(video?.timeLabel).toMatch(/^\d{2}:\d{2}$/);
  });

  it('câu cần suy luận dùng model mạnh', () => {
    const { model, origin } = modelFor('Vì sao bộ nhớ bị rò rỉ khi quên free con trỏ?', config);
    expect(model).toBe(config.models.strong);
    expect(origin).toBe('strong-model');
  });

  it('chỉ bước model mới bị tính lượt AI', () => {
    const freeSteps = ['faq', 'cache', 'forum', 'retrieval'] as const;
    const launcher: Record<(typeof freeSteps)[number], string> = {
      faq: 'Vì sao effect trong useEffect chạy hai lần?',
      cache: 'Hàm cửa sổ trong SQL khác gì GROUP BY?',
      forum: 'Em có nên bọc mọi giá trị tính toán bằng useMemo không?',
      retrieval: 'Thời tiết Hà Nội hôm nay thế nào?',
    };
    freeSteps.forEach((step) => {
      const decision = route(launcher[step]);
      if (decision.step === step || decision.step === 'no-context') {
        expect(decision.billed).toBe(false);
      }
    });
  });
});

describe('ai-router · ngưỡng tự tin', () => {
  it('nâng ngưỡng truy xuất lên cao thì câu hỏi tài liệu bị coi là thiếu ngữ cảnh', () => {
    const strict = route('Cây nhị phân tìm kiếm là gì?', {
      configOverride: { documentRetrievalThreshold: 0.995 },
    });
    expect(strict.step).toBe('no-context');
    expect(strict.billed).toBe(false);
  });

  it('hạ ngưỡng FAQ xuống thấp thì câu gần giống cũng khớp FAQ (miễn phí)', () => {
    const loose = route('Cho mình hỏi về effect chạy hai lần trong useEffect?', {
      configOverride: { faqSimilarityThreshold: 0.2 },
    });
    expect(loose.step).toBe('faq');
    expect(loose.billed).toBe(false);
  });
});

describe('ai-router · thiếu ngữ cảnh nhưng người dùng đồng ý dùng kiến thức chung', () => {
  it('đi sang model mạnh, có tính lượt và ghi rõ KHÔNG dựa trên tài liệu', () => {
    const decision = route('Thời tiết Hà Nội hôm nay thế nào?', { allowGeneralKnowledge: true });
    expect(decision.step).toBe('model');
    expect(decision.billed).toBe(true);
    expect(decision.generalKnowledge).toBe(true);
    expect(decision.model).toBe(config.models.strong);
    expect(decision.answer).toContain('KHÔNG dựa trên tài liệu');
    expect(decision.citations).toEqual([]);
  });
});

describe('ai-router · chế độ gia sư gợi mở (Socratic)', () => {
  it('chưa đủ lượt gợi ý thì chỉ hỏi ngược, chưa cho đáp án', () => {
    const decision = route('Cây nhị phân tìm kiếm là gì?', { mode: 'socratic', socraticTurns: 0 });
    expect(decision.socraticHints.length).toBeGreaterThan(0);
    expect(decision.answer).toContain('không đưa đáp án ngay');
  });

  it('sau khi đã có ≥2 lượt gợi ý thì cho xem đáp án', () => {
    const decision = route('Cây nhị phân tìm kiếm là gì?', { mode: 'socratic', socraticTurns: 2 });
    expect(decision.socraticHints).toEqual([]);
    expect(decision.answer).toContain('học liệu');
    expect(decision.billed).toBe(true);
  });

  it('câu hỏi khớp FAQ vẫn miễn phí trong chế độ gia sư gợi mở', () => {
    const decision = route('Vì sao effect trong useEffect chạy hai lần?', {
      mode: 'socratic',
      socraticTurns: 0,
    });
    expect(decision.step).toBe('faq');
    expect(decision.billed).toBe(false);
  });
});

describe('ai-router · lọc theo phạm vi', () => {
  const chunk = (documentId: string, courseId: string): AiCorpusChunk => ({
    id: `chunk_${documentId}`,
    kind: 'document',
    documentId,
    documentTitle: 'Nguồn',
    courseId,
    courseName: 'Môn',
    pageNumber: 1,
    text: 'nội dung',
    keywords: ['noi', 'dung'],
    fromSharedCache: false,
  });

  it('phạm vi học liệu của trường chỉ nhận tài liệu nhà trường', () => {
    const targets = resolveScope({ scope: 'school-only', semanticEnabled: true });
    expect(chunkInScope(chunk('doc_dsa_textbook', 'crs_dsa'), targets)).toBe(true);
    expect(chunkInScope(chunk('doc_my_pdf_dsa_notes', 'crs_dsa'), targets)).toBe(false);
  });

  it('phạm vi tài liệu của tôi chỉ nhận tài liệu cá nhân', () => {
    const targets = resolveScope({ scope: 'personal-only', semanticEnabled: true });
    expect(chunkInScope(chunk('doc_my_pdf_dsa_notes', 'crs_dsa'), targets)).toBe(true);
    expect(chunkInScope(chunk('doc_dsa_textbook', 'crs_dsa'), targets)).toBe(false);
  });

  it('phạm vi một tài liệu chỉ truy xuất đúng tài liệu đó', () => {
    const targets = resolveScope({ scope: 'document', documentId: 'doc_dsa_textbook', semanticEnabled: true });
    const matches = retrieveMatches('Cây nhị phân tìm kiếm là gì?', mockCorpusChunks, targets);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((match) => match.documentId === 'doc_dsa_textbook')).toBe(true);
  });

  it('phạm vi cá nhân không dùng FAQ hay diễn đàn', () => {
    const decision = route('Vì sao effect trong useEffect chạy hai lần?', {
      scope: { scope: 'personal-only', semanticEnabled: true },
    });
    expect(decision.step).not.toBe('faq');
    expect(decision.step).not.toBe('forum');
  });
});

describe('ai-router · chỉ dùng diễn đàn có đáp án được chọn hoặc giảng viên xác nhận', () => {
  it('chấp nhận bài diễn đàn khi có giảng viên xác nhận (verifiedByTeacher: true)', () => {
    const decision = route('Vì sao chèn giữa danh sách liên kết là O(n)?', {
      faq: [],
      cache: [],
    });
    expect(decision.step).toBe('forum');
    expect(decision.billed).toBe(false);
    expect(decision.sourceId).toBe('forum_1');
  });

  it('chấp nhận bài diễn đàn khi có câu trả lời được chọn (hasAcceptedAnswer: true)', () => {
    const threadWithAccepted = {
      ...mockForumThreads[0],
      id: 'forum_accepted_only',
      title: 'Hỏi về thuật toán Dijkstra',
      question: 'Khi nào Dijkstra không chạy đúng với trọng số âm?',
      hasAcceptedAnswer: true,
      verifiedByTeacher: false, // Không có GV xác nhận, nhưng CÓ accepted answer
    };
    const decision = route('Khi nào Dijkstra không chạy đúng với trọng số âm?', {
      faq: [],
      cache: [],
      forum: [threadWithAccepted],
    });
    expect(decision.step).toBe('forum');
    expect(decision.billed).toBe(false);
    expect(decision.sourceId).toBe('forum_accepted_only');
  });

  it('KHÔNG dùng bài diễn đàn khi câu trả lời CHƯA được chọn và CHƯA có GV xác nhận', () => {
    // forum_6 trong mock data có hasAcceptedAnswer: false và verifiedByTeacher: false
    const decision = route('Em phân biệt semaphore đếm và mutex thế nào ạ?', {
      faq: [],
      cache: [],
      // chỉ truyền forum_6 vào
      forum: mockForumThreads.filter((t) => t.id === 'forum_6'),
    });
    // Router PHẢI bỏ qua forum_6 vì chưa đủ điều kiện tin cậy
    expect(decision.step).not.toBe('forum');
  });

  it('bài chưa được chọn đáp án trong danh sách hỗn hợp sẽ bị bỏ qua để dùng bài hợp lệ khác hoặc chuyển sang model', () => {
    const unacceptedThread = {
      ...mockForumThreads[0],
      id: 'forum_unaccepted',
      title: 'Cách cài đặt Red-Black Tree',
      question: 'Làm sao cân bằng cây đỏ đen khi chèn node mới?',
      hasAcceptedAnswer: false,
      verifiedByTeacher: false,
    };
    const decision = route('Làm sao cân bằng cây đỏ đen khi chèn node mới?', {
      faq: [],
      cache: [],
      forum: [unacceptedThread],
      corpus: [],
      allowGeneralKnowledge: true,
    });
    expect(decision.step).not.toBe('forum');
    // Khi forum bị bỏ qua và không có corpus, router chuyển tiếp tới model
    expect(decision.step).toBe('model');
    expect(decision.billed).toBe(true);
  });
});
