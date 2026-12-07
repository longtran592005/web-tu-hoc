"""Unit tests for TokenBucketRateLimiter with time mocking."""

import pytest

from app.core.cache import MemoryTokenBucketRateLimiter
from app.core.errors import RateLimitError, error_response


@pytest.mark.asyncio
async def test_memory_token_bucket_basic_and_depletion() -> None:
    # 5 tokens capacity, 1 token/sec refill rate
    limiter = MemoryTokenBucketRateLimiter(capacity=5, refill_rate=1.0)
    key = "user_test_1"
    base_time = 1000.0

    # Consume 3 tokens
    res1 = await limiter.consume(key, cost=3, now=base_time)
    assert res1["allowed"] is True
    assert res1["remaining"] == 2
    assert res1["retry_after"] == 0

    # Consume remaining 2 tokens
    res2 = await limiter.consume(key, cost=2, now=base_time)
    assert res2["allowed"] is True
    assert res2["remaining"] == 0
    assert res2["retry_after"] == 0

    # Attempt to consume 1 more token -> Depleted!
    res3 = await limiter.consume(key, cost=1, now=base_time)
    assert res3["allowed"] is False
    assert res3["remaining"] == 0
    assert res3["retry_after"] >= 1


@pytest.mark.asyncio
async def test_memory_token_bucket_refill_with_mock_time() -> None:
    # 2 tokens capacity, 0.5 tokens/sec (1 token every 2 seconds)
    limiter = MemoryTokenBucketRateLimiter(capacity=2, refill_rate=0.5)
    key = "user_test_2"
    t0 = 100.0

    # Exhaust bucket
    res = await limiter.consume(key, cost=2, now=t0)
    assert res["allowed"] is True

    # Immediate next request is blocked
    res_blocked = await limiter.consume(key, cost=1, now=t0)
    assert res_blocked["allowed"] is False
    assert res_blocked["retry_after"] == 2

    # Advance time by 2.0 seconds -> 1 token refilled
    t1 = t0 + 2.0
    res_refilled = await limiter.consume(key, cost=1, now=t1)
    assert res_refilled["allowed"] is True
    assert res_refilled["remaining"] == 0

    # Advance time by 10.0 seconds -> fills up to capacity (max 2)
    t2 = t1 + 10.0
    res_full = await limiter.consume(key, cost=1, now=t2)
    assert res_full["allowed"] is True
    assert res_full["remaining"] == 1


def test_rate_limit_error_and_retry_after_header() -> None:
    err = RateLimitError("Hệ thống bận", retry_after=45)
    assert err.status == 429
    assert err.code == "RATE_LIMITED"
    assert err.details["retryAfterSeconds"] == 45

    resp = error_response(err.status, err.code, err.message, err.details)
    assert resp.status_code == 429
    assert resp.headers.get("retry-after") == "45"
    data = resp.body.decode()
    assert '"success":false' in data or '"success": false' in data
    assert '"RATE_LIMITED"' in data
