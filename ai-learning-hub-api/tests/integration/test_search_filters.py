"""CUR-12b B5: Integration tests for accent-insensitive search, combined filters, pagination & SQLi safety."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_code_and_web_search_filters_unaccent_and_sqli_safe(client: AsyncClient) -> None:
    """Verify /code/problems, /documents, /essays, /forum/questions, /groups, /notes, /search, /admin/users, /courses."""
    await create_user("2600921", "student", full_name="Nguyễn Văn Tuổi", password="Password123!")
    await create_user("GV00921", "teacher", full_name="Trần Thị Giảng Viên", password="Password123!")
    await create_user("AD00921", "admin", full_name="Quản Trị Viên", password="Password123!")

    # Teacher creates a code problem with Vietnamese title & tags
    await login(client, "GV00921", "Password123!")
    slug_star = f"kid-loop-star-{uuid.uuid4().hex[:6]}"
    r_cp = await client.post(
        "/api/v1/code/problems",
        headers=CSRF_HEADERS,
        json={
            "title": "Vẽ dải ngân hà ngôi sao tuổi thơ",
            "slug": slug_star,
            "description": "In ra n ký tự ngôi sao cho vòng lặp cơ bản",
            "difficulty": "easy",
            "language": "python",
            "tags": ["vòng-lặp", "ngôi-sao"],
            "solutionCode": "print('*' * int(input()))",
            "testCases": [
                {"input": "3", "expectedOutput": "***", "isHidden": False},
                {"input": "5", "expectedOutput": "*****", "isHidden": True},
            ],
        },
    )
    assert r_cp.status_code in (200, 201), r_cp.text

    # Student logs in and tests /code/problems
    await login(client, "2600921", "Password123!")

    # 1. Accented & unaccented & 'tuoi' -> 'tuổi'
    for q in ["ngôi sao", "ngoi sao", "tuoi", "vong lap"]:
        r = await client.get(f"/api/v1/code/problems?search={q}&difficulty=all&language=all&status=all")
        assert r.status_code == 200
        slugs = [x["slug"] for x in r.json()["data"]]
        assert slug_star in slugs, f"Expected {slug_star} for query={q!r}, got {slugs}"

    # 2. Combined difficulty filter
    r_hard = await client.get("/api/v1/code/problems?search=ngoi sao&difficulty=hard")
    assert r_hard.status_code == 200
    assert slug_star not in [x["slug"] for x in r_hard.json()["data"]]

    # 3. Empty / SQL injection safety
    for bad_q in ["xyznotfound999", "'; DROP TABLE code_problems; --", "%_\\'"]:
        r_bad = await client.get("/api/v1/code/problems", params={"search": bad_q})
        assert r_bad.status_code == 200
        assert r_bad.json()["data"] == []

    # 4. /documents accepts `search` alias + `sortBy` + `sortDir` + pagination
    r_docs = await client.get("/api/v1/documents", params={"search": "co so", "sortBy": "recent", "sortDir": "desc", "page": 1, "pageSize": 10})
    assert r_docs.status_code == 200
    assert "items" in r_docs.json()["data"]

    # 5. /essays accepts `search` + `courseId=all` + `status=all` + `sortBy=title`
    r_ess = await client.get("/api/v1/essays", params={"search": "bao cao", "courseId": "all", "status": "all", "sortBy": "title"})
    assert r_ess.status_code == 200

    # 6. /forum/questions accepts unaccented search
    r_for = await client.get("/api/v1/forum/questions", params={"search": "vong lap", "courseId": "all", "tab": "all"})
    assert r_for.status_code == 200

    # 7. /groups accepts unaccented search + level=all
    r_grp = await client.get("/api/v1/groups", params={"search": "nhom", "level": "all"})
    assert r_grp.status_code == 200

    # 8. /notes + /study/bookmarks + /search + /courses
    assert (await client.get("/api/v1/notes", params={"search": "ghi chu"})).status_code == 200
    assert (await client.get("/api/v1/study/bookmarks", params={"search": "video", "courseId": "all"})).status_code == 200
    assert (await client.get("/api/v1/search", params={"q": "vong lap"})).status_code == 200
    assert (await client.get("/api/v1/courses", params={"search": "nhap mon"})).status_code == 200

    # 9. Admin /admin/users unaccented search finds "Nguyễn Văn Tuổi" via "tuoi"
    await login(client, "AD00921", "Password123!")
    r_usr = await client.get("/api/v1/admin/users", params={"search": "tuoi", "role": "all", "status": "all"})
    assert r_usr.status_code == 200
    assert any(u["code"] == "2600921" for u in r_usr.json()["data"])
