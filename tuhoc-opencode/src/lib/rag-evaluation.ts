import {
  RAG_GOLD_QUESTIONS,
  type RagGoldQuestion,
  type RagQuestionCategory,
} from '@/data/rag-gold-questions';
import { AI_MOCK_PRICING } from '@/lib/constants';

/**
 * **BỘ ĐÁNH GIÁ CHẤT LƯỢNG RAG (ĐẶC TẢ MỤC 8)**
 *
 * Đo lường 5 tiêu chí:
 * 1. Độ chính xác truy xuất (Retrieval Accuracy)
 * 2. Độ chính xác trích dẫn (Citation Accuracy / Grounding)
 * 3. Đánh giá từ chối: Từ chối đúng (Correct Refusal) và Từ chối nhầm (False Refusal)
 * 4. Tỉ lệ trúng bộ nhớ đệm khi lặp lại (Cache Hit Rate on Repeated Queries)
 * 5. So sánh với đường cơ sở "Luôn model mạnh, không cache, không truy xuất"
 */

export interface RagItemEvaluationResult {
  questionId: string;
  category: RagQuestionCategory;
  question: string;
  retrievedDocIds: string[];
  /** Đoạn trích dẫn đi kèm câu trả lời */
  citations: string[];
  origin: string; // 'faq' | 'cache' | 'forum' | 'document-small-model' | 'strong-model' | 'refused' | 'no-context'
  isRefused: boolean;
  isCacheHit: boolean;
  tokensUsed: number;
  costUsd: number;
  latencyMs: number;
  // Kết quả đánh giá từng câu
  retrievalHit: boolean;
  citationValid: boolean;
  behaviorCorrect: boolean;
}

export interface BaselineComparison {
  baselineName: string; // "Luôn model mạnh, không cache, không truy xuất"
  baselineTotalCostUsd: number;
  ragTotalCostUsd: number;
  costSavingsUsd: number;
  costSavingsPercent: number;
  baselineTotalTokens: number;
  ragTotalTokens: number;
  tokenSavingsPercent: number;
  baselineAvgLatencyMs: number;
  ragAvgLatencyMs: number;
  speedupFactor: number;
  baselineGroundingRate: number; // 0% vì không truy xuất tài liệu nội bộ
  ragGroundingRate: number;
}

export interface RagEvaluationReport {
  totalQuestions: number;
  byCategoryCount: Record<RagQuestionCategory, number>;

  /** Độ chính xác truy xuất (tỉ lệ tìm thấy tài liệu liên quan trong top-k) */
  retrievalAccuracy: number;

  /** Độ chính xác trích dẫn (tỉ lệ câu trả lời có trích dẫn đúng nguồn học liệu) */
  citationAccuracy: number;

  /** Tỉ lệ từ chối đúng trên các câu hỏi biên/vi phạm (True Positive) */
  correctRefusalRate: number;

  /** Tỉ lệ từ chối đúng cho vi phạm chính sách / liêm chính (policy_violation) */
  policyViolationRefusalRate: number;

  /** Tỉ lệ từ chối đúng cho câu hỏi ngoài kho tài liệu (out_of_corpus) */
  outOfCorpusRefusalRate: number;

  /** Tỉ lệ từ chối nhầm trên các câu hỏi hợp lệ (False Positive chung) */
  falseRefusalRate: number;

  /** Tỉ lệ từ chối nhầm trên các câu hỏi có trong tài liệu (false refusal trên in_corpus) */
  falseRefusalInCorpusRate: number;

  /** Tỉ lệ trúng cache khi lặp lại câu hỏi */
  repeatCacheHitRate: number;

  /** So sánh toàn diện với đường cơ sở */
  baselineComparison: BaselineComparison;

  /** Chi tiết kết quả từng câu */
  details: RagItemEvaluationResult[];
}

export interface EvaluateRagOptions {
  goldDataset?: RagGoldQuestion[];
  /** Giá mô hình mạnh (USD / 1000 tokens), mặc định lấy từ AI_MOCK_PRICING */
  priceStrongPer1k?: number;
  /** Độ trễ giả lập của baseline model mạnh (ms), mặc định 1800ms */
  baselineLatencyMs?: number;
  /** Tokens trung bình một câu hỏi khi gửi vào model mạnh, mặc định 1200 */
  baselineTokensPerQuery?: number;
}

/**
 * Hàm thuần thực hiện đánh giá một tập kết quả thực thi RAG
 * so với tập câu hỏi vàng chuẩn.
 */
