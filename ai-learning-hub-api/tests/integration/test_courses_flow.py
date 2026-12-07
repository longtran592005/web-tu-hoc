"""Test tích hợp module học phần (courses — 9 endpoints + admin courses)."""

import pytest
from httpx import AsyncClient

from app.core.db import SessionLocal
from app.models import Concept, Course, Enrollment, Major, Semester
from tests.integration.helpers import CSRF_HEADERS, create_user, login


async def seed_course_data(student_id: str) -> str:
    """Tạo Major, Semester, Course, Enrollment trực tiếp trong DB."""
    async with SessionLocal() as db:
        major = Major(id="maj_cntt", code="CNTT", name="Công nghệ thông tin")
        semester = Semester(code="2026.1", name="Học kỳ 1 năm 2026", is_current=True)
        db.add_all([major, semester])
        await db.flush()

        course = Course(
            id="crs_dsa",
            code="IT2001",
            name="Cấu trúc dữ liệu và giải thuật",
            credits=3,
            major_id="maj_cntt",
            semester_id=str(semester.id),
            document_count=12,
        )
        db.add(course)
        await db.flush()

        concept1 = Concept(
            id="cpt_1",
            course_id="crs_dsa",
            code="LINKED_LIST",
            name="Danh sách liên kết",
            order_index=1,
        )
        concept2 = Concept(
            id="cpt_2",
            course_id="crs_dsa",
            code="TREE",
            name="Cây nhị phân",
            order_index=2,
        )
        db.add_all([concept1, concept2])

        enrollment = Enrollment(user_id=student_id, course_id="crs_dsa")
        db.add(enrollment)
        await db.commit()
        return course.id


@pytest.mark.integration
async def test_courses_list_and_detail(client: AsyncClient) -> None:
    """Kiểm tra GET /courses và GET /courses/{id}."""
    uid = await create_user("2300273", "student")
    cid = await seed_course_data(uid)
    await login(client, "2300273")

    resp = await client.get("/api/v1/courses")
    assert resp.status_code == 200
    courses = resp.json()["data"]
    assert len(courses) >= 1
    assert any(c["id"] == cid for c in courses)

    resp_detail = await client.get(f"/api/v1/courses/{cid}")
    assert resp_detail.status_code == 200
    data = resp_detail.json()["data"]
    assert data["code"] == "IT2001"
    assert data["name"] == "Cấu trúc dữ liệu và giải thuật"
    assert data["credits"] == 3


@pytest.mark.integration
async def test_courses_enrolled_and_progress(client: AsyncClient) -> None:
    """Kiểm tra GET /courses/enrolled/me, progress/me và {id}/progress."""
    uid = await create_user("2300273", "student")
    cid = await seed_course_data(uid)
    await login(client, "2300273")

    enrolled = await client.get("/api/v1/courses/enrolled/me")
    assert enrolled.status_code == 200
    enrolled_data = enrolled.json()["data"]
    assert len(enrolled_data) == 1
    assert enrolled_data[0]["courseId"] == cid

    progress_me = await client.get("/api/v1/courses/progress/me")
    assert progress_me.status_code == 200
    assert isinstance(progress_me.json()["data"], list)

    course_prog = await client.get(f"/api/v1/courses/{cid}/progress")
    assert course_prog.status_code == 200
    assert course_prog.json()["data"][0]["courseId"] == cid


@pytest.mark.integration
async def test_courses_chapters(client: AsyncClient) -> None:
    """Kiểm tra GET /courses/{id}/chapters."""
    uid = await create_user("2300273", "student")
    cid = await seed_course_data(uid)
    await login(client, "2300273")

    chapters = await client.get(f"/api/v1/courses/{cid}/chapters")
    assert chapters.status_code == 200
    data = chapters.json()["data"]
    assert isinstance(data, list)


@pytest.mark.integration
async def test_majors_and_semesters(client: AsyncClient) -> None:
    """Kiểm tra GET /majors, /semesters, /semesters/current."""
    uid = await create_user("2300273", "student")
    await seed_course_data(uid)
    await login(client, "2300273")

    majors = await client.get("/api/v1/majors")
    assert majors.status_code == 200
    assert any(m["id"] == "maj_cntt" for m in majors.json()["data"])

    semesters = await client.get("/api/v1/semesters")
    assert semesters.status_code == 200
    assert any(s["code"] == "2026.1" for s in semesters.json()["data"])

    current = await client.get("/api/v1/semesters/current")
    assert current.status_code == 200
    assert current.json()["data"]["code"] == "2026.1"


@pytest.mark.integration
async def test_admin_courses_delete_conflict(client: AsyncClient) -> None:
    """Admin xóa course còn liên kết enrollment -> 409 CONFLICT."""
    uid = await create_user("2300273", "student")
    cid = await seed_course_data(uid)
    await create_user("AD0001", "admin", email="admin@alh.edu.vn")
    await login(client, "AD0001")

    del_resp = await client.delete(f"/api/v1/admin/courses/{cid}", headers=CSRF_HEADERS)
    assert del_resp.status_code == 409
    assert del_resp.json()["error"]["code"] == "CONFLICT"
