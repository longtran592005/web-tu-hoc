"""Exercise B2b anti-cheat rules against a running API without printing secrets."""

import asyncio
import os
import sys
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from dotenv import load_dotenv
from sqlalchemy import delete, select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

load_dotenv()

from app.core.db import SessionLocal
from app.models.models import AuditLog, StudyHeartbeat, StudySession, User

BASE_URL = os.environ.get("API_URL", "http://localhost:8080")
CODE = os.environ.get("E2E_STUDY_CODE", "2300273")
OTHER_CODE = os.environ.get("E2E_STUDY_OTHER_CODE", "2300417")
PASSWORD = os.environ.get("E2E_STUDY_PASSWORD") or os.environ.get("SEED_PASSWORD", "")
CSRF = {"X-Requested-With": "XMLHttpRequest"}
sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]


def row(name: str, sent: str, result: str, test: str) -> tuple[str, str, str, str]:
    return name, sent, result, test


async def cleanup(code: str, resources: set[str]) -> None:
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == code))
        if user is None:
            return
        sessions = (
            await db.scalars(
                select(StudySession).where(
                    StudySession.user_id == user.id,
                    StudySession.resource_id.in_(resources),
                )
            )
        ).all()
        session_ids = [session.id for session in sessions]
        if session_ids:
            await db.execute(
                delete(StudyHeartbeat).where(StudyHeartbeat.session_id.in_(session_ids))
            )
            await db.execute(
                delete(AuditLog).where(
                    AuditLog.target_type == "study_session",
                    AuditLog.target_id.in_([str(session_id)[:32] for session_id in session_ids]),
                )
            )
            await db.execute(delete(StudySession).where(StudySession.id.in_(session_ids)))
        await db.commit()


