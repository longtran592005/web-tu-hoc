"""Catch-all: mọi đường dẫn KHÔNG thuộc hợp đồng trả 404 (không phải 501).

Phân biệt với stubs_contract.py:
- stubs_contract.py: endpoint CÓ trong hợp đồng nhưng chưa triển khai → 501
- stubs.py (catch-all này): đường dẫn NGOÀI hợp đồng → 404

Tách từng phương thức cho operation-id OpenAPI không trùng lặp.
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.errors import error_response

router = APIRouter()


def _not_found_response(request: Request, full_path: str) -> JSONResponse:
    """404 cho đường dẫn không có trong hợp đồng API."""
    path = "/" + full_path.lstrip("/")
    return error_response(
        404,
        "NOT_FOUND",
        "Đường dẫn không tồn tại trong hợp đồng API.",
        details={"path": path, "method": request.method},
    )


@router.get("/{full_path:path}")
async def stub_any_get(request: Request, full_path: str) -> JSONResponse:
    """404 cho GET ngoài hợp đồng."""
    return _not_found_response(request, full_path)


@router.post("/{full_path:path}")
async def stub_any_post(request: Request, full_path: str) -> JSONResponse:
    """404 cho POST ngoài hợp đồng."""
    return _not_found_response(request, full_path)


@router.put("/{full_path:path}")
async def stub_any_put(request: Request, full_path: str) -> JSONResponse:
    """404 cho PUT ngoài hợp đồng."""
    return _not_found_response(request, full_path)


@router.patch("/{full_path:path}")
async def stub_any_patch(request: Request, full_path: str) -> JSONResponse:
    """404 cho PATCH ngoài hợp đồng."""
    return _not_found_response(request, full_path)


@router.delete("/{full_path:path}")
async def stub_any_delete(request: Request, full_path: str) -> JSONResponse:
    """404 cho DELETE ngoài hợp đồng."""
    return _not_found_response(request, full_path)
