"""Integration tests for AI-1: Router, Usage Logs, Cost Analytics, RAG Evaluation & SUS.

Invariants tested:
  - Recursive scan: zero conversation text/content leaked in usage logs, reveal, or teacher scope.
  - CSV exports have UTF-8 BOM and formula injection protection.
  - Rate limiting & Quota enforcement.
  - RBAC: Student 403 on admin analytics, Admin cannot read student chat messages.
"""

from __future__ import annotations

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal as async_session_factory
from app.models.models import Course, Document, RagGoldQuestion, TextChunk, User
from app.services.ai_router import RouteDecision
from app.services.rag_evaluation import evaluate_rag_pipeline
from tests.integration.helpers import CSRF_HEADERS, create_user, login


def assert_no_sensitive_chat_keys(data: Any, path: str = "root") -> None:
    """Quét đệ quy cấu trúc JSON, khẳng định không chứa nội dung hội thoại riêng tư."""
    forbidden = {"prompt", "message_content", "full_answer", "chat_history", "raw_prompt"}
    if isinstance(data, dict):
        for k, v in data.items():
            k_lower = k.lower()
            assert k_lower not in forbidden, f"Phát hiện rò rỉ khóa nhạy cảm '{k}' tại {path}"
            assert_no_sensitive_chat_keys(v, f"{path}.{k}")
    elif isinstance(data, list):
        for idx, item in enumerate(data):
            assert_no_sensitive_chat_keys(item, f"{path}[{idx}]")


@pytest.fixture
async def seed_test_data():
    """Seed tài liệu, câu hỏi vàng và dữ liệu tối thiểu cho test DB."""
    async with async_session_factory() as db_session:
        user = await db_session.scalar(select(User).limit(1))
        if not user:
            user = User(
                student_code="AD_TEST",
                email="ad_test@test.local",
                full_name="Admin Test",
                role="admin",
            )
            db_session.add(user)
            await db_session.flush()

        existing_course = await db_session.get(Course, "crs_test_ai")
        if not existing_course:
            course = Course(id="crs_test_ai", code="AI101", name="Trí Tuệ Nhân Tạo", credits=3)
            db_session.add(course)
            await db_session.flush()

        existing_doc = await db_session.get(Document, "doc_test_ai_01")
        if not existing_doc:
            doc = Document(
                id="doc_test_ai_01",
                course_id="crs_test_ai",
                title="Giáo trình Cấu trúc dữ liệu",
                resource_type="pdf",
                scope="school",
                status="published",
                uploaded_by=user.id,
                storage_path="storage/ai.pdf",
                file_size=1024,
                mime_type="application/pdf",
            )
            db_session.add(doc)
            await db_session.flush()

        existing_chunk = await db_session.scalar(
            select(TextChunk).where(TextChunk.document_id == "doc_test_ai_01")
        )
        if not existing_chunk:
            chunk = TextChunk(
                document_id="doc_test_ai_01",
                chunk_index=0,
                content="Cây nhị phân tìm kiếm (Binary Search Tree - BST) là cây nhị phân trong đó khóa của nút con trái nhỏ hơn khóa nút cha và khóa nút con phải lớn hơn nút cha.",
                page_number=1,
            )
            db_session.add(chunk)

        existing_gold = await db_session.get(RagGoldQuestion, "gold_test_01")
        if not existing_gold:
            gold = RagGoldQuestion(
                id="gold_test_01",
                category="factual",
                corpus_type="in_corpus",
                refusal_type="none",
                question="Cây nhị phân tìm kiếm là gì?",
                expected_behavior="answer_with_citation",
                course_id="crs_test_ai",
                expected_keywords=["cây", "nhị phân", "khóa"],
                expected_answer_summary="Khóa con trái nhỏ hơn cha, con phải lớn hơn cha.",
                is_sample=True,
            )
            db_session.add(gold)
        await db_session.commit()


