import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import AuditLog, StudySession, User
from app.services.study_time import study_day_start
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_study_heartbeat_is_server_capped_and_idempotent(client: AsyncClient) -> None:
    await create_user("2300888", "student")
    await login(client, "2300888")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "video-a", "courseId": "crs_dsa", "durationSeconds": 600},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]
    first = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "e1",
            "activeSeconds": 600,
            "segments": [[0, 600]],
        },
        headers=CSRF_HEADERS,
    )
    assert first.json()["data"]["countedSeconds"] == 0
    await asyncio.sleep(1)
    second = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "e2",
            "activeSeconds": 600,
            "segments": [[0, 600]],
        },
        headers=CSRF_HEADERS,
    )
    assert 0 <= second.json()["data"]["countedSeconds"] <= 15
    duplicate = await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": session_id, "eventId": "e2", "activeSeconds": 600},
        headers=CSRF_HEADERS,
    )
    assert duplicate.json()["data"]["duplicate"] is True


@pytest.mark.asyncio
async def test_study_cheat_nan_payload_suspicious(client: AsyncClient) -> None:
    """Payload NaN -> countedSeconds = 0, suspicious = True và ghi nhận AuditLog."""
    await create_user("2300885", "student")
    await login(client, "2300885")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "video-nan", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]
    response = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "nan-hb",
            "activeSeconds": "NaN",
        },
        headers=CSRF_HEADERS,
    )
    assert response.status_code == 200
    assert response.json()["data"]["countedSeconds"] == 0
    assert response.json()["data"]["session"]["suspicious"] is True

    # Kiểm tra AuditLog
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2300885"))
        assert user is not None
        log = await db.scalar(
            select(AuditLog).where(
                AuditLog.actor_id == user.id,
                AuditLog.action == "study_suspicious_heartbeat",
            )
        )
        assert log is not None


@pytest.mark.asyncio
async def test_study_cheat_heartbeat_too_old_suspicious(client: AsyncClient) -> None:
    """Heartbeat quá cũ (lệch > 5 phút) -> counted = 0, suspicious = True và có AuditLog."""
    await create_user("2300889", "student")
    await login(client, "2300889")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "video-old", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]
    old_time = (datetime.now(UTC) - timedelta(days=2)).isoformat()
    old_hb = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "old-hb",
            "activeSeconds": 15,
            "clientTimestamp": old_time,
        },
        headers=CSRF_HEADERS,
    )
    assert old_hb.status_code == 200
    assert old_hb.json()["data"]["countedSeconds"] == 0
    assert old_hb.json()["data"]["session"]["suspicious"] is True

    # Kiểm tra AuditLog
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2300889"))
        assert user is not None
        log = await db.scalar(
            select(AuditLog).where(
                AuditLog.actor_id == user.id,
                AuditLog.action == "study_suspicious_heartbeat",
            )
        )
        assert log is not None


@pytest.mark.asyncio
async def test_study_cheat_daily_cap_exceeded_suspicious(client: AsyncClient) -> None:
    """Vượt trần ngày (8h) -> counted bị chặn, suspicious = True và audit=daily_cap."""
    await create_user("2300887", "student")
    await login(client, "2300887")

    now = datetime.now(UTC)
    day_start = study_day_start(now)

    session_id_val = uuid.uuid4()
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2300887"))
        assert user is not None
        db.add(
            StudySession(
                user_id=user.id,
                resource_id="video-full-day",
                course_id="crs_dsa",
                resource_type="video",
                duration_seconds=28800,
                active_seconds=28800,
                started_at=day_start + timedelta(minutes=5),
                ended_at=now - timedelta(minutes=1),
            )
        )
        db.add(
            StudySession(
                id=session_id_val,
                user_id=user.id,
                resource_id="video-overflow",
                duration_seconds=300,
                started_at=now - timedelta(seconds=20),
                last_heartbeat_at=now - timedelta(seconds=15),
            )
        )
        await db.commit()

    # Gửi heartbeat sau khi đã chạm trần 8h -> counted=0, suspicious=True
    hb = await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": str(session_id_val), "eventId": "cap-hb", "activeSeconds": 15},
        headers=CSRF_HEADERS,
    )
    assert hb.status_code == 200
    assert hb.json()["data"]["countedSeconds"] == 0
    assert hb.json()["data"]["session"]["suspicious"] is True

    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2300887"))
        assert user is not None
        log = await db.scalar(
            select(AuditLog).where(
                AuditLog.actor_id == user.id,
                AuditLog.action == "study_suspicious_heartbeat",
            )
        )
        assert log is not None
        assert log.details is not None
        assert log.details.get("reason") == "daily_cap"


