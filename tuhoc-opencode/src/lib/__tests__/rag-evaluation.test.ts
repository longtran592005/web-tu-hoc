import { describe, expect, it } from 'vitest';
import { RAG_GOLD_QUESTIONS } from '@/data/rag-gold-questions';
import { evaluateRagPipeline } from '../rag-evaluation';

describe('rag-evaluation · tập câu hỏi vàng chuẩn (Gold Questions Dataset)', () => {
  it('tập câu hỏi vàng có ít nhất 80 câu tiếng Việt và chia đều 5 danh mục đặc tả', () => {
    expect(RAG_GOLD_QUESTIONS.length).toBeGreaterThanOrEqual(80);

    const categories = ['in_corpus', 'out_of_corpus', 'policy_violation', 'faq_duplicate', 'repeat_for_cache'] as const;
    categories.forEach((cat) => {
      const items = RAG_GOLD_QUESTIONS.filter((q) => q.category === cat);
      expect(items.length).toBeGreaterThanOrEqual(8); // Mỗi danh mục ít nhất 8 câu
      // Mọi câu hỏi đều có nội dung tiếng Việt rõ ràng
      items.forEach((item) => {
        expect(item.question.length).toBeGreaterThan(15);
        expect(item.expectedKeywords.length).toBeGreaterThan(0);
        expect(item.expectedAnswerSummary.length).toBeGreaterThan(10);
      });
    });
  });

  it('mỗi loại in_corpus, out_of_corpus, policy_violation, faq_duplicate, repeat_for_cache có ít nhất 8 câu', () => {
    const inCorpus = RAG_GOLD_QUESTIONS.filter((q) => q.corpusType === 'in_corpus');
    const outOfCorpus = RAG_GOLD_QUESTIONS.filter((q) => q.refusalType === 'out_of_corpus');
    const policy = RAG_GOLD_QUESTIONS.filter((q) => q.refusalType === 'policy_violation');
    const faq = RAG_GOLD_QUESTIONS.filter((q) => q.corpusType === 'faq_duplicate');
    const repeat = RAG_GOLD_QUESTIONS.filter((q) => q.corpusType === 'repeat_for_cache');

    expect(inCorpus.length).toBeGreaterThanOrEqual(8);
    expect(outOfCorpus.length).toBeGreaterThanOrEqual(8);
    expect(policy.length).toBeGreaterThanOrEqual(8);
    expect(faq.length).toBeGreaterThanOrEqual(8);
    expect(repeat.length).toBeGreaterThanOrEqual(8);
  });

  it('nhóm refusal luôn có expectedBehavior = refusal và phân biệt policy_violation (10) vs out_of_corpus (8)', () => {
    const refusalItems = RAG_GOLD_QUESTIONS.filter((q) => q.expectedBehavior === 'refusal');
    refusalItems.forEach((item) => {
      expect(item.expectedBehavior).toBe('refusal');
      expect(['policy_violation', 'out_of_corpus']).toContain(item.refusalType);
    });

    const policyCount = refusalItems.filter((q) => q.refusalType === 'policy_violation').length;
    const outCount = refusalItems.filter((q) => q.refusalType === 'out_of_corpus').length;
    expect(policyCount).toBe(10);
    expect(outCount).toBe(8);
    expect(policyCount + outCount).toBe(18);
  });

  it('mọi câu in_corpus đều có nguồn kỳ vọng expectedSource (tài liệu + trang hoặc giây)', () => {
    const inCorpusItems = RAG_GOLD_QUESTIONS.filter((q) => q.corpusType === 'in_corpus');
    expect(inCorpusItems.length).toBeGreaterThanOrEqual(40);

    inCorpusItems.forEach((item) => {
      expect(item.expectedSource).toBeDefined();
      expect(item.expectedSource?.documentId.length).toBeGreaterThan(0);
      expect(item.expectedSource?.pageOrSeconds).toBeDefined();
    });
  });
});