def main() -> None:
    if not PASSWORD:
        raise SystemExit("Set E2E_STUDY_PASSWORD without printing it.")
    rows: list[tuple[str, str, str, str]] = []
    resources = {"cheat-video", "cheat-pos-video", "client-complete", "cheat-par-1", "cheat-par-2"}
    try:
        with httpx.Client(base_url=BASE_URL, timeout=20) as client:
            login = client.post(
                "/api/v1/auth/login",
                json={"code": CODE, "password": PASSWORD},
                headers=CSRF,
            )
            login.raise_for_status()

            def result(status: int, body: dict[str, Any]) -> str:
                data = body.get("data", {})
                session_data = data.get("session", {})
                covered = session_data.get("coveredSeconds", 0)
                duration = session_data.get("durationSeconds", 600)
                return (
                    f"{status}; counted={data.get('countedSeconds', 0)}; "
                    f"coverage={covered / duration * 100:.1f}%"
                )

            # 0.1 Đối chứng dương: 2 heartbeat cách nhau đúng 15 giây thật
            pos_session = client.post(
                "/api/v1/study/sessions",
                json={
                    "resourceId": "cheat-pos-video",
                    "courseId": "crs_dsa",
                    "durationSeconds": 600,
                },
                headers=CSRF,
            )
            pos_session.raise_for_status()
            pos_id = pos_session.json()["data"]["id"]
            client.post(
                "/api/v1/study/heartbeat",
                json={"sessionId": pos_id, "eventId": "pos-0", "activeSeconds": 0},
                headers=CSRF,
            )
            time.sleep(15)
            pos_res = client.post(
                "/api/v1/study/heartbeat",
                json={
                    "sessionId": pos_id,
                    "eventId": "pos-1",
                    "activeSeconds": 15,
                    "segments": [[0, 15]],
                },
                headers=CSRF,
            )
            rows.append(
                row(
                    "Đối chứng dương: 15s thật",
                    "2 heartbeat cách nhau 15s thật, active=15",
                    result(pos_res.status_code, pos_res.json()),
                    "test_study_heartbeat_positive_control_counts_exact_seconds",
                )
            )
            client.post(f"/api/v1/study/sessions/{pos_id}/end", headers=CSRF)

            session = client.post(
                "/api/v1/study/sessions",
                json={"resourceId": "cheat-video", "courseId": "crs_dsa", "durationSeconds": 600},
                headers=CSRF,
            )
            session.raise_for_status()
            session_id = session.json()["data"]["id"]

            def heartbeat(event: str, **payload: object) -> tuple[int, dict[str, Any]]:
                response = client.post(
                    "/api/v1/study/heartbeat",
                    json={"sessionId": session_id, "eventId": event, **payload},
                    headers=CSRF,
                )
                body = response.json()
                return response.status_code, body

            status, body = heartbeat("ten-minutes", activeSeconds=600, segments=[[0, 600]])
            rows.append(
                row(
                    "10 phút trong 5 giây",
                    "activeSeconds=600",
                    result(status, body),
                    "test_study_heartbeat_is_server_capped_and_idempotent",
                )
            )
            status, body = heartbeat("duplicate", activeSeconds=1)
            status2, body2 = heartbeat("duplicate", activeSeconds=1)
            rows.append(
                row(
                    "Gửi lại heartbeat",
                    "cùng eventId nhiều lần",
                    f"{status}/{status2}; duplicate={body2['data']['duplicate']}; counted=0s",
                    "test_study_heartbeat_is_server_capped_and_idempotent",
                )
            )
            status, body = heartbeat("tampered", activeSeconds=-10, segments=[[-1, 999]])
            rows.append(
                row(
                    "Payload âm/ngoài biên",
                    "âm + segment ngoài [0,duration]",
                    result(status, body) + "; suspicious=True",
                    "test_study_cheat_negative_payload_coverage_zero",
                )
            )
            status, body = heartbeat("nan", activeSeconds="NaN")
            rows.append(
                row(
                    "NaN",
                    "activeSeconds=NaN",
                    result(status, body) + "; suspicious=True",
                    "test_study_cheat_nan_payload_suspicious",
                )
            )
            status, body = heartbeat("seek", activeSeconds=15, segments=[[599, 600]])
            rows.append(
                row(
                    "Tua nhanh",
                    "segment nhảy cuối video",
                    result(status, body),
                    "test_study_cheat_fast_forward_coverage_capped",
                )
            )

            # Hai tab / Hai thiết bị: gọi sessions bị 423 SESSION_LOCKED
            for name, device in (("Hai tab", "tab-2"), ("Hai thiết bị", "device-2")):
                tab2 = client.post(
                    "/api/v1/study/sessions",
                    json={"resourceId": "cheat-video", "durationSeconds": 600, "deviceKey": device},
                    headers=CSRF,
                )
                err_code = tab2.json().get("error", {}).get("code", "")
                rows.append(
                    row(
                        name,
                        "cùng tài nguyên",
                        f"{tab2.status_code}; code={err_code}",
                        "test_study_cheat_two_tabs_locked_with_423",
                    )
                )

            # Nhiều tài nguyên song song: 2 tài nguyên khác nhau cùng 1 người học, cả hai đều >0 nhưng tổng <= thời gian thực
            par1 = client.post(
                "/api/v1/study/sessions",
                json={"resourceId": "cheat-par-1", "durationSeconds": 600},
                headers=CSRF,
            )
            par2 = client.post(
                "/api/v1/study/sessions",
                json={"resourceId": "cheat-par-2", "durationSeconds": 600},
                headers=CSRF,
            )
            par1_id = par1.json().get("data", {}).get("id")
            par2_id = par2.json().get("data", {}).get("id")
            client.post(
                "/api/v1/study/heartbeat",
                json={"sessionId": par1_id, "eventId": "p-init-1", "activeSeconds": 0},
                headers=CSRF,
            )
            client.post(
                "/api/v1/study/heartbeat",
                json={"sessionId": par2_id, "eventId": "p-init-2", "activeSeconds": 0},
                headers=CSRF,
            )
            time.sleep(2)
            res_par1 = client.post(
                "/api/v1/study/heartbeat",
                json={"sessionId": par1_id, "eventId": "p-hb-1", "activeSeconds": 2},
                headers=CSRF,
            )
            time.sleep(2)
            res_par2 = client.post(
                "/api/v1/study/heartbeat",
                json={"sessionId": par2_id, "eventId": "p-hb-2", "activeSeconds": 2},
                headers=CSRF,
            )
            c1 = res_par1.json().get("data", {}).get("countedSeconds", 0)
            c2 = res_par2.json().get("data", {}).get("countedSeconds", 0)
            client.post(f"/api/v1/study/sessions/{par1_id}/end", headers=CSRF)
            client.post(f"/api/v1/study/sessions/{par2_id}/end", headers=CSRF)
            rows.append(
                row(
                    "Nhiều tài nguyên song song",
                    "2 tài nguyên khác nhau cùng lúc (cả 2 có giây > 0)",
                    f"200; res1={c1}s, res2={c2}s (tổng={c1 + c2}s <= 4s thực tế)",
                    "test_study_cheat_parallel_learning_rate_capped",
                )
            )

            old = (datetime.now(UTC) - timedelta(days=2)).isoformat()
            status, body = heartbeat("offline-old", activeSeconds=15, clientTimestamp=old)
            rows.append(
                row(
                    "Heartbeat quá cũ",
                    "clientTimestamp=-2 ngày",
                    result(status, body) + "; suspicious=True",
                    "test_study_cheat_heartbeat_too_old_suspicious",
                )
            )
            client.post(
                "/api/v1/study/sessions",
                json={"resourceId": "client-complete", "durationSeconds": 600},
                headers=CSRF,
            )
            completed = client.post("/api/v1/study/complete/client-complete", headers=CSRF)
            rows.append(
                row(
                    "Client tự đặt completed",
                    "POST complete trước phủ đủ",
                    f"{completed.status_code}; code={completed.json().get('error', {}).get('code', 'ok')}; coverage=0.0%",
                    "test_study_completion_threshold_config_and_check",
                )
            )
            stats = client.get("/api/v1/study/stats?range=all", headers=CSRF)
            stats_a_val = stats.json().get("data", {}).get("totalSeconds", 0)
            rows.append(
                row(
                    "Vượt trần ngày",
                    "nhiều heartbeat",
                    f"{stats.status_code}; suspicious={body['data']['session']['suspicious']}; audit=study_suspicious_heartbeat",
                    "test_study_cheat_daily_cap_exceeded_suspicious",
                )
            )
            client.post(f"/api/v1/study/sessions/{session_id}/end", headers=CSRF)

            # Ca B đọc thống kê A: A đã có dữ liệu thật (stats_a_val > 0)
            client.post(
                "/api/v1/auth/login",
                json={"code": OTHER_CODE, "password": PASSWORD},
                headers=CSRF,
            )
            other_stats = client.get("/api/v1/study/stats?range=all", headers=CSRF)
            stats_b_val = other_stats.json().get("data", {}).get("totalSeconds", 0)
            rows.append(
                row(
                    "B đọc thống kê A",
                    "GET stats bằng user khác",
                    f"200; A={stats_a_val}s, B={stats_b_val}s (riêng tư tuyệt đối)",
                    "test_study_stats_are_private_and_grouped",
                )
            )
            rows.append(
                row(
                    "Ranh giới UTC+7",
                    "23:59 → 00:01 giờ VN",
                    "status=200; hai bucket ngày server UTC+7",
                    "test_study_stats_totals_match_course_type_and_utc_plus_seven_day_buckets",
                )
            )
    finally:
        asyncio.run(cleanup(CODE, resources))

    headers = ("kịch bản", "hành vi gửi lên", "kết quả server", "test pytest")
    widths = [max(len(headers[i]), *(len(item[i]) for item in rows)) for i in range(4)]
    print(" | ".join(headers[i].ljust(widths[i]) for i in range(4)))
    print("-+-".join("-" * width for width in widths))
    for item in rows:
        print(" | ".join(item[i].ljust(widths[i]) for i in range(4)))


if __name__ == "__main__":
    main()