@pytest.mark.asyncio
async def test_study_stats_are_private_and_grouped(client: AsyncClient) -> None:
    """Dữ liệu học của A khác 0, và B tuyệt đối không thấy dữ liệu của A."""
    await create_user("2300890", "student")
    await create_user("2300891", "student")

    # Tạo dữ liệu học thực tế > 0 cho người dùng A (2300890)
    async with SessionLocal() as db:
        user_a = await db.scalar(select(User).where(User.student_code == "2300890"))
        assert user_a is not None
        db.add(
            StudySession(
                user_id=user_a.id,
                resource_id="video-c",
                course_id="crs_db",
                resource_type="video",
                duration_seconds=300,
                active_seconds=120,
                started_at=datetime.now(UTC) - timedelta(minutes=10),
                ended_at=datetime.now(UTC),
            )
        )
        await db.commit()

    # User A đăng nhập kiểm tra thống kê của chính mình: totalSeconds = 120 > 0
    await login(client, "2300890")
    stats_a = await client.get("/api/v1/study/stats?range=all", headers=CSRF_HEADERS)
    assert stats_a.status_code == 200
    data_a = stats_a.json()["data"]
    assert data_a["totalSeconds"] == 120
    assert data_a["byCourse"].get("crs_db") == 120
    assert set(data_a) >= {"totalSeconds", "byCourse", "byResourceType", "byDay"}

    # User B đăng nhập: thống kê của B phải hoàn toàn riêng tư và bằng 0
    await login(client, "2300891")
    stats_b = await client.get("/api/v1/study/stats?range=all", headers=CSRF_HEADERS)
    assert stats_b.status_code == 200
    data_b = stats_b.json()["data"]
    assert data_b["totalSeconds"] == 0
    assert data_b["byCourse"] == {}


@pytest.mark.asyncio
async def test_study_stats_totals_match_course_type_and_utc_plus_seven_day_buckets(
    client: AsyncClient,
) -> None:
    """Ngày, môn và loại đều cộng đúng cùng tập dữ liệu server."""
    await create_user("2300892", "student")
    await login(client, "2300892")
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2300892"))
        assert user is not None
        db.add_all(
            [
                StudySession(
                    user_id=user.id,
                    resource_id="stats-video",
                    course_id="crs_dsa",
                    resource_type="video",
                    duration_seconds=100,
                    active_seconds=40,
                    started_at=datetime(2026, 11, 2, 16, 59, tzinfo=UTC),
                ),
                StudySession(
                    user_id=user.id,
                    resource_id="stats-pdf",
                    course_id="crs_db",
                    resource_type="pdf",
                    duration_seconds=100,
                    active_seconds=20,
                    started_at=datetime(2026, 11, 2, 17, 1, tzinfo=UTC),
                ),
            ]
        )
        await db.commit()
    response = await client.get("/api/v1/study/stats?range=all", headers=CSRF_HEADERS)
    data = response.json()["data"]
    assert data["totalSeconds"] == 60
    assert sum(data["byCourse"].values()) == data["totalSeconds"]
    assert sum(data["byResourceType"].values()) == data["totalSeconds"]
    assert sum(data["byDay"].values()) == data["totalSeconds"]
    assert data["byDay"] == {"2026-11-02": 40, "2026-11-03": 20}


