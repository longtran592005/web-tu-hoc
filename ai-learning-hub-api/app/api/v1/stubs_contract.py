"""AUTO-GENERATED — KHÔNG sửa tay. Chạy `python scripts/gen_stubs.py`.

Mount 501 cho mọi endpoint hợp đồng CHƯA triển khai ở B1 (theo yêu cầu B1c.2):
- OpenAPI liệt kê đủ endpoint; gọi thật đều nhận 501 enveloped (STUB_ENDPOINT).
- Endpoint B1 thật (auth/users/courses/notifications/admin) không nằm ở đây.
- Tag `stub` để test duyệt OpenAPI bắt được các ca 501.
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.errors import error_response

router = APIRouter(tags=["stub"])


@router.post("/admin/jobs/{id}/trigger")
async def stub_admin_post_admin_jobs_id_trigger(
    request: Request,
    id: str,
) -> JSONResponse:
    """Stub 501 — endpoint ngoài phạm vi B1 (kế hoạch giai đoạn sau)."""
    _ = request, id
    endpoint = "/admin/jobs/{id}/trigger"
    return error_response(
        501,
        "STUB_ENDPOINT",
        "Chức năng chưa triển khai ở phạm vi B1 (kế hoạch giai đoạn sau).",
        details={"endpoint": endpoint, "method": "POST"},
    )


@router.get("/ai/config")
async def stub_ai_get_ai_config(
    request: Request,
) -> JSONResponse:
    """Stub 501 — endpoint ngoài phạm vi B1 (kế hoạch giai đoạn sau)."""
    _ = request
    endpoint = "/ai/config"
    return error_response(
        501,
        "STUB_ENDPOINT",
        "Chức năng chưa triển khai ở phạm vi B1 (kế hoạch giai đoạn sau).",
        details={"endpoint": endpoint, "method": "GET"},
    )


@router.patch("/ai/config")
async def stub_ai_patch_ai_config(
    request: Request,
) -> JSONResponse:
    """Stub 501 — endpoint ngoài phạm vi B1 (kế hoạch giai đoạn sau)."""
    _ = request
    endpoint = "/ai/config"
    return error_response(
        501,
        "STUB_ENDPOINT",
        "Chức năng chưa triển khai ở phạm vi B1 (kế hoạch giai đoạn sau).",
        details={"endpoint": endpoint, "method": "PATCH"},
    )
