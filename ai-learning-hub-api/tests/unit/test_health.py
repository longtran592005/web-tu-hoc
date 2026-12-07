import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app

CSRF_HEADERS = {"X-Requested-With": "XMLHttpRequest"}


@pytest.mark.asyncio
async def test_health_check() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert "AI Learning Hub" in data.get("service", data.get("project", ""))


@pytest.mark.asyncio
async def test_readiness_check() -> None:
    from app.core.db import engine

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.get("/ready")
            assert response.status_code == 200
            body = response.json()
            data = body.get("data", body)
            assert data["status"] == "ready"
            assert "database" in data
            assert "redis" in data
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_error_envelope_and_no_leak() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Request a non-existent route outside api to trigger 404 handler
        response = await client.get("/non-existent-endpoint")
        assert response.status_code == 404
        body = response.json()
        assert body["success"] is False
        assert "error" in body
        error = body["error"]
        assert error["code"] in ("NOT_FOUND", "HTTP_ERROR")
        assert error["status"] == 404
        assert "traceback" not in str(body).lower()


@pytest.mark.asyncio
async def test_validation_error_envelope() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Send empty payload with CSRF to POST /api/v1/auth/login to trigger RequestValidationError
        response = await client.post("/api/v1/auth/login", json={}, headers=CSRF_HEADERS)
        assert response.status_code in (400, 422)
        body = response.json()
        assert body["success"] is False
        assert "error" in body
        assert "traceback" not in str(body).lower()
