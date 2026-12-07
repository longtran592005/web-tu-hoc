"""Kiểm thử đơn vị thuần Python cho hệ thống tính toán chi phí AI (AI-1).

Bắt buộc kiểm tra các ca vàng độc lập bằng số viết tay:
- Ca vàng 1 (10 yêu cầu):
    4 FAQ/cache, 1 từ chối vi phạm, 3 nhỏ, 2 mạnh, mỗi lượt 1.000 token
    -> thực tế: 0,0216
    -> giả định: 0,0810
    -> tiết kiệm: 0,0594 (73,33%)
- Ca vàng 2 (100 yêu cầu):
    46 cache/FAQ, 35 nhỏ, 19 mạnh, mỗi lượt 1.000 token
    -> thực tế: 0,2130
    -> giả định: 0,9000
    -> tiết kiệm: 0,6870 (76,33%)
"""

import pytest

from app.services.ai_analytics import (
    PRICE_SMALL_PER_1K,
    PRICE_STRONG_PER_1K,
    aggregate_cost_by_dimension,
    calculate_percentile,
    check_budget_thresholds,
    compute_cumulative_cost_curves,
    estimate_config_impact,
    estimate_savings,
)


def test_constants_independent_check() -> None:
    """Kiểm tra hằng số giá chuẩn xác theo tài liệu."""
    assert PRICE_SMALL_PER_1K == 0.0012
    assert PRICE_STRONG_PER_1K == 0.0090


def test_golden_case_10_requests() -> None:
    """Ca vàng 10 yêu cầu: 4 FAQ/cache, 1 từ chối vi phạm, 3 nhỏ, 2 mạnh, mỗi lượt 1.000 token."""
    logs = []
    # 4 FAQ/cache
    for _ in range(4):
        logs.append({"origin": "cache", "total_tokens": 1000, "cost_usd": 0.0, "latency_ms": 15})
    # 1 từ chối do vi phạm chính sách
    logs.append({"origin": "refused-policy", "total_tokens": 0, "cost_usd": 0.0, "latency_ms": 10})
    # 3 model nhỏ (1.000 tokens * 0.0012 = 0.0012 USD/lượt -> 3 * 0.0012 = 0.0036)
    for _ in range(3):
        logs.append(
            {"origin": "small", "total_tokens": 1000, "cost_usd": 0.0012, "latency_ms": 250}
        )
    # 2 model mạnh (1.000 tokens * 0.0090 = 0.0090 USD/lượt -> 2 * 0.0090 = 0.0180)
    for _ in range(2):
        logs.append(
            {"origin": "strong", "total_tokens": 1000, "cost_usd": 0.0090, "latency_ms": 800}
        )

    result = estimate_savings(logs)

    # 1. Chi phí thực tế = 0.0036 + 0.0180 = 0.0216 USD
    assert pytest.approx(result["actual_cost_usd"], abs=1e-6) == 0.0216
    # 2. Chi phí giả định = (4 + 3 + 2) * 1.000 / 1.000 * 0.009 = 9 * 0.009 = 0.0810 USD
    assert pytest.approx(result["hypothetical_cost_usd"], abs=1e-6) == 0.0810
    # 3. Tiết kiệm = 0.0810 - 0.0216 = 0.0594 USD
    assert pytest.approx(result["savings_usd"], abs=1e-6) == 0.0594
    # 4. Tỉ lệ tiết kiệm = 0.0594 / 0.0810 = 0.733333... (73.33%)
    assert pytest.approx(result["savings_percent"], abs=1e-4) == 0.7333


def test_golden_case_100_requests() -> None:
    """Ca vàng 100 yêu cầu: 46 cache/FAQ, 35 nhỏ, 19 mạnh, mỗi lượt 1.000 token."""
    logs = []
    # 46 cache/FAQ
    for _ in range(46):
        logs.append({"origin": "faq", "total_tokens": 1000, "cost_usd": 0.0, "latency_ms": 20})
    # 35 nhỏ (35 * 0.0012 = 0.0420 USD)
    for _ in range(35):
        logs.append(
            {"origin": "small", "total_tokens": 1000, "cost_usd": 0.0012, "latency_ms": 300}
        )
    # 19 mạnh (19 * 0.0090 = 0.1710 USD)
    for _ in range(19):
        logs.append(
            {"origin": "strong", "total_tokens": 1000, "cost_usd": 0.0090, "latency_ms": 900}
        )

    result = estimate_savings(logs)

    # 1. Chi phí thực tế = 0.0420 + 0.1710 = 0.2130 USD
    assert pytest.approx(result["actual_cost_usd"], abs=1e-6) == 0.2130
    # 2. Chi phí giả định = 100 * 0.0090 = 0.9000 USD
    assert pytest.approx(result["hypothetical_cost_usd"], abs=1e-6) == 0.9000
    # 3. Tiết kiệm = 0.9000 - 0.2130 = 0.6870 USD
    assert pytest.approx(result["savings_usd"], abs=1e-6) == 0.6870
    # 4. Tỉ lệ tiết kiệm = 0.6870 / 0.9000 = 0.763333... (76.33%)
    assert pytest.approx(result["savings_percent"], abs=1e-4) == 0.7633
    # 5. Tỉ lệ cache hit = 46 / 100 = 0.46
    assert pytest.approx(result["cache_hit_rate"], abs=1e-4) == 0.46