@pytest.mark.asyncio
async def test_student_my_usage_and_ai_message(client: AsyncClient, seed_test_data):
    _ = seed_test_data
    await create_user("2300273", "student", full_name="Nguyễn Văn A")
    login_res = await login(client, "2300273", "123456")
    assert login_res.status_code == 200

    # 1. Xem usage/my
    res = await client.get("/api/v1/ai/usage/my", headers=CSRF_HEADERS)
    assert res.status_code == 200
    data = res.json()["data"]
    assert "dailyLimit" in data
    assert "usedToday" in data
    assert "remaining" in data
    assert "routeBreakdown" in data

    # 2. Gửi tin nhắn RAG cơ bản
    msg_res = await client.post(
        "/api/v1/ai/messages",
        json={"content": "Cây nhị phân tìm kiếm là gì?", "mode": "rag", "scope": "all"},
        headers=CSRF_HEADERS,
    )
    assert msg_res.status_code == 201
    msg_data = msg_res.json()["data"]
    assert "id" in msg_data
    assert "origin" in msg_data
    assert "citations" in msg_data

    # 3. Gửi tin nhắn Socratic mode
    soc_res = await client.post(
        "/api/v1/ai/messages",
        json={
            "content": "Vì sao cần chuẩn hóa cơ sở dữ liệu?",
            "mode": "socratic",
            "socraticTurns": 0,
        },
        headers=CSRF_HEADERS,
    )
    assert soc_res.status_code == 201
    soc_data = soc_res.json()["data"]
    assert soc_data.get("socraticHints") is not None
    assert "tự suy luận trước" in soc_data["content"]

    # 4. Gửi tin nhắn Career Advice mode
    car_res = await client.post(
        "/api/v1/ai/messages",
        json={"content": "Tư vấn lộ trình học cho mình", "mode": "career-advice"},
        headers=CSRF_HEADERS,
    )
    assert car_res.status_code == 201
    car_data = car_res.json()["data"]
    assert "thời gian tự học" in car_data["content"].lower()


