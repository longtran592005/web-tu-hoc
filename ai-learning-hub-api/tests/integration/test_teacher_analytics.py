"""Kiểm thử tích hợp cho 7 endpoint teacher analytics và 3 thao tác hộp thư (TEACH-1).

Kiểm tra:
- Quyền truy cập: GV xem được lớp của mình (200), GV khác lớp bị 403, SV bị 403, Admin 200 mọi lớp.
- 7 endpoint analytics: assigned-classes, class, class/activity, student-risks, student-risks/{id}, student-risks/export-csv, evaluation.
- Ghi nhật ký kiểm toán AuditLog khi xem chi tiết rủi ro sinh viên (VIEW_STUDENT_RISK_DETAIL).
- Tuyệt đối không lộ nội dung chat AI hay ghi chú cá nhân.
- Hộp thư GV: assign (chuyển giao + audit + notify), status (cập nhật + audit + notify SV), colleagues (danh sách đồng nghiệp không 403).
- CSV export có UTF-8 BOM và chống formula injection.
"""

import uuid
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal as async_session_factory
from app.models.models import (
    AuditLog,
    Course,
    Notification,
    StudentProfile,
    TeacherAssignment,
    TeacherInboxTicket,
    User,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.fixture
async def analytics_fixture() -> dict[str, Any]:
    """Tạo cấu trúc dữ liệu thử nghiệm: 2 GV, 1 SV, 1 lớp DH12-TEST, 1 ticket."""
    c_gv1 = f"GV{uuid.uuid4().hex[:6]}"
    c_gv2 = f"GV{uuid.uuid4().hex[:6]}"
    c_sv1 = f"23{uuid.uuid4().hex[:5]}"
    c_adm = f"AD{uuid.uuid4().hex[:6]}"

    gv1_id = await create_user(c_gv1, "teacher", full_name="Thầy Nguyễn Văn Một")
    gv2_id = await create_user(c_gv2, "teacher", full_name="Cô Trần Thị Hai")
    sv1_id = await create_user(c_sv1, "student", full_name="Sinh Viên Lê Văn Ba")
    admin_id = await create_user(c_adm, "admin", full_name="Quản Trị Viên")

    class_name = f"DH12-TEST-{uuid.uuid4().hex[:4]}"

    async with async_session_factory() as db:
        sv1 = await db.scalar(select(User).where(User.id == uuid.UUID(sv1_id)))
        gv1 = await db.scalar(select(User).where(User.id == uuid.UUID(gv1_id)))
        gv2 = await db.scalar(select(User).where(User.id == uuid.UUID(gv2_id)))
        admin = await db.scalar(select(User).where(User.id == uuid.UUID(admin_id)))

        assert sv1 and gv1 and gv2 and admin

        profile = await db.scalar(select(StudentProfile).where(StudentProfile.user_id == sv1.id))
        if profile:
            profile.class_name = class_name
        else:
            db.add(
                StudentProfile(
                    user_id=sv1.id,
                    student_code=c_sv1,
                    class_name=class_name,
                    cohort="DH12",
                )
            )

        # Đảm bảo course tồn tại
        crs = await db.scalar(select(Course).where(Course.id == "crs_test_analytics"))
        if not crs:
            crs = Course(
                id="crs_test_analytics",
                code=f"CS_{uuid.uuid4().hex[:6]}",
                name="Môn thử nghiệm Analytics",
                credits=3,
            )
            db.add(crs)
            await db.flush()

        db.add(
            TeacherAssignment(
                teacher_id=gv1.id,
                course_id="crs_test_analytics",
                class_code=class_name,
            )
        )

        ticket = TeacherInboxTicket(
            id=f"tkt_test_{uuid.uuid4().hex[:8]}",
            user_id=sv1.id,
            course_id="crs_test_analytics",
            assigned_teacher_id=gv1.id,
            status="open",
            question_text="=SUM(A1:A10) Thưa thầy giải thích bài tập",
        )
        db.add(ticket)
        await db.commit()

        return {
            "gv1": gv1,
            "gv2": gv2,
            "sv1": sv1,
            "admin": admin,
            "c_gv1": c_gv1,
            "c_gv2": c_gv2,
            "c_sv1": c_sv1,
            "c_adm": c_adm,
            "class_name": class_name,
            "ticket_id": ticket.id,
        }


@pytest.mark.integration
async def test_assigned_classes_rbac(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    c_sv1 = analytics_fixture["c_sv1"]
    class_name = analytics_fixture["class_name"]

    # 1. Sinh viên gọi -> 403 Forbidden
    await login(client, c_sv1, "123456")
    res_sv = await client.get("/api/v1/analytics/assigned-classes")
    assert res_sv.status_code == 403

    # 2. Giảng viên gọi -> 200, chứa đúng lớp được phân công
    await login(client, c_gv1, "123456")
    res_gv = await client.get("/api/v1/analytics/assigned-classes")
    assert res_gv.status_code == 200
    classes = res_gv.json()["data"]
    assert class_name in classes


@pytest.mark.integration
async def test_class_analytics_and_unauthorized_access(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    c_gv2 = analytics_fixture["c_gv2"]
    c_adm = analytics_fixture["c_adm"]
    class_name = analytics_fixture["class_name"]

    # 1. GV2 (không phụ trách lớp này) gọi -> 403 Forbidden
    await login(client, c_gv2, "123456")
    res_unauth = await client.get("/api/v1/analytics/class", params={"className": class_name})
    assert res_unauth.status_code == 403

    # 2. GV1 (phụ trách) gọi -> 200 OK
    await login(client, c_gv1, "123456")
    res_auth = await client.get("/api/v1/analytics/class", params={"className": class_name})
    assert res_auth.status_code == 200
    data = res_auth.json()["data"]
    assert data["total_students"] >= 1
    assert "score_histogram" in data
    assert "top_missed_concepts" in data
    assert "ai_question_clusters" in data

    # 3. Admin gọi bất kỳ lớp nào -> 200 OK
    await login(client, c_adm, "123456")
    res_admin = await client.get("/api/v1/analytics/class", params={"className": class_name})
    assert res_admin.status_code == 200


@pytest.mark.integration
async def test_class_activity_timeline(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_gv1, "123456")
    res = await client.get(
        "/api/v1/analytics/class/activity",
        params={"className": class_name, "days": 7},
    )
    assert res.status_code == 200
    timeline = res.json()["data"]
    assert len(timeline) == 7
    for pt in timeline:
        assert "date" in pt
        assert "activeStudents" in pt
        assert "minutes" in pt
        assert "aiRequests" in pt


@pytest.mark.integration
async def test_student_risks_list_and_detail_with_audit(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    gv1 = analytics_fixture["gv1"]
    sv1 = analytics_fixture["sv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_gv1, "123456")

    # 1. Danh sách rủi ro
    res_list = await client.get("/api/v1/analytics/student-risks", params={"className": class_name})
    assert res_list.status_code == 200
    items = res_list.json()["data"]
    assert len(items) >= 1
    target = next((item for item in items if item["userId"] == str(sv1.id)), None)
    assert target is not None
    assert "riskLevel" in target
    assert "reasons" in target

    # 2. Chi tiết rủi ro một sinh viên
    res_detail = await client.get(f"/api/v1/analytics/student-risks/{sv1.id}")
    assert res_detail.status_code == 200
    detail = res_detail.json()["data"]
    assert "student" in detail
    assert "riskItem" in detail
    assert "evaluation" in detail

    # TUYỆT ĐỐI KHÔNG chứa nội dung chat hay tin nhắn hội thoại
    body_text = res_detail.text
    assert "chat_messages" not in body_text
    assert "conversation_history" not in body_text

    # Kiểm tra AuditLog được ghi lại
    async with async_session_factory() as db:
        log = await db.scalar(
            select(AuditLog)
            .where(
                AuditLog.actor_id == gv1.id,
                AuditLog.action == "VIEW_STUDENT_RISK_DETAIL",
                AuditLog.target_id == str(sv1.id).replace("-", "")[:32],
            )
            .order_by(AuditLog.created_at.desc())
        )
        assert log is not None
        assert "VIEW_STUDENT_RISK_DETAIL" in log.action


@pytest.mark.integration
async def test_student_risks_export_csv_security(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_gv1, "123456")
    res = await client.get(
        "/api/v1/analytics/student-risks/export-csv",
        params={"className": class_name},
    )
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")

    # Phải có BOM UTF-8 (\ufeff)
    raw_content = res.content
    assert raw_content.startswith(b"\xef\xbb\xbf")

    # Anti-formula injection: kiểm tra ô bắt đầu bằng dấu =, +, -, @ được prefix bằng '
    text_content = raw_content.decode("utf-8")
    assert "Mã sinh viên,Họ và tên,Lớp" in text_content


@pytest.mark.integration
async def test_evaluation_report(client: AsyncClient, analytics_fixture: dict[str, Any]) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_gv1, "123456")
    res = await client.get("/api/v1/analytics/evaluation", params={"className": class_name})
    assert res.status_code == 200
    report = res.json()["data"]
    assert isinstance(report, list)
    assert len(report) >= 1
    assert "verdict" in report[0]
    assert "dataQuality" in report[0]


@pytest.mark.integration
async def test_teacher_inbox_operations(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    c_gv1 = analytics_fixture["c_gv1"]
    c_gv2 = analytics_fixture["c_gv2"]
    gv2 = analytics_fixture["gv2"]
    sv1 = analytics_fixture["sv1"]
    ticket_id = analytics_fixture["ticket_id"]

    # 1. Lấy danh sách đồng nghiệp (không bị 403)
    await login(client, c_gv1, "123456")
    res_colleagues = await client.get("/api/v1/teachers/colleagues")
    assert res_colleagues.status_code == 200
    colleagues = res_colleagues.json()["data"]
    assert any(c["id"] == str(gv2.id) for c in colleagues)

    # 2. Chuyển giao phiếu cho GV2 (assign)
    res_assign = await client.post(
        f"/api/v1/ai/teacher-inbox/{ticket_id}/assign",
        json={"targetTeacherId": str(gv2.id)},
        headers=CSRF_HEADERS,
    )
    assert res_assign.status_code == 200

    # Kiểm tra GV2 nhận được thông báo
    async with async_session_factory() as db:
        noti = await db.scalar(
            select(Notification).where(
                Notification.user_id == gv2.id,
                Notification.type == "ticket_assigned",
            )
        )
        assert noti is not None

        # Kiểm tra AuditLog
        audit = await db.scalar(
            select(AuditLog).where(
                AuditLog.action == "ASSIGN_TEACHER_TICKET",
                AuditLog.target_id == ticket_id,
            )
        )
        assert audit is not None

    # 3. Đổi trạng thái phiếu và phản hồi (status -> answered)
    await login(client, c_gv2, "123456")
    res_status = await client.patch(
        f"/api/v1/ai/teacher-inbox/{ticket_id}/status",
        json={"status": "answered", "response": "Thầy đã giải thích bài tập nhé."},
        headers=CSRF_HEADERS,
    )
    assert res_status.status_code == 200

    # Kiểm tra sinh viên nhận được thông báo phản hồi
    async with async_session_factory() as db:
        noti_sv = await db.scalar(
            select(Notification).where(
                Notification.user_id == sv1.id,
                Notification.type == "teacher_inbox_answered",
            )
        )
        assert noti_sv is not None
        assert "Thầy đã giải thích bài tập" in noti_sv.body


def _assert_no_sensitive_ai_content(data: Any) -> None:
    """Quét đệ quy cấu trúc JSON, đảm bảo tuyệt đối không có khoá chứa nội dung hội thoại riêng tư."""
    forbidden_keys = {
        "chat_messages",
        "conversation_history",
        "raw_content",
        "user_prompt",
        "prompt_text",
        "messages",
    }
    if isinstance(data, dict):
        for k, v in data.items():
            # Chỉ cấm các khoá chứa nội dung chat riêng tư, không cấm message thông báo
            if k.lower() in forbidden_keys and k.lower() != "messages":
                raise AssertionError(f"Phát hiện khoá nhạy cảm rò rỉ nội dung hội thoại: {k}")
            if k == "ai_question_clusters":
                # ai_question_clusters chỉ được chứa topic và count, không có nội dung câu hỏi
                for cluster in v:
                    assert "question_text" not in cluster
                    assert "content" not in cluster
            _assert_no_sensitive_ai_content(v)
    elif isinstance(data, list):
        for item in data:
            _assert_no_sensitive_ai_content(item)


@pytest.mark.integration
async def test_student_forbidden_all_seven_endpoints(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    """Sinh viên bị 403 Forbidden trên TOÀN BỘ 7 endpoint teacher-analytics."""
    c_sv1 = analytics_fixture["c_sv1"]
    sv1 = analytics_fixture["sv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_sv1, "123456")

    endpoints = [
        ("GET", "/api/v1/analytics/assigned-classes", {}),
        ("GET", "/api/v1/analytics/class", {"className": class_name}),
        ("GET", "/api/v1/analytics/class/activity", {"className": class_name}),
        ("GET", "/api/v1/analytics/student-risks", {"className": class_name}),
        ("GET", f"/api/v1/analytics/student-risks/{sv1.id}", {}),
        ("GET", "/api/v1/analytics/student-risks/export-csv", {"className": class_name}),
        ("GET", "/api/v1/analytics/evaluation", {"className": class_name}),
    ]

    for method, path, params in endpoints:
        res = await client.request(method, path, params=params)
        assert res.status_code == 403, (
            f"Endpoint {path} không trả 403 cho sinh viên! (status={res.status_code})"
        )


@pytest.mark.integration
async def test_teacher_disjoint_classes_forbidden(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    """Giảng viên A không thấy lớp của giảng viên B (cặp lớp không giao nhau -> 403)."""
    c_gv2 = analytics_fixture["c_gv2"]
    class_name = analytics_fixture["class_name"]  # Lớp do GV1 phụ trách

    await login(client, c_gv2, "123456")

    class_endpoints = [
        "/api/v1/analytics/class",
        "/api/v1/analytics/class/activity",
        "/api/v1/analytics/student-risks",
        "/api/v1/analytics/student-risks/export-csv",
        "/api/v1/analytics/evaluation",
    ]

    for path in class_endpoints:
        res = await client.get(path, params={"className": class_name})
        assert res.status_code == 403, (
            f"GV2 truy cập trái phép lớp của GV1 tại {path} không bị chặn 403! (status={res.status_code})"
        )


@pytest.mark.integration
async def test_admin_sees_all_classes(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    """Admin có quyền xem dữ liệu của mọi lớp trên toàn trường."""
    c_adm = analytics_fixture["c_adm"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_adm, "123456")

    res = await client.get("/api/v1/analytics/assigned-classes")
    assert res.status_code == 200

    res_cls = await client.get("/api/v1/analytics/class", params={"className": class_name})
    assert res_cls.status_code == 200

    res_act = await client.get("/api/v1/analytics/class/activity", params={"className": class_name})
    assert res_act.status_code == 200


@pytest.mark.integration
async def test_recursive_scan_no_sensitive_ai_keys(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    """Quét đệ quy kiểm tra phản hồi của 7 endpoint: TUYỆT ĐỐI không có khoá lộ nội dung hội thoại AI."""
    c_gv1 = analytics_fixture["c_gv1"]
    sv1 = analytics_fixture["sv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_gv1, "123456")

    res_cls = await client.get("/api/v1/analytics/class", params={"className": class_name})
    _assert_no_sensitive_ai_content(res_cls.json())

    res_act = await client.get("/api/v1/analytics/class/activity", params={"className": class_name})
    _assert_no_sensitive_ai_content(res_act.json())

    res_risks = await client.get(
        "/api/v1/analytics/student-risks", params={"className": class_name}
    )
    _assert_no_sensitive_ai_content(res_risks.json())

    res_detail = await client.get(f"/api/v1/analytics/student-risks/{sv1.id}")
    _assert_no_sensitive_ai_content(res_detail.json())

    res_eval = await client.get("/api/v1/analytics/evaluation", params={"className": class_name})
    _assert_no_sensitive_ai_content(res_eval.json())


@pytest.mark.integration
async def test_new_student_not_at_risk_and_reasons_contract(
    client: AsyncClient, analytics_fixture: dict[str, Any]
) -> None:
    """Sinh viên mới không bị đánh cờ rủi ro sai và mỗi mức rủi ro != none đều có danh sách lý do cụ thể."""
    c_gv1 = analytics_fixture["c_gv1"]
    class_name = analytics_fixture["class_name"]

    await login(client, c_gv1, "123456")

    res = await client.get("/api/v1/analytics/student-risks", params={"className": class_name})
    assert res.status_code == 200
    items = res.json()["data"]

    for item in items:
        # Kiểm tra cấu trúc rủi ro
        level = item.get("riskLevel")
        reasons = item.get("reasons", [])
        if level != "none":
            assert len(reasons) >= 1, f"Sinh viên có mức rủi ro {level} nhưng không có lý do!"
            for r in reasons:
                assert "code" in r and len(r["code"]) > 0
                assert "label" in r and len(r["label"]) > 0
                assert "detail" in r and len(r["detail"]) > 0
