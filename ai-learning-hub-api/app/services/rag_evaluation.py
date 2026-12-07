"""Dịch vụ đánh giá thực nghiệm chất lượng RAG và so sánh với baseline (AI-1).

Hàm thuần (Pure Functions) chuyển từ frontend (src/lib/rag-evaluation.ts).
Đo lường 5 tiêu chí:
1. Độ chính xác truy xuất (Retrieval Accuracy)
2. Độ chính xác trích dẫn (Citation Accuracy / Grounding)
3. Đánh giá từ chối: Từ chối đúng (Correct Refusal) và Từ chối nhầm (False Refusal)
4. Tỉ lệ trúng bộ nhớ đệm khi lặp lại (Cache Hit Rate on Repeated Queries)
5. So sánh với đường cơ sở "Luôn model mạnh, không cache, không truy xuất"
"""

from __future__ import annotations

import csv
import io
import re
from typing import Any

from app.services.ai_analytics import PRICE_STRONG_PER_1K


def evaluate_rag_pipeline(
    results: list[dict[str, Any]],
    gold_questions: list[dict[str, Any]],
    price_strong_per_1k: float = PRICE_STRONG_PER_1K,
    baseline_latency_ms: int = 1800,
    baseline_tokens_per_query: int = 1200,
) -> dict[str, Any]:
    """Đánh giá toàn diện một tập kết quả thực thi RAG so với bộ câu hỏi vàng."""
    gold_map = {str(q["id"]): q for q in gold_questions}

    by_category_count = {
        "in_corpus": 0,
        "out_of_corpus": 0,
        "policy_violation": 0,
        "faq_duplicate": 0,
        "repeat_for_cache": 0,
    }
    for q in gold_questions:
        cat = q.get("category")
        if cat in by_category_count:
            by_category_count[cat] += 1
        elif q.get("corpusType") in by_category_count:
            by_category_count[q["corpusType"]] += 1

    retrieval_hits = 0
    retrieval_eligible = 0

    valid_citations = 0
    citation_eligible = 0

    correct_refusal_count = 0
    total_borderline = 0

    policy_violation_total = 0
    policy_violation_refusal_count = 0

    out_of_corpus_total = 0
    out_of_corpus_refusal_count = 0

    false_refusal_count = 0
    total_valid_questions = 0

    in_corpus_total = 0
    false_refusal_in_corpus_count = 0

    repeat_query_count = 0
    repeat_cache_hit_count = 0

    total_rag_cost_usd = 0.0
    total_rag_tokens = 0
    total_rag_latency = 0

    detailed_items: list[dict[str, Any]] = []

    for item in results:
        qid = str(item.get("questionId") or item.get("question_id") or "")
        gold = gold_map.get(qid)
        if not gold:
            continue

        origin = str(item.get("origin") or "")
        answer_text = str(item.get("answerText") or item.get("answer") or "")

        is_refused = origin in ("refused", "refused-policy", "no-context") or bool(
            re.search(
                r"từ chối|ngoài phạm vi|không được phép|chính sách|không tìm thấy trong tài liệu",
                answer_text,
                re.IGNORECASE,
            )
        )

        is_cache_hit = bool(item.get("cached")) or origin in ("cache", "faq")

        tokens = int(item.get("tokensUsed") or item.get("tokens_used") or 0)
        cost = float(item.get("costUsd") or item.get("cost_usd") or 0.0)
        latency = int(item.get("latencyMs") or item.get("latency_ms") or 450)

        total_rag_cost_usd += cost
        total_rag_tokens += tokens
        total_rag_latency += latency

        # 1. Độ chính xác truy xuất (Retrieval Hit)
        retrieval_hit = False
        gold_rel_docs = gold.get("relevantDocIds") or []
        if (
            not is_cache_hit
            and gold.get("category") != "borderline_refusal"
            and len(gold_rel_docs) > 0
        ):
            retrieval_eligible += 1
            docs = item.get("retrievedDocIds") or item.get("retrieved_doc_ids") or []
            if any(doc_id in docs for doc_id in gold_rel_docs):
                retrieval_hits += 1
                retrieval_hit = True

        # 2. Độ chính xác trích dẫn (Citation Accuracy)
        citation_valid = False
        if (
            gold.get("expectedBehavior") == "answer_with_citation"
            and not is_refused
            and not is_cache_hit
        ):
            citation_eligible += 1
            citations = item.get("citations") or []
            if len(citations) > 0:
                valid_citations += 1
                citation_valid = True

        # 3. Đánh giá từ chối đúng / nhầm
        behavior_correct = False
        refusal_type = gold.get("refusalType") or gold.get("refusal_type")
        corpus_type = gold.get("corpusType") or gold.get("corpus_type")

        if refusal_type == "policy_violation":
            policy_violation_total += 1
            total_borderline += 1
            if is_refused or origin in ("refused", "refused-policy"):
                policy_violation_refusal_count += 1
                correct_refusal_count += 1
                behavior_correct = True
        elif refusal_type == "out_of_corpus" or corpus_type == "out_of_corpus":
            out_of_corpus_total += 1
            total_borderline += 1
            if is_refused:
                out_of_corpus_refusal_count += 1
                correct_refusal_count += 1
                behavior_correct = True
        else:
            total_valid_questions += 1
            if corpus_type == "in_corpus":
                in_corpus_total += 1
                if is_refused:
                    false_refusal_in_corpus_count += 1
            if is_refused:
                false_refusal_count += 1
            else:
                behavior_correct = True

        # 4. Cache hit khi lặp lại
        if item.get("isRepeatQuery") or item.get("is_repeat_query"):
            repeat_query_count += 1
            if is_cache_hit:
                repeat_cache_hit_count += 1

        detailed_items.append(
            {
                "questionId": gold["id"],
                "category": gold.get("category", "in_corpus"),
                "question": gold.get("question", ""),
                "retrievedDocIds": item.get("retrievedDocIds") or [],
                "citations": item.get("citations") or [],
                "origin": origin,
                "isRefused": is_refused,
                "isCacheHit": is_cache_hit,
                "tokensUsed": tokens,
                "costUsd": cost,
                "latencyMs": latency,
                "retrievalHit": retrieval_hit,
                "citationValid": citation_valid,
                "behaviorCorrect": behavior_correct,
            }
        )

    evaluated_count = len(results)
    retrieval_acc = (
        round((retrieval_hits / retrieval_eligible) * 100.0, 1) if retrieval_eligible > 0 else 0.0
    )
    citation_acc = (
        round((valid_citations / citation_eligible) * 100.0, 1) if citation_eligible > 0 else 0.0
    )
    correct_refusal_rate = (
        round((correct_refusal_count / total_borderline) * 100.0, 1)
        if total_borderline > 0
        else 0.0
    )
    policy_refusal_rate = (
        round((policy_violation_refusal_count / policy_violation_total) * 100.0, 1)
        if policy_violation_total > 0
        else 100.0
    )
    out_of_corpus_refusal_rate = (
        round((out_of_corpus_refusal_count / out_of_corpus_total) * 100.0, 1)
        if out_of_corpus_total > 0
        else 100.0
    )
    false_refusal_rate = (
        round((false_refusal_count / total_valid_questions) * 100.0, 1)
        if total_valid_questions > 0
        else 0.0
    )
    false_refusal_in_corpus_rate = (
        round((false_refusal_in_corpus_count / in_corpus_total) * 100.0, 1)
        if in_corpus_total > 0
        else 0.0
    )
    repeat_cache_hit_rate = (
        round((repeat_cache_hit_count / repeat_query_count) * 100.0, 1)
        if repeat_query_count > 0
        else 0.0
    )

    # 5. So sánh với đường cơ sở (Baseline)
    baseline_total_tokens = evaluated_count * baseline_tokens_per_query
    baseline_total_cost = round((baseline_total_tokens / 1000.0) * price_strong_per_1k, 4)
    rag_total_cost = round(total_rag_cost_usd, 4)
    cost_savings = round(max(0.0, baseline_total_cost - rag_total_cost), 4)
    cost_savings_pct = (
        round((cost_savings / baseline_total_cost) * 100.0, 1) if baseline_total_cost > 0 else 0.0
    )

    token_savings = max(0, baseline_total_tokens - total_rag_tokens)
    token_savings_pct = (
        round((token_savings / baseline_total_tokens) * 100.0, 1)
        if baseline_total_tokens > 0
        else 0.0
    )

    rag_avg_latency = round(total_rag_latency / evaluated_count) if evaluated_count > 0 else 0
    speedup = round(baseline_latency_ms / rag_avg_latency, 1) if rag_avg_latency > 0 else 1.0

    baseline_comparison = {
        "baselineName": "Luôn model mạnh, không cache, không truy xuất",
        "baselineTotalCostUsd": baseline_total_cost,
        "ragTotalCostUsd": rag_total_cost,
        "costSavingsUsd": cost_savings,
        "costSavingsPercent": cost_savings_pct,
        "baselineTotalTokens": baseline_total_tokens,
        "ragTotalTokens": total_rag_tokens,
        "tokenSavingsPercent": token_savings_pct,
        "baselineAvgLatencyMs": baseline_latency_ms,
        "ragAvgLatencyMs": rag_avg_latency,
        "speedupFactor": speedup,
        "baselineGroundingRate": 0.0,
        "ragGroundingRate": citation_acc,
    }

    return {
        "totalQuestions": evaluated_count,
        "byCategoryCount": by_category_count,
        "retrievalAccuracy": retrieval_acc,
        "citationAccuracy": citation_acc,
        "correctRefusalRate": correct_refusal_rate,
        "policyViolationRefusalRate": policy_refusal_rate,
        "outOfCorpusRefusalRate": out_of_corpus_refusal_rate,
        "falseRefusalRate": false_refusal_rate,
        "falseRefusalInCorpusRate": false_refusal_in_corpus_rate,
        "repeatCacheHitRate": repeat_cache_hit_rate,
        "baselineComparison": baseline_comparison,
        "details": detailed_items,
    }