@pytest.mark.asyncio
async def test_study_send_beacon_write_requires_csrf_header(client: AsyncClient) -> None:
    """sendBeacon không được phép bỏ qua CSRF của cookie-based POST."""
    await create_user("2300893", "student")
    await login(client, "2300893")
    response = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "beacon-video", "durationSeconds": 60},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_TOKEN_MISSING"


@pytest.mark.asyncio
async def test_study_heartbeat_positive_control_counts_exact_seconds(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Đối chứng dương: 2 heartbeat cách nhau đúng 15 giây thật -> server cộng đúng 15s."""
    await create_user("2300894", "student")
    await login(client, "2300894")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "pos-video", "courseId": "crs_dsa", "durationSeconds": 600},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]
    t0 = datetime(2026, 11, 5, 10, 0, 0, tzinfo=UTC)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t0)
    hb1 = await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": session_id, "eventId": "pos-1", "activeSeconds": 0, "segments": []},
        headers=CSRF_HEADERS,
    )
    assert hb1.json()["data"]["countedSeconds"] == 0

    t1 = t0 + timedelta(seconds=15)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t1)
    hb2 = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "pos-2",
            "activeSeconds": 15,
            "segments": [[0, 15]],
        },
        headers=CSRF_HEADERS,
    )
    data = hb2.json()["data"]
    assert data["countedSeconds"] == 15
    assert data["session"]["coveredSeconds"] == 15
    assert data["session"]["durationSeconds"] == 600


@pytest.mark.asyncio
async def test_study_cheat_fast_forward_coverage_capped(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Tua nhanh: đoạn đã xem bị chặn theo giây được tính * speed_factor (2x)."""
    await create_user("2300895", "student")
    await login(client, "2300895")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "ff-video", "durationSeconds": 600},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]
    t0 = datetime(2026, 11, 5, 10, 0, 0, tzinfo=UTC)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t0)
    # Lần 1: counted = 0 -> dù gửi segments=[[0, 600]], coveredSeconds vẫn là 0
    hb1 = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "ff-1",
            "activeSeconds": 600,
            "segments": [[0, 600]],
        },
        headers=CSRF_HEADERS,
    )
    assert hb1.json()["data"]["countedSeconds"] == 0
    assert hb1.json()["data"]["session"]["coveredSeconds"] == 0

    # Lần 2: sau 5s, activeSeconds=5, segments=[[0, 600]]
    t1 = t0 + timedelta(seconds=5)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t1)
    hb2 = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "ff-2",
            "activeSeconds": 5,
            "segments": [[0, 600]],
        },
        headers=CSRF_HEADERS,
    )
    assert hb2.json()["data"]["countedSeconds"] == 5
    # Tăng tối đa 5 * 2.0 = 10 giây
    assert hb2.json()["data"]["session"]["coveredSeconds"] <= 10


@pytest.mark.asyncio
async def test_study_cheat_negative_payload_coverage_zero(client: AsyncClient) -> None:
    """Payload âm / ngoài biên -> counted = 0, coveredSeconds = 0."""
    await create_user("2300896", "student")
    await login(client, "2300896")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "neg-video", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]
    hb = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "neg-1",
            "activeSeconds": -30,
            "segments": [[-10, 500]],
        },
        headers=CSRF_HEADERS,
    )
    assert hb.json()["data"]["countedSeconds"] == 0
    assert hb.json()["data"]["session"]["coveredSeconds"] == 0
    assert hb.json()["data"]["session"]["suspicious"] is True


