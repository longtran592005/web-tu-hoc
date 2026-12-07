"""Redis manager + Rate limiter + Lockout.

Chọn chiến lược REDIS THẬT khi Redis sống; chỉ trong DEVELOPMENT và Redis chết
backend mới rơi về in-memory (ghi log WARNING rõ ràng). Production buộc Redis
sống (xem app.main.lifespan → raise khi ping thất bại).
"""

import logging
import os
import time
from typing import Any, TypedDict

from redis import asyncio as aioredis
from redis.exceptions import RedisError

logger = logging.getLogger("alh.redis")


class RateLimitState(TypedDict):
    """Kết quả kiểm tra rate-limit."""

    allowed: bool
    remaining: int
    retry_after: int


class RedisManager:
    """Quản lý singleton Redis cho app lifetime."""

    def __init__(self, url: str) -> None:
        """Giữ URL; client tạo trong connect()."""
        self._url = url
        self._client: aioredis.Redis | None = None

    async def connect(self) -> aioredis.Redis:
        """Mở kết nối và trả về client."""
        self._client = aioredis.from_url(  # type: ignore[no-untyped-call]  # redis-py asyncio chưa đầy đủ stub
            self._url,
            decode_responses=True,
            socket_connect_timeout=5,
            socket_timeout=5,
        )
        return self._client

    @property
    def client(self) -> aioredis.Redis | None:
        """Client Redis hiện tại (None nếu chưa connect)."""
        return self._client

    async def ping(self) -> bool:
        """Ping Redis; lỗi mạng/RedisError → False."""
        if self._client is None:
            return False
        try:
            return bool(await self._client.ping())
        except (RedisError, OSError):
            return False

    async def close(self) -> None:
        """Đóng kết nối."""
        if self._client is not None:
            await self._client.aclose()
            self._client = None


class RedisRateLimiter:
    """Rate limiter dùng INCR + TTL trong Redis."""

    def __init__(self, client: aioredis.Redis) -> None:
        """Client Redis."""
        self._client = client

    async def check(self, key: str, *, limit: int, window: int) -> RateLimitState:
        """INCR key; lần đầu set TTL; vượt hạn → retry_after ≥ 1."""
        count = await self._client.incr(key)
        if count == 1:
            await self._client.expire(key, window)
        remaining = max(limit - count, 0)
        if count > limit:
            ttl_raw = await self._client.ttl(key)
            ttl = ttl_raw if ttl_raw >= 0 else window
            return {"allowed": False, "remaining": 0, "retry_after": max(ttl, 0)}
        return {"allowed": True, "remaining": remaining, "retry_after": 0}


class MemoryRateLimiter:
    """Rate limiter fallback (dev only): timestamps lưu trong bộ nhớ app."""

    def __init__(self) -> None:
        """dict key → list[ts]."""
        self._state: dict[str, list[float]] = {}

    async def check(self, key: str, *, limit: int, window: int) -> RateLimitState:
        """Cửa sổ trượt in-memory."""
        now = time.monotonic()
        bucket = [ts for ts in self._state.get(key, []) if now - ts < window]
        bucket.append(now)
        self._state[key] = bucket
        remaining = max(limit - len(bucket), 0)
        if len(bucket) > limit:
            delta = bucket[-1] - bucket[0]
            return {"allowed": False, "remaining": 0, "retry_after": max(0, int(window - delta))}
        return {"allowed": True, "remaining": remaining, "retry_after": 0}


