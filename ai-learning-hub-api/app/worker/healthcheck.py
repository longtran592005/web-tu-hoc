"""Docker healthcheck for the document worker heartbeat."""

import asyncio
import os
import sys

import redis.asyncio as redis


async def check() -> int:
    client = redis.from_url(os.environ["REDIS_URL"])  # type: ignore[no-untyped-call]
    try:
        if not await client.ping():
            return 1
        if await client.ttl("alhworker:heartbeat") <= 0:
            return 1
        return 0
    finally:
        await client.aclose()


if __name__ == "__main__":
    sys.exit(asyncio.run(check()))