def test_savings_percent_varies_with_log_composition() -> None:
    """Chứng minh tỉ lệ tiết kiệm thay đổi động theo cơ cấu log (không phải hằng số)."""
    # Cơ cấu 1: nhiều cache (80% cache, 20% small)
    logs_high_cache = [
        {"origin": "cache", "total_tokens": 1000, "cost_usd": 0.0} for _ in range(80)
    ]
    logs_high_cache += [
        {"origin": "small", "total_tokens": 1000, "cost_usd": 0.0012} for _ in range(20)
    ]
    res1 = estimate_savings(logs_high_cache)

    # Cơ cấu 2: nhiều strong model (20% cache, 80% strong)
    logs_high_strong = [
        {"origin": "cache", "total_tokens": 1000, "cost_usd": 0.0} for _ in range(20)
    ]
    logs_high_strong += [
        {"origin": "strong", "total_tokens": 1000, "cost_usd": 0.0090} for _ in range(80)
    ]
    res2 = estimate_savings(logs_high_strong)

    assert res1["savings_percent"] > res2["savings_percent"]
    assert res1["savings_percent"] != res2["savings_percent"]


def test_percentile_latencies() -> None:
    """Kiểm tra tính P50 và P95 độ trễ."""
    latencies = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
    p50 = calculate_percentile(latencies, 50)
    p95 = calculate_percentile(latencies, 95)
    assert 50 <= p50 <= 60
    assert 90 <= p95 <= 100


def test_budget_thresholds() -> None:
    """Kiểm tra ngưỡng ngân sách 70%, 90%, 100%."""
    budget = 100.0
    # Dưới 70%
    res_ok = check_budget_thresholds(50.0, budget)
    assert res_ok["status"] == "ok"
    assert res_ok["level"] == 0

    # 70% - 89%
    res_70 = check_budget_thresholds(75.0, budget)
    assert res_70["status"] == "warning_low"
    assert res_70["level"] == 70

    # 90% - 99%
    res_90 = check_budget_thresholds(92.0, budget)
    assert res_90["status"] == "warning_critical"
    assert res_90["level"] == 90

    # 100%+
    res_100 = check_budget_thresholds(105.0, budget)
    assert res_100["status"] == "exceeded"
    assert res_100["level"] == 100


def test_cumulative_curves_and_dimension_breakdown() -> None:
    """Kiểm tra hàm đường cong tích lũy và tổng hợp theo chiều."""
    logs = [
        {
            "created_at": "2026-11-01T10:00:00Z",
            "course_id": "crs_c",
            "origin": "cache",
            "total_tokens": 1000,
            "cost_usd": 0.0,
        },
        {
            "created_at": "2026-11-01T11:00:00Z",
            "course_id": "crs_c",
            "origin": "small",
            "total_tokens": 1000,
            "cost_usd": 0.0012,
        },
        {
            "created_at": "2026-11-02T10:00:00Z",
            "course_id": "crs_db",
            "origin": "strong",
            "total_tokens": 1000,
            "cost_usd": 0.0090,
        },
    ]

    curves = compute_cumulative_cost_curves(logs)
    assert len(curves) == 2
    assert curves[0]["date"] == "2026-11-01"
    assert curves[1]["date"] == "2026-11-02"
    assert curves[1]["actual_cost_usd"] > curves[0]["actual_cost_usd"]

    by_course = aggregate_cost_by_dimension(logs, "course_id")
    courses = [x["course_id"] for x in by_course]
    assert "crs_c" in courses
    assert "crs_db" in courses


def test_config_impact_estimation() -> None:
    """Kiểm tra mô phỏng tác động khi thay đổi ngưỡng cache / retrieval."""
    logs = [{"origin": "cache", "total_tokens": 1000, "cost_usd": 0.0} for _ in range(50)]
    logs += [{"origin": "small", "total_tokens": 1000, "cost_usd": 0.0012} for _ in range(50)]

    impact = estimate_config_impact(
        logs,
        current_cache_threshold=0.8,
        new_cache_threshold=0.9,  # Tăng ngưỡng cache -> giảm cache hit
        current_retrieval_threshold=0.4,
        new_retrieval_threshold=0.4,
    )
    assert impact["sample_size"] == 100
    assert impact["projected_cache_hit_rate"] < impact["current_cache_hit_rate"]