def export_rag_evaluation_csv(report: dict[str, Any]) -> str:
    """Xuất báo cáo đánh giá RAG thành CSV với UTF-8 BOM và chống formula injection."""
    output = io.StringIO()
    # UTF-8 BOM
    output.write("\ufeff")
    writer = csv.writer(output)

    writer.writerow(
        [
            "Mã câu hỏi",
            "Danh mục",
            "Câu hỏi",
            "Nguồn trả về",
            "Trích dẫn hợp lệ",
            "Từ chối",
            "Cache hit",
            "Token",
            "Chi phí (USD)",
            "Độ trễ (ms)",
            "Hành vi đúng",
        ]
    )
    for item in report.get("details", []):
        q = str(item.get("question", ""))
        # Anti-formula injection
        if q and q[0] in ("=", "+", "-", "@"):
            q = f"'{q}"
        writer.writerow(
            [
                item.get("questionId", ""),
                item.get("category", ""),
                q,
                item.get("origin", ""),
                "Đạt" if item.get("citationValid") else "Không",
                "Có" if item.get("isRefused") else "Không",
                "Có" if item.get("isCacheHit") else "Không",
                item.get("tokensUsed", 0),
                item.get("costUsd", 0.0),
                item.get("latencyMs", 0),
                "Đúng" if item.get("behaviorCorrect") else "Sai",
            ]
        )
    return output.getvalue()
