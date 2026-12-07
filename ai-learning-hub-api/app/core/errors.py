"""Lỗi chuẩn: APIError + envelope lỗi thống nhất.

Mọi lỗi trả về client có dạng:
  {"success": false, "error": { "code", "message", "status", details? }}
Mọi lỗi thành công có dạng:
  {"success": true,  "data": ...}
"""

from collections.abc import Mapping
from typing import Any, TypedDict

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ErrorPayload(TypedDict):
    """Khuôn lỗi trả về cho client."""

    code: str
    message: str
    status: int
    details: dict[str, Any]


class APIError(Exception):
    """Lỗi nghiệp vụ có mã + thông điệp + status, được handler chặn thành envelope."""

    status = 400
    code = "BAD_REQUEST"
    message = "Yêu cầu không hợp lệ."

    def __init__(
        self,
        status: int | None = None,
        code: str | None = None,
        message: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        """Cho phép tên/message/status tùy chỉnh theo ngữ cảnh."""
        self.status = status or self.status
        self.code = code or self.code
        self.message = message or self.message
        self.details: dict[str, Any] = details or {}
        super().__init__(self.message)


class RateLimitError(APIError):
    """Lỗi rate-limit (429)."""

    status = 429
    code = "RATE_LIMITED"
    message = "Quá số lần thử cho phép. Vui lòng chờ vài giây."

    def __init__(
        self,
        message: str | None = None,
        retry_after: int = 60,
        details: dict[str, Any] | None = None,
    ) -> None:
        det = dict(details or {})
        det["retryAfterSeconds"] = retry_after
        super().__init__(
            status=429,
            code="RATE_LIMITED",
            message=message or f"Quá số lần thử cho phép. Vui lòng thử lại sau {retry_after} giây.",
            details=det,
        )


class AccountLockoutError(APIError):
    """Lỗi tài khoản bị khóa do nhập sai liên tục (423)."""

    status = 423
    code = "ACCOUNT_LOCKED"
    message = "Tài khoản tạm thời bị khóa. Vui lòng thử sau 15 phút."


def error_response(
    status: int,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    """Đóng gói lỗi theo dạng { success, error }."""
    payload: dict[str, Any] = {
        "success": False,
        "error": {
            "code": code,
            "message": message,
            "status": status,
            **({"details": details} if details else {}),
        },
    }
    resp_headers = dict(headers or {})
    if status == 429 and "Retry-After" not in resp_headers:
        retry_val = 60
        if details:
            retry_val = int(details.get("retryAfterSeconds") or details.get("retry_after") or 60)
        resp_headers["Retry-After"] = str(retry_val)

    return JSONResponse(status_code=status, content=payload, headers=resp_headers or None)


def response_ok(
    data: Any,
    status: int = 200,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    """Đóng gói dữ liệu thành công theo dạng { success, data }."""
    return JSONResponse(status_code=status, content={"success": True, "data": data}, headers=headers)


async def api_error_handler(request: Request, exc: Exception) -> JSONResponse:
    """Bắt lỗi nghiệp vụ để trả về envelope chuẩn."""
    del request
    if not isinstance(exc, APIError):
        return error_response(500, "INTERNAL_ERROR", str(exc) or "Lỗi không xác định.")
    return error_response(exc.status, exc.code, exc.message, exc.details)


async def http_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Chuẩn hóa HTTPException (mã HTTP của Starlette/FastAPI)."""
    del request
    if isinstance(exc, StarletteHTTPException):
        message = str(exc.detail) if exc.detail else "Có lỗi xảy ra."
        code = "NOT_FOUND" if exc.status_code == 404 else ("RATE_LIMITED" if exc.status_code == 429 else "HTTP_ERROR")
        return error_response(exc.status_code, code, message, headers=exc.headers)
    return error_response(500, "HTTP_ERROR", "Có lỗi xảy ra.")


async def validation_error_handler(request: Request, exc: Exception) -> JSONResponse:
    """422 cho dữ liệu sai (schema)."""
    del request
    errors: list[dict[str, Any]] = []
    if isinstance(exc, RequestValidationError):
        for err in exc.errors():
            errors.append(
                {
                    "field": ".".join(str(loc) for loc in err.get("loc", [])),
                    "message": err.get("msg", ""),
                    "type": err.get("type", ""),
                },
            )
    return error_response(
        422,
        "VALIDATION_ERROR",
        "Dữ liệu gửi lên không hợp lệ.",
        {"errors": errors},
    )