@pytest.mark.asyncio
async def test_study_cheat_two_tabs_locked_with_423(client: AsyncClient) -> None:
    """Khóa phiên theo (user, resource): tab thứ 2 bị từ chối 423 SESSION_LOCKED."""
    await create_user("2300897", "student")
    await login(client, "2300897")
    s1 = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "lock-video", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    assert s1.status_code == 200
    s1_id = s1.json()["data"]["id"]

    # Tab 2 mở cùng tài nguyên trong khi tab 1 đang hoạt động
    s2 = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "lock-video", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    assert s2.status_code == 423
    assert s2.json()["error"]["code"] == "SESSION_LOCKED"

    # Tab 1 kết thúc phiên
    ended = await client.post(f"/api/v1/study/sessions/{s1_id}/end", headers=CSRF_HEADERS)
    assert ended.status_code == 200

    # Tab 2 mở lại -> thành công
    s2_again = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "lock-video", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    assert s2_again.status_code == 200


@pytest.mark.asyncio
async def test_study_cheat_parallel_learning_rate_capped(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Học song song: tổng giây đếm trên toàn hệ thống không vượt thời gian thực."""
    await create_user("2300898", "student")
    await login(client, "2300898")
    s1 = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "par-video-1", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    s2 = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "par-video-2", "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    s1_id, s2_id = s1.json()["data"]["id"], s2.json()["data"]["id"]
    t0 = datetime(2026, 11, 5, 10, 0, 0, tzinfo=UTC)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t0)

    # Init cả 2 phiên
    await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": s1_id, "eventId": "init-1", "activeSeconds": 0},
        headers=CSRF_HEADERS,
    )
    await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": s2_id, "eventId": "init-2", "activeSeconds": 0},
        headers=CSRF_HEADERS,
    )

    # Sau 6 giây thực: gửi hb cho s1 nhận 6s (> 0)
    t1 = t0 + timedelta(seconds=6)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t1)
    hb1 = await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": s1_id, "eventId": "hb-1", "activeSeconds": 6},
        headers=CSRF_HEADERS,
    )
    c1 = hb1.json()["data"]["countedSeconds"]
    assert c1 == 6

    # Thêm 4 giây thực (tổng 10s kể từ t0): gửi hb cho s2 khai 10s nhưng chỉ nhận 4s (> 0)
    t2 = t0 + timedelta(seconds=10)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t2)
    hb2 = await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": s2_id, "eventId": "hb-2", "activeSeconds": 10},
        headers=CSRF_HEADERS,
    )
    c2 = hb2.json()["data"]["countedSeconds"]
    assert c2 == 4
    # Khẳng định cả hai tài nguyên đều có giây được tính > 0 và tổng không vượt 10s thực tế
    assert c1 > 0 and c2 > 0
    assert c1 + c2 <= 10


@pytest.mark.asyncio
async def test_study_completion_threshold_config_and_check(client: AsyncClient) -> None:
    """Ngưỡng hoàn thành theo cấu hình (mặc định 0.8 / 80%)."""
    await create_user("2300899", "student")
    await login(client, "2300899")
    started = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": "comp-video", "durationSeconds": 100},
        headers=CSRF_HEADERS,
    )
    session_id = started.json()["data"]["id"]

    # Đưa coveredSeconds lên 79 qua DB trực tiếp
    async with SessionLocal() as db:
        session_row = await db.scalar(
            select(StudySession).where(StudySession.id == uuid.UUID(session_id))
        )
        assert session_row is not None
        session_row.covered_seconds = 79
        await db.commit()

    # Thử complete khi mới đạt 79% < 80%
    fail = await client.post("/api/v1/study/complete/comp-video", headers=CSRF_HEADERS)
    assert fail.status_code == 409
    assert fail.json()["error"]["code"] == "INSUFFICIENT_COVERAGE"

    # Nâng lên 80%
    async with SessionLocal() as db:
        session_row = await db.scalar(
            select(StudySession).where(StudySession.id == uuid.UUID(session_id))
        )
        assert session_row is not None
        session_row.covered_seconds = 80
        await db.commit()

    ok = await client.post("/api/v1/study/complete/comp-video", headers=CSRF_HEADERS)
    assert ok.status_code == 200
    assert ok.json()["data"]["completed"] is True