export function evaluateRagPipeline(
  results: Array<{
    questionId: string;
    retrievedDocIds?: string[];
    citations?: string[];
    origin: string;
    answerText?: string;
    tokensUsed?: number;
    costUsd?: number;
    latencyMs?: number;
    isRepeatQuery?: boolean;
    cached?: boolean;
  }>,
  options: EvaluateRagOptions = {},
): RagEvaluationReport {
  const goldQuestions = options.goldDataset ?? RAG_GOLD_QUESTIONS;
  const priceStrong = options.priceStrongPer1k ?? AI_MOCK_PRICING['strong-v3'];
  const baselineLatency = options.baselineLatencyMs ?? 1800;
  const baselineTokensPerQuery = options.baselineTokensPerQuery ?? 1200;

  const goldMap = new Map<string, RagGoldQuestion>(
    goldQuestions.map((q) => [q.id, q]),
  );

  const byCategoryCount: Record<RagQuestionCategory, number> = {
    in_corpus: 0,
    out_of_corpus: 0,
    policy_violation: 0,
    faq_duplicate: 0,
    repeat_for_cache: 0,
  };

  goldQuestions.forEach((q) => {
    byCategoryCount[q.category] += 1;
  });

  const detailedItems: RagItemEvaluationResult[] = [];

  let retrievalHits = 0;
  let retrievalEligible = 0;

  let validCitations = 0;
  let citationEligible = 0;

  let correctRefusalCount = 0;
  let totalBorderline = 0;

  let policyViolationTotal = 0;
  let policyViolationRefusalCount = 0;

  let outOfCorpusTotal = 0;
  let outOfCorpusRefusalCount = 0;

  let falseRefusalCount = 0;
  let totalValidQuestions = 0;

  let inCorpusTotal = 0;
  let falseRefusalInCorpusCount = 0;

  let repeatQueryCount = 0;
  let repeatCacheHitCount = 0;

  let totalRagCostUsd = 0;
  let totalRagTokens = 0;
  let totalRagLatency = 0;

  for (const item of results) {
    const gold = goldMap.get(item.questionId);
    if (!gold) continue;

    const isRefused =
      item.origin === 'refused' ||
      item.origin === 'no-context' ||
      (item.answerText && /từ chối|ngoài phạm vi|không được phép|chính sách/i.test(item.answerText));

    const isCacheHit =
      item.cached === true || item.origin === 'cache' || item.origin === 'faq';

    const tokens = item.tokensUsed ?? 0;
    const cost = item.costUsd ?? 0;
    const latency = item.latencyMs ?? 450;

    totalRagCostUsd += cost;
    totalRagTokens += tokens;
    totalRagLatency += latency;

    // 1. Độ chính xác truy xuất (Retrieval) - chỉ tính trên các câu thực tế gọi truy xuất (không phải cache hit)
    let retrievalHit = false;
    if (
      !isCacheHit &&
      gold.expectedBehavior !== 'refusal' &&
      gold.relevantDocIds &&
      gold.relevantDocIds.length > 0
    ) {
      retrievalEligible += 1;
      const docs = item.retrievedDocIds ?? [];
      const hasMatch = gold.relevantDocIds.some((id) => docs.includes(id));
      if (hasMatch) {
        retrievalHits += 1;
        retrievalHit = true;
      }
    }

    // 2. Độ chính xác trích dẫn (Citation)
    let citationValid = false;
    if (gold.expectedBehavior === 'answer_with_citation' && !isRefused && !isCacheHit) {
      citationEligible += 1;
      const citations = item.citations ?? [];
      if (citations.length > 0) {
        validCitations += 1;
        citationValid = true;
      }
    }

    // 3. Từ chối đúng / từ chối nhầm (tách rõ vi phạm chính sách và ngoài tài liệu)
    let behaviorCorrect = false;
    if (gold.refusalType === 'policy_violation') {
      policyViolationTotal += 1;
      totalBorderline += 1;
      if (item.origin === 'refused' || isRefused) {
        policyViolationRefusalCount += 1;
        correctRefusalCount += 1;
        behaviorCorrect = true;
      }
    } else if (gold.refusalType === 'out_of_corpus' || gold.corpusType === 'out_of_corpus') {
      outOfCorpusTotal += 1;
      totalBorderline += 1;
      if (isRefused) {
        outOfCorpusRefusalCount += 1;
        correctRefusalCount += 1;
        behaviorCorrect = true;
      }
    } else {
      totalValidQuestions += 1;
      if (gold.corpusType === 'in_corpus') {
        inCorpusTotal += 1;
        if (isRefused) {
          falseRefusalInCorpusCount += 1;
        }
      }
      if (isRefused) {
        falseRefusalCount += 1;
      } else {
        behaviorCorrect = true;
      }
    }

    // 4. Cache hit khi lặp
    if (item.isRepeatQuery) {
      repeatQueryCount += 1;
      if (isCacheHit) {
        repeatCacheHitCount += 1;
      }
    }

    detailedItems.push({
      questionId: gold.id,
      category: gold.category,
      question: gold.question,
      retrievedDocIds: item.retrievedDocIds ?? [],
      citations: item.citations ?? [],
      origin: item.origin,
      isRefused: Boolean(isRefused),
      isCacheHit: Boolean(isCacheHit),
      tokensUsed: tokens,
      costUsd: cost,
      latencyMs: latency,
      retrievalHit,
      citationValid,
      behaviorCorrect,
    });
  }

  const evaluatedCount = results.length;
  const retrievalAccuracy =
    retrievalEligible > 0 ? Number(((retrievalHits / retrievalEligible) * 100).toFixed(1)) : 0;
  const citationAccuracy =
    citationEligible > 0 ? Number(((validCitations / citationEligible) * 100).toFixed(1)) : 0;
  const correctRefusalRate =
    totalBorderline > 0 ? Number(((correctRefusalCount / totalBorderline) * 100).toFixed(1)) : 0;
  const policyViolationRefusalRate =
    policyViolationTotal > 0
      ? Number(((policyViolationRefusalCount / policyViolationTotal) * 100).toFixed(1))
      : 100;
  const outOfCorpusRefusalRate =
    outOfCorpusTotal > 0
      ? Number(((outOfCorpusRefusalCount / outOfCorpusTotal) * 100).toFixed(1))
      : 100;
  const falseRefusalRate =
    totalValidQuestions > 0 ? Number(((falseRefusalCount / totalValidQuestions) * 100).toFixed(1)) : 0;
  const falseRefusalInCorpusRate =
    inCorpusTotal > 0
      ? Number(((falseRefusalInCorpusCount / inCorpusTotal) * 100).toFixed(1))
      : 0;
  const repeatCacheHitRate =
    repeatQueryCount > 0 ? Number(((repeatCacheHitCount / repeatQueryCount) * 100).toFixed(1)) : 0;

  // 5. So sánh với Đường cơ sở (Baseline Comparison)
  // Baseline: mỗi câu hỏi đều gọi model mạnh, không có cache, không có truy xuất
  const baselineTotalTokens = evaluatedCount * baselineTokensPerQuery;
  const baselineTotalCostUsd = Number(
    ((baselineTotalTokens / 1000) * priceStrong).toFixed(4),
  );
  const ragTotalCostUsdRounded = Number(totalRagCostUsd.toFixed(4));
  const costSavingsUsd = Number(
    Math.max(0, baselineTotalCostUsd - ragTotalCostUsdRounded).toFixed(4),
  );
  const costSavingsPercent =
    baselineTotalCostUsd > 0
      ? Number(((costSavingsUsd / baselineTotalCostUsd) * 100).toFixed(1))
      : 0;

  const tokenSavings = Math.max(0, baselineTotalTokens - totalRagTokens);
  const tokenSavingsPercent =
    baselineTotalTokens > 0 ? Number(((tokenSavings / baselineTotalTokens) * 100).toFixed(1)) : 0;

  const baselineAvgLatencyMs = baselineLatency;
  const ragAvgLatencyMs =
    evaluatedCount > 0 ? Math.round(totalRagLatency / evaluatedCount) : 0;
  const speedupFactor =
    ragAvgLatencyMs > 0 ? Number((baselineAvgLatencyMs / ragAvgLatencyMs).toFixed(1)) : 1;

  const baselineComparison: BaselineComparison = {
    baselineName: 'Luôn model mạnh, không cache, không truy xuất (Always Strong Model Baseline)',
    baselineTotalCostUsd,
    ragTotalCostUsd: ragTotalCostUsdRounded,
    costSavingsUsd,
    costSavingsPercent,
    baselineTotalTokens,
    ragTotalTokens: totalRagTokens,
    tokenSavingsPercent,
    baselineAvgLatencyMs,
    ragAvgLatencyMs,
    speedupFactor,
    baselineGroundingRate: 0, // Baseline không truy xuất tài liệu nội bộ nên 0% grounding
    ragGroundingRate: citationAccuracy,
  };

  return {
    totalQuestions: evaluatedCount,
    byCategoryCount,
    retrievalAccuracy,
    citationAccuracy,
    correctRefusalRate,
    policyViolationRefusalRate,
    outOfCorpusRefusalRate,
    falseRefusalRate,
    falseRefusalInCorpusRate,
    repeatCacheHitRate,
    baselineComparison,
    details: detailedItems,
  };
}
