"""Middleware bọc response JSON 2xx về envelope {success, data} của frontend.

Frontend `src/services/http-client.ts` chỉ đọc `data` từ envelope, nên mọi
response JSON thành công BẮT BUỘC dạng {"success": true, "data": ...}.

Bỏ qua (already-enveloped hoặc không phải JSON):
- /health, /ready, /, /openapi.json, /docs (tài liệu API)
- response có sẵn key "success" ở payload (không bọc 2 lần)
- method GET an toàn được phép bọc (FE http.get cũng unwraps).
"""

import json
from typing import Any

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response
from starlette.types import ASGIApp

EXCLUDED_PATHS: frozenset[str] = frozenset({"/openapi.json", "/health", "/ready", "/"})
EXCLUDED_PREFIXES: tuple[str, ...] = ("/docs",)


class EnvelopeMiddleware(BaseHTTPMiddleware):
    """Bọc mọi JSON 2xx chưa có key "success" thành {"success": true, "data": ...}."""

    def __init__(self, app: ASGIApp) -> None:  # pragma: no cover
        """Chuẩn hóa ASGIApp."""
        super().__init__(app)

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        """Đọc body inner, bọc lại, giữ nguyên headers (cookie / CORS / attachment)."""
        response = await call_next(request)
        content_type = response.headers.get("content-type", "")
        path = request.url.path
        if (
            not (200 <= response.status_code < 400)
            or not content_type.startswith("application/json")
            or path in EXCLUDED_PATHS
            or path.startswith(EXCLUDED_PREFIXES)
        ):
            return response

        body_iter = getattr(response, "body_iterator", None)
        if body_iter is None:
            return response
        body = b""
        async for chunk in body_iter:
            body += chunk if isinstance(chunk, bytes) else bytes(chunk)

        try:
            data: Any = json.loads(body)
        except json.JSONDecodeError:
            return Response(content=body, status_code=response.status_code, media_type=content_type)

        if isinstance(data, dict) and "success" in data:
            # Đã là envelope (vd /ready tự đóng gói) — trả nguyên trạng.
            return Response(
                content=body,
                status_code=response.status_code,
                media_type=content_type,
                headers=dict(response.headers),
            )

        wrapped = json.dumps(
            {"success": True, "data": data}, ensure_ascii=False, default=str
        ).encode("utf-8")
        new_response = Response(
            content=wrapped,
            status_code=response.status_code,
            media_type=content_type or "application/json",
        )
        for key, value in response.headers.items():
            if key.lower() in {"content-length", "content-type"}:
                continue
            new_response.headers.append(key, value)
        return new_response
