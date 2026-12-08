"""Entrypoint FastAPI: CORS, envelope, lỗi thống nhất, health/ready, router api/v1.

lifespan — Redis:
- Development: Redis chết → rơi về in-memory fallback + log WARNING rõ ràng.
- Production: Redis chết → FAIL STARTUP (RuntimeError) — tuyệt đối không dùng
  in-memory fallback; /ready cũng trả 503 khi DB hoặc Redis không sống.
"""

import logging
import os
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware

from app.api import api_router
from app.core.cache import (
    MemoryLockoutManager,
    MemoryRateLimiter,
    RedisLockoutManager,
    RedisManager,
    RedisRateLimiter,
    runtime_state,
)
from app.core.config import settings
from app.core.db import QueryCounter, dispose_engine, ping_database, query_counter_var
from app.core.envelope import EnvelopeMiddleware
from app.core.errors import (
    APIError,
    api_error_handler,
    http_exception_handler,
    validation_error_handler,
)
from app.core.restore_control import close_control_database

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("alh.main")
redis_mgr = RedisManager(settings.redis_url)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Mở Redis khi bắt đầu; đóng kết nối khi dừng."""
    on_vercel = bool(os.environ.get("VERCEL"))
    redis_is_localhost = "localhost" in settings.redis_url or "127.0.0.1" in settings.redis_url
    if on_vercel and redis_is_localhost:
        logger.warning(
            "Vercel serverless: chưa cấu hình REDIS_URL bên ngoài — dùng in-memory fallback.",
        )
        runtime_state.set_fallback(MemoryRateLimiter(), MemoryLockoutManager())
    else:
        await redis_mgr.connect()
        if await redis_mgr.ping():
            client = redis_mgr.client
            if client is not None:
                runtime_state.set_redis(client, RedisRateLimiter(client), RedisLockoutManager(client))
                logger.info("Redis: kết nối thành công (%s).", settings.redis_url)
                if not settings.is_production:
                    try:
                        from scripts.unlock_demo_accounts import unlock_demo_accounts  # noqa: PLC0415

                        await unlock_demo_accounts()
                    except Exception as exc:
                        logger.warning("Không thể xóa lockout demo lúc khởi động: %s", exc)
        else:
            if settings.is_production and not on_vercel:
                await redis_mgr.close()
                raise RuntimeError(
                    "REDIS không khả dụng — môi trường production YÊU CẦU Redis "
                    "(rate limit + lockout + cache). Vui lòng khởi động Redis rồi thử lại.",
                )
            logger.warning(
                "REDIS không khả dụng — dùng in-memory fallback "
                "(rate limit / lockout lưu trong RAM).",
            )
            runtime_state.set_fallback(MemoryRateLimiter(), MemoryLockoutManager())
    try:
        yield
    finally:
        runtime_state.redis_ready = False
        runtime_state.limiter = None
        runtime_state.lockout = None
        await redis_mgr.close()
        await close_control_database()
        await dispose_engine()


def build_app() -> FastAPI:
    """Tạo app; đăng ký middleware, handler lỗi, health probes và router."""
    app = FastAPI(
        title=settings.project_name,
        version=settings.api_version,
        docs_url="/docs",
        redoc_url=None,
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    @app.middleware("http")
    async def request_id_and_timing_middleware(request: Request, call_next: Any) -> Response:
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:12]}"
        request.state.request_id = req_id
        counter = QueryCounter()
        token = query_counter_var.set(counter)
        start_time = time.perf_counter()
        try:
            response: Response = await call_next(request)
        except Exception as exc:
            logger.exception("Lỗi 500 không bắt tại request %s: %s", req_id, exc)
            response = JSONResponse(
                status_code=500,
                content={
                    "success": False,
                    "error": {
                        "code": "SERVER_ERROR",
                        "message": "Máy chủ gặp sự cố, thử lại sau.",
                        "status": 500,
                        "requestId": req_id,
                    },
                },
            )
        finally:
            duration_ms = (time.perf_counter() - start_time) * 1000
            q_count = counter.count
            query_counter_var.reset(token)

        response.headers["X-Request-ID"] = req_id
        response.headers["X-Response-Time-Ms"] = f"{duration_ms:.2f}"
        response.headers["X-SQL-Queries"] = str(q_count)

        rec_file = os.environ.get("RECORD_ENDPOINTS_FILE")
        if rec_file:
            route = request.scope.get("route")
            if route and hasattr(route, "path"):
                try:
                    with Path(rec_file).open("a", encoding="utf-8") as f:
                        f.write(f"{request.method.upper()} {route.path}\n")
                except Exception:
                    pass

        if duration_ms > 200 or q_count > 10:
            logger.warning(
                "Slow request [%s] %s %s: %.2f ms, %d queries",
                req_id,
                request.method,
                request.url.path,
                duration_ms,
                q_count,
            )
        return response

    # Thứ tự LIFO trong Starlette: middleware add sau sẽ là lớp NGOÀI CÙNG.
    # EnvelopeMiddleware bọc bên trong -> CORSMiddleware là lớp NGOÀI CÙNG
    # để đảm bảo MỌI phản hồi (kể cả lỗi 4xx/5xx/exception) đều có đủ CORS headers.
    app.add_middleware(EnvelopeMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["*", "X-Request-ID", "X-Response-Time-Ms", "X-SQL-Queries"],
    )

    app.add_exception_handler(APIError, api_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        req_id = getattr(request.state, "request_id", None) or f"req_{uuid.uuid4().hex[:12]}"
        logger.exception("Unhandled exception [%s]: %s", req_id, exc)
        return JSONResponse(
            status_code=500,
            content={
                "success": False,
                "error": {
                    "code": "SERVER_ERROR",
                    "message": "Máy chủ gặp sự cố, thử lại sau.",
                    "status": 500,
                    "requestId": req_id,
                },
            },
            headers={"X-Request-ID": req_id},
        )

    @app.get("/health")
    async def health() -> dict[str, Any]:
        """Liveness probe (server sống)."""
        commit = os.environ.get("BUILD_COMMIT") or os.environ.get("GIT_COMMIT")
        if not commit or commit == "dev":
            for p in [
                Path(__file__).resolve().parents[1] / "BUILD_COMMIT",
                Path(__file__).resolve().parents[2] / "BUILD_COMMIT",
                Path("/app/BUILD_COMMIT"),
            ]:
                if p.exists():
                    try:
                        commit = p.read_text(encoding="utf-8").strip()
                        if commit:
                            break
                    except Exception:
                        pass
        if not commit or commit == "dev":
            try:
                import subprocess
                res = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, timeout=2, check=False)
                if res.returncode == 0 and res.stdout.strip():
                    commit = res.stdout.strip()
            except Exception:
                pass
        return {
            "status": "ok",
            "environment": settings.environment,
            "version": settings.api_version,
            "service": settings.project_name,
            "commit": commit or "dev",
        }

    @app.get("/ready")
    async def ready() -> JSONResponse:
        """Readiness probe: kiểm tra cả PostgreSQL và Redis thật."""
        db_ok = await ping_database()
        redis_ok = await redis_mgr.ping()
        if settings.is_production and not (db_ok and redis_ok):
            return JSONResponse(
                status_code=503,
                content={
                    "success": False,
                    "error": {
                        "code": "SERVICE_UNAVAILABLE",
                        "message": (
                            "Dịch vụ chưa sẵn sàng — PostgreSQL hoặc Redis chưa kết nối được."
                        ),
                        "status": 503,
                        "details": {
                            "database": "up" if db_ok else "down",
                            "redis": "up" if redis_ok else "down",
                            "environment": "production",
                        },
                    },
                },
            )
        body: dict[str, Any] = {
            "success": db_ok,
            "data" if db_ok else "error": {
                "status": "ready" if db_ok else "database-down",
                "database": "up" if db_ok else "down",
                "redis": "up" if redis_ok else "fallback (development)",
                "environment": settings.environment,
            },
        }
        return JSONResponse(status_code=200 if db_ok else 503, content=body)

    @app.get("/")
    async def root() -> dict[str, Any]:
        """Trang thông tin nhanh."""
        return {
            "service": settings.project_name,
            "docs": "/docs",
            "health": "/health",
            "ready": "/ready",
        }

    @app.get(
        "/api/v1/dev/force-500",
        include_in_schema=not settings.is_production,
    )
    async def force_500() -> dict[str, Any]:
        """Ép ngoại lệ 500 để kiểm tra CORS và envelope lỗi không lộ stack (CHỈ development)."""
        if settings.is_production:
            raise APIError(403, "FORBIDDEN", "Endpoint chỉ khả dụng trong môi trường phát triển.")
        raise RuntimeError("Cố ý ném lỗi 500 để kiểm thử định dạng envelope và CORS headers.")

    app.include_router(api_router, prefix=settings.api_prefix)

    def custom_openapi() -> dict[str, Any]:
        if app.openapi_schema:
            return app.openapi_schema
        schema = get_openapi(
            title=settings.project_name,
            version=settings.api_version,
            routes=app.routes,
        )
        if settings.is_production:
            schema["paths"] = {
                path: op
                for path, op in schema.get("paths", {}).items()
                if not (path.startswith("/api/v1/dev") or "/dev/" in path)
            }
        app.openapi_schema = schema
        return app.openapi_schema

    app.openapi = custom_openapi  # type: ignore[method-assign]
    return app


app = build_app()