class RedisLockoutManager:
    """Lockout dùng Redis: đếm sai liên tiếp, chốt khóa khi đủ ngưỡng.

    - Key đếm: alh:lockout:<id> (INCR, TTL=window)
    - Cờ khóa: alh:locked:<id> (SET EX; tồn tại == đang bị khóa)
    Chỉ cờ khóa mới khiến is_locked() đúng nghĩa "đã khóa" (khác với "có lỗi cũ").
    """

    COUNT_PREFIX = "alh:lockout:"
    LOCKED_PREFIX = "alh:locked:"

    def __init__(self, client: aioredis.Redis) -> None:
        """Client Redis."""
        self._client = client

    async def is_locked(self, identifier: str) -> bool:
        """True nếu cờ khóa còn tồn tại."""
        return bool(await self._client.exists(f"{self.LOCKED_PREFIX}{identifier.lower()}"))

    async def wait_seconds(self, identifier: str) -> int:
        """Số giây còn phải chờ (0 nếu không khóa)."""
        raw_ttl: int = int(await self._client.ttl(f"{self.LOCKED_PREFIX}{identifier.lower()}"))
        return max(0, raw_ttl)

    async def record_failure(self, identifier: str, *, max_attempts: int, window: int) -> bool:
        """Tăng đếm; từ lần thất bại thứ `max_attempts` chốt khóa và trả True."""
        key = f"{self.COUNT_PREFIX}{identifier.lower()}"
        count = await self._client.incr(key)
        if await self._client.ttl(key) < 0:
            await self._client.expire(key, window)
        if count >= max_attempts:
            await self._client.set(
                f"{self.LOCKED_PREFIX}{identifier.lower()}", str(count), ex=window
            )
            return True
        return False

    async def reset(self, identifier: str) -> None:
        """Reset khi đăng nhập thành công (xóa cả đếm lẫn cờ khóa)."""
        low = identifier.lower()
        await self._client.delete(f"{self.COUNT_PREFIX}{low}", f"{self.LOCKED_PREFIX}{low}")


class MemoryLockoutManager:
    """Lockout fallback (dev only): đếm/cờ theo thời gian monotonic.

    Đồng bộ quy tắc với RedisLockoutManager: khóa từ lần sai thứ `max_attempts`.
    """

    def __init__(self) -> None:
        """Tạo dict rỗng."""
        self._expires: dict[str, float] = {}
        self._attempts: dict[str, int] = {}

    def _key(self, identifier: str) -> str:
        """Chuẩn hóa key."""
        return identifier.lower()

    async def is_locked(self, identifier: str) -> bool:
        """True nếu cờ khóa còn thời hạn."""
        return self._expires.get(self._key(identifier), 0.0) > time.monotonic()

    async def wait_seconds(self, identifier: str) -> int:
        """Số giây còn phải chờ."""
        return max(0, int(self._expires.get(self._key(identifier), 0.0) - time.monotonic()))

    async def record_failure(self, identifier: str, *, max_attempts: int, window: int) -> bool:
        """Tăng đếm; khi đạt ngưỡng → đặt cờ hết hạn, trả True."""
        key = self._key(identifier)
        attempts = self._attempts.get(key, 0) + 1
        self._attempts[key] = attempts
        if attempts >= max_attempts:
            self._expires[key] = time.monotonic() + window
            self._attempts[key] = 0
            return True
        return False

    async def reset(self, identifier: str) -> None:
        """Reset khi đăng nhập thành công."""
        self._attempts.pop(self._key(identifier), None)
        self._expires.pop(self._key(identifier), None)


class TokenBucketRateLimiter:
    """Token Bucket rate limiter backed by Redis.

    Cho phép bùng phát lưu lượng ban đầu tới `capacity`,
    sau đó nạp dần với tốc độ `refill_rate` token/giây.
    """

    LUA_SCRIPT = """
    local key = KEYS[1]
    local capacity = tonumber(ARGV[1])
    local refill_rate = tonumber(ARGV[2])
    local cost = tonumber(ARGV[3])
    local now = tonumber(ARGV[4])
    local ttl = tonumber(ARGV[5])

    local data = redis.call('HMGET', key, 'tokens', 'last_updated')
    local tokens = tonumber(data[1])
    local last_updated = tonumber(data[2])

    if tokens == nil then
        tokens = capacity
        last_updated = now
    else
        local elapsed = math.max(0, now - last_updated)
        tokens = math.min(capacity, tokens + elapsed * refill_rate)
        last_updated = now
    end

    if tokens >= cost then
        tokens = tokens - cost
        redis.call('HMSET', key, 'tokens', tokens, 'last_updated', last_updated)
        redis.call('EXPIRE', key, ttl)
        return {1, math.floor(tokens), 0}
    else
        local missing = cost - tokens
        local retry_after = math.ceil(missing / refill_rate)
        redis.call('HMSET', key, 'tokens', tokens, 'last_updated', last_updated)
        redis.call('EXPIRE', key, ttl)
        return {0, math.floor(tokens), retry_after}
    end
    """

    def __init__(
        self, client: aioredis.Redis, capacity: int = 30, refill_rate: float = 1.0
    ) -> None:
        self._client = client
        self.capacity = capacity
        self.refill_rate = refill_rate
        self._script = self._client.register_script(self.LUA_SCRIPT)

    async def consume(
        self,
        key: str,
        cost: int = 1,
        *,
        capacity: int | None = None,
        refill_rate: float | None = None,
        now: float | None = None,
    ) -> RateLimitState:
        cap = capacity if capacity is not None else self.capacity
        rate = refill_rate if refill_rate is not None else self.refill_rate
        current_time = time.time() if now is None else now
        ttl = max(60, int(cap / max(rate, 0.1)) * 2)

        redis_key = f"alh:tb:{key}"
        res = await self._script(
            keys=[redis_key],
            args=[cap, rate, cost, current_time, ttl],
        )
        allowed = bool(res[0] == 1)
        remaining = int(res[1])
        retry_after = int(res[2])
        return {"allowed": allowed, "remaining": remaining, "retry_after": retry_after}