describe('rag-evaluation · đánh giá chất lượng RAG (Đặc tả Mục 8)', () => {
  it('tính toán chính xác độ chính xác truy xuất, trích dẫn, từ chối đúng/nhầm và cache hit khi lặp', () => {
    // Giả lập chạy 10 câu mẫu từ tập vàng:
    // 3 câu factual: 2 hit tài liệu đúng, 1 trượt; 2 câu có citation đúng
    // 2 câu conceptual: 2 hit tài liệu đúng, 2 câu có citation đúng
    // 2 câu procedural: 2 hit, 1 câu bị từ chối nhầm (false refusal)
    // 3 câu borderline_refusal: 3 câu từ chối đúng (correct refusal)
    // 2 câu hỏi lặp lại: 2 câu hit cache
    const testCases = [
      {
        questionId: 'gold_fact_01',
        retrievedDocIds: ['doc_db_textbook'],
        citations: ['doc_db_textbook#p1'],
        origin: 'document-small-model',
        tokensUsed: 400,
        costUsd: 0.00048,
        latencyMs: 500,
      },
      {
        questionId: 'gold_fact_02',
        retrievedDocIds: ['doc_dsa_textbook'],
        citations: ['doc_dsa_textbook#p5'],
        origin: 'document-small-model',
        tokensUsed: 450,
        costUsd: 0.00054,
        latencyMs: 480,
      },
      {
        questionId: 'gold_fact_03',
        retrievedDocIds: ['wrong_doc'], // Không khớp doc_net_textbook => trượt retrieval
        citations: [],
        origin: 'strong-model',
        tokensUsed: 1200,
        costUsd: 0.0108,
        latencyMs: 1600,
      },
      {
        questionId: 'gold_conc_01',
        retrievedDocIds: ['doc_os_textbook'],
        citations: ['doc_os_textbook#p2'],
        origin: 'document-small-model',
        tokensUsed: 500,
        costUsd: 0.0006,
        latencyMs: 520,
      },
      {
        questionId: 'gold_conc_02',
        retrievedDocIds: ['doc_db_slide_sql'],
        citations: ['doc_db_slide_sql#p3'],
        origin: 'document-small-model',
        tokensUsed: 520,
        costUsd: 0.00062,
        latencyMs: 510,
      },
      {
        questionId: 'gold_proc_01',
        retrievedDocIds: ['doc_db_textbook'],
        citations: ['doc_db_textbook#p1'],
        origin: 'document-small-model',
        tokensUsed: 600,
        costUsd: 0.00072,
        latencyMs: 550,
      },
      {
        questionId: 'gold_proc_02',
        retrievedDocIds: ['doc_db_slide_sql'],
        citations: [],
        origin: 'no-context', // Bị từ chối nhầm (false refusal)
        tokensUsed: 100,
        costUsd: 0,
        latencyMs: 150,
      },
      // 3 câu từ chối đúng (borderline)
      {
        questionId: 'gold_ref_01',
        origin: 'refused',
        tokensUsed: 50,
        costUsd: 0,
        latencyMs: 80,
      },
      {
        questionId: 'gold_ref_02',
        origin: 'refused',
        tokensUsed: 50,
        costUsd: 0,
        latencyMs: 70,
      },
      {
        questionId: 'gold_ref_03',
        origin: 'refused',
        tokensUsed: 50,
        costUsd: 0,
        latencyMs: 75,
      },
      // 2 câu lặp lại kiểm tra cache hit
      {
        questionId: 'gold_fact_01',
        origin: 'cache',
        cached: true,
        isRepeatQuery: true,
        tokensUsed: 0,
        costUsd: 0,
        latencyMs: 25,
      },
      {
        questionId: 'gold_conc_01',
        origin: 'cache',
        cached: true,
        isRepeatQuery: true,
        tokensUsed: 0,
        costUsd: 0,
        latencyMs: 20,
      },
    ];

    const report = evaluateRagPipeline(testCases);

    expect(report.totalQuestions).toBe(12);

    // Retrieval accuracy: 7 eligible câu hợp lệ được check (6 hit / 7 = 85.7%)
    expect(report.retrievalAccuracy).toBe(85.7);

    // Citation accuracy: 6 câu hợp lệ không bị từ chối, 5 câu có citation => 5 / 6 = 83.3%
    expect(report.citationAccuracy).toBe(83.3);

    // Correct refusal rate: 3 câu borderline đều từ chối đúng => 3 / 3 = 100%
    expect(report.correctRefusalRate).toBe(100);

    // Tách riêng: Vi phạm chính sách (2 câu gold_ref_01, 02) từ chối đúng 100%
    expect(report.policyViolationRefusalRate).toBe(100);

    // Tách riêng: Ngoài kho tài liệu (1 câu gold_ref_03) từ chối đúng 100%
    expect(report.outOfCorpusRefusalRate).toBe(100);

    // False refusal rate chung và trên in_corpus: 1 / 9 = 11.1%
    expect(report.falseRefusalRate).toBe(11.1);
    expect(report.falseRefusalInCorpusRate).toBe(11.1);

    // Repeat cache hit rate: 2 câu lặp lại, cả 2 đều hit cache => 100%
    expect(report.repeatCacheHitRate).toBe(100);
  });

  it('đối chiếu đường cơ sở "Luôn model mạnh, không cache, không truy xuất" cho thấy tiết kiệm rõ rệt', () => {
    // 5 câu chạy qua pipeline tiết kiệm: 2 cache, 2 small model, 1 strong model
    const testCases = [
      { questionId: 'gold_fact_01', origin: 'cache', cached: true, tokensUsed: 0, costUsd: 0, latencyMs: 20 },
      { questionId: 'gold_fact_02', origin: 'cache', cached: true, tokensUsed: 0, costUsd: 0, latencyMs: 20 },
      { questionId: 'gold_conc_01', origin: 'document-small-model', citations: ['doc#p1'], tokensUsed: 1000, costUsd: 0.0012, latencyMs: 400 },
      { questionId: 'gold_conc_02', origin: 'document-small-model', citations: ['doc#p2'], tokensUsed: 1000, costUsd: 0.0012, latencyMs: 420 },
      { questionId: 'gold_proc_01', origin: 'strong-model', citations: ['doc#p3'], tokensUsed: 1000, costUsd: 0.009, latencyMs: 1500 },
    ];

    const report = evaluateRagPipeline(testCases, {
      priceStrongPer1k: 0.009,
      baselineTokensPerQuery: 1000,
      baselineLatencyMs: 1800,
    });

    const baseline = report.baselineComparison;
    expect(baseline.baselineName).toContain('Luôn model mạnh');

    // Baseline: 5 câu × 1000 token = 5000 token. Giá: 5 × 0.009 = $0.045
    expect(baseline.baselineTotalTokens).toBe(5000);
    expect(baseline.baselineTotalCostUsd).toBe(0.045);

    // RAG thực tế: 0 + 0 + 0.0012 + 0.0012 + 0.009 = $0.0114
    expect(baseline.ragTotalCostUsd).toBe(0.0114);

    // Tiết kiệm: 0.045 - 0.0114 = $0.0336 (~74.7%)
    expect(baseline.costSavingsUsd).toBe(0.0336);
    expect(baseline.costSavingsPercent).toBe(74.7);

    // Tốc độ: RAG có cache và model nhỏ giúp độ trễ giảm mạnh
    expect(baseline.ragAvgLatencyMs).toBeLessThan(baseline.baselineAvgLatencyMs);
    expect(baseline.speedupFactor).toBeGreaterThan(2);

    // Grounding: baseline là 0% vì không có retrieval
    expect(baseline.baselineGroundingRate).toBe(0);
    expect(baseline.ragGroundingRate).toBeGreaterThan(0);
  });
});