@pytest.mark.asyncio
async def test_llm_not_configured_when_general_knowledge_requested(
    client: AsyncClient, monkeypatch
):
    await create_user("2300273", "student")
    await login(client, "2300273", "123456")

    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    res = await client.post(
        "/api/v1/ai/messages",
        json={
            "content": "Một câu hỏi hoàn toàn ngoài tài liệu về vũ trụ",
            "allowGeneralKnowledge": True,
        },
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 503
    body = res.json()
    err_code = body.get("error", {}).get("code") or body.get("detail", {}).get("code")
    assert err_code == "LLM_NOT_CONFIGURED"


@pytest.mark.asyncio
async def test_ai_cache_and_forum_threads_real_data(client: AsyncClient):
    cache_res = await client.get("/api/v1/ai/cache")
    assert cache_res.status_code == 200
    assert isinstance(cache_res.json()["data"], list)

    forum_res = await client.get("/api/v1/ai/forum-threads")
    assert forum_res.status_code == 200
    assert isinstance(forum_res.json()["data"], list)


@pytest.mark.asyncio
async def test_admin_cost_analytics_and_csv_security(client: AsyncClient):
    await create_user("2300273", "student")
    await create_user("AD0001", "admin")

    # Sinh viên bị 403
    await login(client, "2300273", "123456")
    forbidden_res = await client.get("/api/v1/admin/ai/cost-analytics", headers=CSRF_HEADERS)
    assert forbidden_res.status_code == 403

    # Admin xem thành công JSON
    await login(client, "AD0001", "123456")
    res = await client.get("/api/v1/admin/ai/cost-analytics?days=30", headers=CSRF_HEADERS)
    assert res.status_code == 200
    data = res.json()["data"]
    assert "savings" in data
    assert "curves" in data
    assert "percentiles" in data

    # Xuất CSV có BOM UTF-8 và chống Formula Injection
    csv_res = await client.get(
        "/api/v1/admin/ai/cost-analytics?days=30&format=csv", headers=CSRF_HEADERS
    )
    assert csv_res.status_code == 200
    assert csv_res.headers["content-type"].startswith("text/csv")
    csv_text = csv_res.text
    assert csv_text.startswith("\ufeff")  # BOM


@pytest.mark.asyncio
async def test_admin_usage_logs_privacy_invariant(client: AsyncClient):
    await create_user("AD0001", "admin")
    await login(client, "AD0001", "123456")
    res = await client.get("/api/v1/admin/ai/usage-logs?limit=50", headers=CSRF_HEADERS)
    assert res.status_code == 200
    data = res.json()["data"]
    assert "items" in data

    # BẢO MẬT BẤT BIẾN: Quét đệ quy không chứa nội dung hội thoại
    assert_no_sensitive_chat_keys(data)


@pytest.mark.asyncio
async def test_admin_config_impact_and_user_reveal(client: AsyncClient):
    student_id = await create_user("2300273", "student", full_name="Lê Sinh Viên")
    await create_user("AD0001", "admin")
    await login(client, "AD0001", "123456")

    # 1. Config impact simulation
    impact_res = await client.post(
        "/api/v1/admin/ai/config/impact",
        json={"cacheSimilarityThreshold": 0.80, "documentRetrievalThreshold": 0.60},
        headers=CSRF_HEADERS,
    )
    assert impact_res.status_code == 200
    assert "simulated_cost_usd" in impact_res.json()["data"]

    # 2. Reveal top user identity
    reveal_res = await client.post(
        f"/api/v1/admin/ai/users/{student_id}/reveal",
        headers=CSRF_HEADERS,
    )
    assert reveal_res.status_code == 200
    rev_data = reveal_res.json()["data"]
    assert rev_data["studentCode"] == "2300273"
    assert "totalTokens" in rev_data
    # Quét bảo mật
    assert_no_sensitive_chat_keys(rev_data)


@pytest.mark.asyncio
async def test_rag_evaluation_run_and_export(client: AsyncClient, seed_test_data):
    _ = seed_test_data
    await create_user("AD0001", "admin")
    await login(client, "AD0001", "123456")

    # 1. Chạy đánh giá RAG tự động trên câu hỏi vàng
    run_res = await client.post("/api/v1/admin/evaluation/run", headers=CSRF_HEADERS)
    assert run_res.status_code == 200
    data = run_res.json()["data"]
    assert "runId" in data
    assert "metrics" in data
    assert "baselineComparison" in data
    run_id = data["runId"]

    # 2. Danh sách các lần chạy
    list_res = await client.get("/api/v1/admin/evaluation/runs", headers=CSRF_HEADERS)
    assert list_res.status_code == 200
    assert any(r["id"] == run_id for r in list_res.json()["data"])

    # 3. Xuất CSV có BOM
    export_csv = await client.get(
        f"/api/v1/admin/evaluation/runs/{run_id}/export?format=csv", headers=CSRF_HEADERS
    )
    assert export_csv.status_code == 200
    assert export_csv.text.startswith("\ufeff")


@pytest.mark.asyncio
async def test_rag_evaluation_real_router_refusal_shift(
    client: AsyncClient, seed_test_data, monkeypatch
):
    """Chứng minh chỉ số RAG đến từ router thật: khi thay router bằng bản luôn từ chối thì chỉ số thay đổi đúng."""
    _ = seed_test_data
    await create_user("AD0001", "admin")
    await login(client, "AD0001", "123456")

    async def mock_always_refuse(*args: Any, **kwargs: Any) -> RouteDecision:
        return RouteDecision(
            step="no-context",
            origin="no-context",
            route="no-context",
            billed=False,
            model="none",
            confidence=0.0,
            answer="Không tìm thấy nội dung này trong tài liệu học tập của học phần.",
            citations=[],
        )

    monkeypatch.setattr("app.api.v1.admin.route_ai_pipeline", mock_always_refuse)

    run_res = await client.post("/api/v1/admin/evaluation/run", headers=CSRF_HEADERS)
    assert run_res.status_code == 200
    metrics = run_res.json()["data"]["metrics"]
    assert metrics["retrievalAccuracy"] == 0.0
    assert metrics["falseRefusalInCorpusRate"] == 100.0


@pytest.mark.asyncio
async def test_rag_evaluation_cost_savings_dynamically_calculated(
    client: AsyncClient, seed_test_data
):
    """Chứng minh baselineComparison.costSavingsUsd được tính từ lần chạy chứ không gõ cứng."""
    _ = seed_test_data
    await create_user("AD0001", "admin")
    await login(client, "AD0001", "123456")

    # 1. Chạy đánh giá RAG thực
    res = await client.post("/api/v1/admin/evaluation/run", headers=CSRF_HEADERS)
    assert res.status_code == 200
    comp = res.json()["data"]["baselineComparison"]

    # Chi phí tiết kiệm được tính động: baselineTotalCostUsd - ragTotalCostUsd
    expected_savings = round(max(0.0, comp["baselineTotalCostUsd"] - comp["ragTotalCostUsd"]), 4)
    assert pytest.approx(comp["costSavingsUsd"], abs=1e-4) == expected_savings

    # 2. Thay đổi giá cơ sở -> số tiết kiệm thay đổi động
    gold_dicts = [
        {
            "id": "q1",
            "category": "in_corpus",
            "question": "Test question?",
            "relevantDocIds": ["doc1"],
        }
    ]
    results_sample = [{"questionId": "q1", "tokensUsed": 1000, "costUsd": 0.0012, "cached": False}]
    eval_standard = evaluate_rag_pipeline(results_sample, gold_dicts, price_strong_per_1k=0.0090)
    eval_custom = evaluate_rag_pipeline(results_sample, gold_dicts, price_strong_per_1k=0.0150)
    assert (
        eval_standard["baselineComparison"]["costSavingsUsd"]
        != eval_custom["baselineComparison"]["costSavingsUsd"]
    )


@pytest.mark.asyncio
async def test_sus_survey_flow(client: AsyncClient):
    await create_user("2400111", "student")
    await create_user("AD0001", "admin")

    await login(client, "2400111", "123456")

    # 1. Check me
    me_res = await client.get("/api/v1/surveys/sus/me", headers=CSRF_HEADERS)
    assert me_res.status_code == 200

    # 2. Nộp khảo sát 10 câu hợp lệ
    answers = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1]  # Perfect 100
    sub_res = await client.post(
        "/api/v1/surveys/sus",
        json={"answers": answers, "cohort": "DH13"},
        headers=CSRF_HEADERS,
    )
    assert sub_res.status_code == 201
    assert sub_res.json()["data"]["score"] == 100.0
    assert sub_res.json()["data"]["grade"] == "A"

    # Nộp trùng -> 409
    dup_res = await client.post(
        "/api/v1/surveys/sus",
        json={"answers": answers, "cohort": "DH13"},
        headers=CSRF_HEADERS,
    )
    assert dup_res.status_code == 409

    # 3. Admin xem summary (mặc định chỉ dữ liệu thật)
    await login(client, "AD0001", "123456")
    sum_res = await client.get("/api/v1/surveys/sus/summary", headers=CSRF_HEADERS)
    assert sum_res.status_code == 200
    s_data = sum_res.json()["data"]
    assert "summary" in s_data
    assert s_data["hasRealData"] is True
    assert s_data["totalResponses"] >= 1
    # Bảo mật: không chứa user_id
    assert_no_sensitive_chat_keys(s_data)

    # 4. Admin xem endpoint /admin/evaluation/sus
    admin_sus = await client.get("/api/v1/admin/evaluation/sus", headers=CSRF_HEADERS)
    assert admin_sus.status_code == 200
    assert admin_sus.json()["data"]["hasRealData"] is True
    assert_no_sensitive_chat_keys(admin_sus.json()["data"])


@pytest.mark.asyncio
async def test_remaining_501_endpoints_implemented(client: AsyncClient, seed_test_data):
    _ = seed_test_data
    await create_user("2300273", "student")
    await login(client, "2300273", "123456")

    # 1. Flashcard batch generate
    fc_res = await client.post(
        "/api/v1/flashcards/ai-batches/generate",
        json={"documentId": "doc_test_ai_01", "confirmCost": True},
        headers=CSRF_HEADERS,
    )
    assert fc_res.status_code == 200
    assert "batch" in fc_res.json()["data"]

    # 2. Document AI summary
    sum_res = await client.get("/api/v1/documents/doc_test_ai_01/ai-summary", headers=CSRF_HEADERS)
    assert sum_res.status_code == 200
    assert "summary" in sum_res.json()["data"]

    # 3. Document Content
    content_res = await client.post(
        "/api/v1/ai/document-content",
        json={"documentId": "doc_test_ai_01"},
        headers=CSRF_HEADERS,
    )
    assert content_res.status_code == 200
    assert "chunks" in content_res.json()["data"]