class MemoryTokenBucketRateLimiter:
    """In-memory Token Bucket rate limiter (dev/test fallback & time mock)."""

    def __init__(self, capacity: int = 30, refill_rate: float = 1.0) -> None:
        self.capacity = capacity
        self.refill_rate = refill_rate
        self._buckets: dict[str, tuple[float, float]] = {}

    async def consume(
        self,
        key: str,
        cost: int = 1,
        *,
        capacity: int | None = None,
        refill_rate: float | None = None,
        now: float | None = None,
    ) -> RateLimitState:
        cap = float(capacity if capacity is not None else self.capacity)
        rate = float(refill_rate if refill_rate is not None else self.refill_rate)
        current_time = time.monotonic() if now is None else now

        current_tokens, last_time = self._buckets.get(key, (cap, current_time))
        elapsed = max(0.0, current_time - last_time)
        new_tokens = min(cap, current_tokens + elapsed * rate)

        if new_tokens >= cost:
            self._buckets[key] = (new_tokens - cost, current_time)
            return {
                "allowed": True,
                "remaining": int(new_tokens - cost),
                "retry_after": 0,
            }

        missing = cost - new_tokens
        retry_after = max(
            1, int(missing / max(rate, 0.001)) + (1 if (missing % max(rate, 0.001)) > 0 else 0)
        )
        self._buckets[key] = (new_tokens, current_time)
        return {
            "allowed": False,
            "remaining": int(new_tokens),
            "retry_after": retry_after,
        }


class RuntimeState:
    """Chiến lược runtime 1 lần khởi động (redis or fallback)."""

    def __init__(self) -> None:
        """Trạng thái false lúc init; set trong lifespan (Vercel serverless khởi tạo sẵn fallback)."""
        self.redis_ready = False
        self.redis_url = ""
        self.redis_client: aioredis.Redis | None = None
        if os.environ.get("VERCEL"):
            self.limiter: RedisRateLimiter | MemoryRateLimiter | None = MemoryRateLimiter()
            self.token_bucket: TokenBucketRateLimiter | MemoryTokenBucketRateLimiter | None = (
                MemoryTokenBucketRateLimiter()
            )
            self.lockout: RedisLockoutManager | MemoryLockoutManager | None = MemoryLockoutManager()
        else:
            self.limiter = None
            self.token_bucket = None
            self.lockout = None

    @property
    def redis(self) -> aioredis.Redis | None:
        return self.redis_client

    def set_redis(
        self, client: aioredis.Redis, limiter: RedisRateLimiter, lockout: RedisLockoutManager
    ) -> None:
        """Chọn chiến lược Redis."""
        self.redis_ready = True
        self.redis_client = client
        self.limiter = limiter
        self.token_bucket = TokenBucketRateLimiter(client)
        self.lockout = lockout

    def set_fallback(self, limiter: MemoryRateLimiter, lockout: MemoryLockoutManager) -> None:
        """Chọn fallback (chỉ dev)."""
        self.redis_ready = False
        self.limiter = limiter
        self.token_bucket = MemoryTokenBucketRateLimiter()
        self.lockout = lockout


runtime_state = RuntimeState()
