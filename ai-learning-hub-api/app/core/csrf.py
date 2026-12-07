"""CSRF guard cho POST/PUT/PATCH/DELETE (custom header, KHÔNG phụ thuộc Origin)."""

from fastapi import Request

from app.core.errors import APIError

REQUIRED_HEADER = "X-Requested-With"
REQUIRED_VALUE = "XMLHttpRequest"

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


async def csrf_guard(request: Request) -> None:
    """Đòi header custom cho mọi phương thức ghi.

    - Nếu client gửi `Authorization: Bearer ...` (mobile/API token) → bỏ qua CSRF.
      (Chuẩn OAuth: CSRF chỉ chặn cookie-based session.)
    - Với cookie session (browser) → mở các phương thức ghi bằng header này.
    """
    if request.method not in UNSAFE_METHODS:
        return
    auth_header = request.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return
    value = request.headers.get(REQUIRED_HEADER, "")
    if value != REQUIRED_VALUE:
        raise APIError(
            status=403,
            code="CSRF_TOKEN_MISSING",
            message=(
                f"Thiếu header {REQUIRED_HEADER} hoặc giá trị không đúng (cần '{REQUIRED_VALUE}')."
            ),
        )
