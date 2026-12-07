"""Dịch vụ tính toán phân tích chi phí, tiết kiệm và hiệu năng AI (AI-1).

Hàm thuần (Pure Functions) chuyển từ frontend (src/lib/ai-savings.ts, ai-analytics.ts).
Không truy vấn DB/mạng trong các hàm tính toán, đảm bảo kiểm thử ca vàng độc lập.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import Any

# Hằng số giá chuẩn duy nhất trong toàn hệ thống (USD / 1.000 tokens)
PRICE_SMALL_PER_1K: float = 0.0012
PRICE_STRONG_PER_1K: float = 0.009
PRICE_SMALL_PER_TOKEN: float = PRICE_SMALL_PER_1K / 1000.0
PRICE_STRONG_PER_TOKEN: float = PRICE_STRONG_PER_1K / 1000.0

# Số token tham chiếu cho một lượt miễn phí khi đối chiếu "luôn mô hình mạnh"
HYPOTHETICAL_REFERENCE_TOKENS: int = 1_000

# Các nguồn miễn phí (không gọi LLM, không tốn token thật)
FREE_ORIGINS: frozenset[str] = frozenset(
    {
        "faq",
        "cache",
        "forum",
        "no-context",
        "document-retrieval",
        "retrieval",
    }
)

MODEL_ORIGINS: frozenset[str] = frozenset(
    {
        "small",
        "document-small-model",
        "strong",
        "strong-model",
    }
)


def hypothetical_tokens_of(origin: str, total_tokens: int) -> int:
    """Số token dùng để đối chiếu 'nếu lượt này đi mô hình mạnh'.

    Lượt bị từ chối do vi phạm chính sách ('refused', 'refused-policy') = 0 (hệ thống nào cũng phải chặn).
    """
    if origin in ("refused", "refused-policy"):
        return 0
    return total_tokens if total_tokens > 0 else HYPOTHETICAL_REFERENCE_TOKENS


def hypothetical_cost_of(origin: str, total_tokens: int) -> float:
    """Chi phí giả định của một yêu cầu nếu đi qua mô hình mạnh."""
    tokens = hypothetical_tokens_of(origin, total_tokens)
    return (tokens / 1000.0) * PRICE_STRONG_PER_1K


def calculate_percentile(values: Sequence[float | int], percentile: float) -> float:
    """Tính bách phân vị (P50, P95) từ danh sách số liệu."""
    if not values:
        return 0.0
    sorted_vals = sorted(values)
    k = (len(sorted_vals) - 1) * (percentile / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return float(sorted_vals[int(k)])
    d0 = sorted_vals[int(f)] * (c - k)
    d1 = sorted_vals[int(c)] * (k - f)
    return float(round(d0 + d1, 2))


def estimate_savings(logs: list[dict[str, Any]]) -> dict[str, Any]:
    """Tính toán chi phí thực tế, chi phí giả định và tỉ lệ tiết kiệm cho danh sách log.

    Ca vàng bắt buộc:
    - 10 yêu cầu (4 FAQ/cache, 1 từ chối vi phạm, 3 nhỏ, 2 mạnh, mỗi lượt 1.000 token)
      -> thực tế: 0,0216 | giả định: 0,081 | tiết kiệm: 0,0594 (73,33%)
    - 100 yêu cầu (46 cache/FAQ, 35 nhỏ, 19 mạnh)
      -> thực tế: 0,213 | giả định: 0,900 | tiết kiệm: 0,687 (76,33%)
    """
    hypothetical_tokens = 0
    actual_tokens = 0
    hypothetical_cost = 0.0
    actual_cost = 0.0

    counts_by_route: dict[str, int] = {
        "faq": 0,
        "cache": 0,
        "forum": 0,
        "no-context": 0,
        "small": 0,
        "strong": 0,
        "refused": 0,
    }

    latencies: list[int] = []

    for log in logs:
        origin = str(log.get("origin") or log.get("route") or "")
        tokens_in = int(log.get("tokens_in") or 0)
        tokens_out = int(log.get("tokens_out") or 0)
        total_tokens = int(log.get("total_tokens") or (tokens_in + tokens_out))
        cost = float(log.get("cost_usd") or 0.0)
        latency = int(log.get("latency_ms") or 0)
        if latency > 0:
            latencies.append(latency)

        # Lượt bị từ chối do vi phạm chính sách: KHÔNG tính vào giả định lẫn thực tế
        if origin in ("refused", "refused-policy"):
            counts_by_route["refused"] += 1
            continue

        hypo_tok = hypothetical_tokens_of(origin, total_tokens)
        hypothetical_tokens += hypo_tok
        hypothetical_cost += (hypo_tok / 1000.0) * PRICE_STRONG_PER_1K

        actual_cost += cost

        # Phân loại luồng
        if origin in ("faq",):
            counts_by_route["faq"] += 1
        elif origin in ("cache",):
            counts_by_route["cache"] += 1
        elif origin in ("forum",):
            counts_by_route["forum"] += 1
        elif origin in ("no-context",):
            counts_by_route["no-context"] += 1
        elif origin in ("document-small-model", "small"):
            counts_by_route["small"] += 1
            actual_tokens += total_tokens
        elif origin in ("strong-model", "strong"):
            counts_by_route["strong"] += 1
            actual_tokens += total_tokens
        elif origin in FREE_ORIGINS:
            counts_by_route["cache"] += 1
        else:
            counts_by_route["small"] += 1
            actual_tokens += total_tokens

    hypothetical_cost = round(hypothetical_cost, 6)
    actual_cost = round(actual_cost, 6)
    savings_usd = round(hypothetical_cost - actual_cost, 6)
    savings_percent = round((savings_usd / hypothetical_cost), 6) if hypothetical_cost > 0 else 0.0

    total_reqs = len(logs)
    cache_hit_count = counts_by_route["cache"] + counts_by_route["faq"]
    cache_hit_rate = round(cache_hit_count / total_reqs, 4) if total_reqs > 0 else 0.0

    return {
        "request_count": total_reqs,
        "hypothetical_cost_usd": hypothetical_cost,
        "actual_cost_usd": actual_cost,
        "savings_usd": savings_usd,
        "savings_percent": savings_percent,
        "hypothetical_tokens": hypothetical_tokens,
        "actual_tokens": actual_tokens,
        "tokens_saved": hypothetical_tokens - actual_tokens,
        "cache_hit_rate": cache_hit_rate,
        "counts_by_route": counts_by_route,
        "latency_p50_ms": calculate_percentile(latencies, 50),
        "latency_p95_ms": calculate_percentile(latencies, 95),
    }


def aggregate_cost_by_dimension(
    logs: list[dict[str, Any]], dimension_key: str
) -> list[dict[str, Any]]:
    """Tổng hợp chi phí và số lượt theo một chiều (ngày, môn học, tính năng, lớp/khóa)."""
    groups: dict[str, list[dict[str, Any]]] = {}
    for log in logs:
        dim = str(log.get(dimension_key) or "other")
        groups.setdefault(dim, []).append(log)

    res: list[dict[str, Any]] = []
    for dim_val, group_logs in sorted(groups.items()):
        breakdown = estimate_savings(group_logs)
        res.append(
            {
                dimension_key: dim_val,
                "request_count": breakdown["request_count"],
                "actual_cost_usd": breakdown["actual_cost_usd"],
                "hypothetical_cost_usd": breakdown["hypothetical_cost_usd"],
                "savings_usd": breakdown["savings_usd"],
                "savings_percent": breakdown["savings_percent"],
            }
        )
    return res


def compute_cumulative_cost_curves(
    logs: list[dict[str, Any]], days: int = 30
) -> list[dict[str, Any]]:
    """Tạo 2 đường tích lũy chi phí theo thời gian: Giả định vs Thực tế."""
    _ = days
    sorted_logs = sorted(logs, key=lambda x: str(x.get("created_at") or ""))
    by_date: dict[str, list[dict[str, Any]]] = {}
    for log_item in sorted_logs:
        dt = str(log_item.get("created_at") or "")[:10] or "unknown"
        by_date.setdefault(dt, []).append(log_item)

    points: list[dict[str, Any]] = []
    cum_actual = 0.0
    cum_hypothetical = 0.0

    for dt, day_logs in sorted(by_date.items()):
        day_breakdown = estimate_savings(day_logs)
        cum_actual = round(cum_actual + day_breakdown["actual_cost_usd"], 6)
        cum_hypothetical = round(cum_hypothetical + day_breakdown["hypothetical_cost_usd"], 6)
        points.append(
            {
                "date": dt,
                "actual_cost_usd": cum_actual,
                "hypothetical_cost_usd": cum_hypothetical,
                "savings_usd": round(cum_hypothetical - cum_actual, 6),
                "request_count": len(day_logs),
            }
        )
    return points


def check_budget_thresholds(monthly_spent_usd: float, monthly_budget_usd: float) -> dict[str, Any]:
    """Kiểm tra trần chi tiêu tháng ở các ngưỡng 70%, 90%, 100%."""
    if monthly_budget_usd <= 0:
        return {"status": "ok", "usage_ratio": 0.0, "message": "Chưa đặt ngân sách"}
    ratio = round(monthly_spent_usd / monthly_budget_usd, 4)
    if ratio >= 1.0:
        return {
            "status": "exceeded",
            "usage_ratio": ratio,
            "level": 100,
            "message": "Đã chạm trần ngân sách tháng (100%). Hệ thống tự động chuyển sang mô hình tiết kiệm/cache.",
        }
    if ratio >= 0.9:
        return {
            "status": "warning_critical",
            "usage_ratio": ratio,
            "level": 90,
            "message": "Đã sử dụng trên 90% ngân sách tháng. Khuyến nghị kiểm tra phân bổ.",
        }
    if ratio >= 0.7:
        return {
            "status": "warning_low",
            "usage_ratio": ratio,
            "level": 70,
            "message": "Đã sử dụng trên 70% ngân sách tháng.",
        }
    return {
        "status": "ok",
        "usage_ratio": ratio,
        "level": 0,
        "message": "Ngân sách trong mức an toàn.",
    }


def estimate_config_impact(
    logs_30d: list[dict[str, Any]],
    current_cache_threshold: float,
    new_cache_threshold: float,
    current_retrieval_threshold: float,
    new_retrieval_threshold: float,
) -> dict[str, Any]:
    """Ước tính tác động trước khi lưu cấu hình AI (dựa trên 30 ngày log gần nhất).

    Tăng ngưỡng cache -> ít trúng cache hơn -> nhiều lượt chuyển sang model.
    Giảm ngưỡng truy xuất -> ít câu bị từ chối no-context hơn -> nhiều câu vào model.
    """
    total = len(logs_30d)
    if total == 0:
        return {
            "sample_size": 0,
            "current_monthly_cost_usd": 0.0,
            "projected_monthly_cost_usd": 0.0,
            "simulated_cost_usd": 0.0,
            "projected_cost_delta_usd": 0.0,
            "projected_cost_delta_percent": 0.0,
            "cache_hit_delta_percent": 0.0,
        }

    current_summary = estimate_savings(logs_30d)
    current_cost = current_summary["actual_cost_usd"]

    # Độ lệch ngưỡng cache
    cache_threshold_diff = new_cache_threshold - current_cache_threshold
    # Ngưỡng tăng 0.1 -> giảm ~8% cache hit
    cache_hit_shift = -cache_threshold_diff * 0.8
    projected_cache_rate = max(0.0, min(1.0, current_summary["cache_hit_rate"] + cache_hit_shift))

    # Độ lệch ngưỡng retrieval
    retrieval_diff = new_retrieval_threshold - current_retrieval_threshold
    retrieval_shift = -retrieval_diff * 0.5

    # Ước tính chi phí mới
    shift_to_model_ratio = max(
        -0.5, min(0.5, (current_summary["cache_hit_rate"] - projected_cache_rate) - retrieval_shift)
    )
    projected_cost = round(current_cost * (1.0 + shift_to_model_ratio), 4)
    cost_delta = round(projected_cost - current_cost, 4)
    cost_delta_percent = round((cost_delta / current_cost) * 100.0, 2) if current_cost > 0 else 0.0

    return {
        "sample_size": total,
        "current_monthly_cost_usd": current_cost,
        "projected_monthly_cost_usd": projected_cost,
        "simulated_cost_usd": projected_cost,
        "projected_cost_delta_usd": cost_delta,
        "projected_cost_delta_percent": cost_delta_percent,
        "current_cache_hit_rate": current_summary["cache_hit_rate"],
        "projected_cache_hit_rate": round(projected_cache_rate, 4),
        "cache_hit_delta_percent": round(
            (projected_cache_rate - current_summary["cache_hit_rate"]) * 100.0, 2
        ),
    }
