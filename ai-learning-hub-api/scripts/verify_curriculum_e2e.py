import asyncio
import sys
from sqlalchemy import text
from app.core.db import SessionLocal
from tests.integration.helpers import login, CSRF_HEADERS
import httpx

async def main():
    print("=== STARTING CURRICULUM-1 E2E VERIFICATION ===")
    
    # 1. Verify DB Counts
    async with SessionLocal() as session:
        counts = {}
        for table in [
            "curriculum_tracks",
            "curriculum_modules",
            "curriculum_track_modules",
            "curriculum_module_weeks",
            "curriculum_week_items",
            "curriculum_content_sources",
            "curriculum_user_enrollments"
        ]:
            res = await session.execute(text(f"SELECT COUNT(*) FROM {table}"))
            counts[table] = res.scalar()
        
        print("\n--- DATABASE COUNTS ---")
        for table, cnt in counts.items():
            print(f"{table}: {cnt}")
            
        assert counts["curriculum_tracks"] == 12, f"Expected 12 tracks, got {counts['curriculum_tracks']}"
        assert counts["curriculum_modules"] == 77, f"Expected 77 modules, got {counts['curriculum_modules']}"
        assert counts["curriculum_track_modules"] == 104, f"Expected 104 track modules, got {counts['curriculum_track_modules']}"
        assert counts["curriculum_module_weeks"] == 327, f"Expected 327 module weeks, got {counts['curriculum_module_weeks']}"
        assert counts["curriculum_week_items"] == 1385, f"Expected 1385 items, got {counts['curriculum_week_items']}"
        assert counts["curriculum_content_sources"] >= 327, f"Expected >= 327 content sources, got {counts['curriculum_content_sources']}"
        assert counts["curriculum_user_enrollments"] >= 6, f"Expected >= 6 enrollments, got {counts['curriculum_user_enrollments']}"
        
        # 2. Find student 2600501
        res = await session.execute(text("SELECT id, student_code, role FROM users WHERE student_code = '2600501'"))
        student = res.mappings().first()
        assert student, "Student 2600501 not found"
        student_id = student["id"]
        print(f"\nStudent 2600501 found (ID: {student_id}, Role: {student['role']})")
        
        # Find teacher GV0219
        res = await session.execute(text("SELECT id, student_code, role FROM users WHERE student_code = 'GV0219'"))
        teacher = res.mappings().first()
        assert teacher, "Teacher GV0219 not found"
        teacher_id = teacher["id"]
        print(f"Teacher GV0219 found (ID: {teacher_id}, Role: {teacher['role']})")
        
        # Clean up any existing test enrollments for 2600501 before test
        await session.execute(text("DELETE FROM curriculum_user_item_progress WHERE enrollment_id IN (SELECT id FROM curriculum_user_enrollments WHERE user_id = :uid)"), {"uid": student_id})
        await session.execute(text("DELETE FROM curriculum_user_enrollments WHERE user_id = :uid"), {"uid": student_id})
        await session.commit()

    async with httpx.AsyncClient(base_url="http://127.0.0.1:8080/api/v1") as client:
        # Login with student 2600501
        login_res = await client.post(
            "/auth/login",
            json={"code": "2600501", "password": "123456"},
            headers=CSRF_HEADERS,
        )
        assert login_res.status_code == 200, f"Student login failed: {login_res.text}"
        print("PASS: Student 2600501 logged in successfully via /api/v1/auth/login")

        # 3. Check progress before enrollment
        res = await client.get("/curriculum/me/progress", headers=CSRF_HEADERS)
        assert res.status_code == 200, f"Get progress failed: {res.text}"
        data = res.json()["data"] if "data" in res.json() else res.json()
        assert data["hasActiveRoadmap"] is False, f"Expected hasActiveRoadmap False, got {data}"
        assert data["activeEnrollmentsCount"] == 0
        print("PASS: Student without roadmap has hasActiveRoadmap == False (triggers /onboarding redirect)")
        
        # 4. List tracks
        res = await client.get("/curriculum/tracks", headers=CSRF_HEADERS)
        assert res.status_code == 200
        tracks = res.json()["data"] if "data" in res.json() else res.json()
        assert len(tracks) == 12
        web_track = next(t for t in tracks if t["code"] == "WEB")
        aiml_track = next(t for t in tracks if t["code"] == "AIML")
        sec_track = next(t for t in tracks if t["code"] == "SEC")
        print("PASS: 12 standard tracks listed successfully")
        
        # 5. Get placement questions for WEB
        res = await client.get(f"/curriculum/placement/questions?trackId={web_track['id']}", headers=CSRF_HEADERS)
        assert res.status_code == 200
        questions = res.json()["data"] if "data" in res.json() else res.json()
        assert len(questions) > 0
        print(f"PASS: Retrieved {len(questions)} adaptive placement questions for WEB")
        
        # 6. Evaluate placement for WEB
        eval_payload = {
            "trackId": web_track["id"],
            "weeklyHours": 8,
            "answers": [
                {"questionId": q["id"], "moduleCode": q["moduleCode"], "isCorrect": True}
                for q in questions[:5]
            ],
            "knownSkills": ["c_cpp", "dsa"]
        }
        res = await client.post("/curriculum/placement/evaluate", json=eval_payload, headers=CSRF_HEADERS)
        assert res.status_code == 200, f"Evaluate failed: {res.text}"
        eval_res = res.json()["data"] if "data" in res.json() else res.json()
        assert eval_res["trackCode"] == "WEB"
        assert eval_res["standardWeeks"] == 42
        assert eval_res["savedWeeks"] > 0
        assert eval_res["effectiveWeeks"] < 42
        print(f"PASS: Placement evaluated successfully: Standard 42w -> Effective {eval_res['effectiveWeeks']}w (Saved {eval_res['savedWeeks']}w)")
        
        # 7. Enroll in Track 1: WEB
        enroll_payload_1 = {
            "trackId": web_track["id"],
            "weeklyHours": 8,
            "startDate": "2026-11-26",
            "selfAssessmentLevel": "intermediate",
            "knownConcepts": ["c_cpp", "dsa"],
            "skippedModuleIds": eval_res.get("skippedModules", []),
            "condensedModuleIds": eval_res.get("condensedModules", [])
        }
        res = await client.post("/curriculum/enrollments", json=enroll_payload_1, headers=CSRF_HEADERS)
        assert res.status_code in (200, 201), f"Enroll 1 failed: {res.text}"
        enr_1 = res.json()["data"] if "data" in res.json() else res.json()
        enr_1_id = enr_1["id"]
        print(f"PASS: Enrolled in WEB successfully (Enrollment ID: {enr_1_id})")
        
        # 8. Check progress after Track 1
        res = await client.get("/curriculum/me/progress", headers=CSRF_HEADERS)
        data = res.json()["data"] if "data" in res.json() else res.json()
        assert data["hasActiveRoadmap"] is True
        assert data["activeEnrollmentsCount"] == 1
        print("PASS: Student progress updated to hasActiveRoadmap == True (allows dashboard access)")
        
        # 9. List weeks for enrollment 1
        res = await client.get(f"/curriculum/enrollments/{enr_1_id}/weeks", headers=CSRF_HEADERS)
        assert res.status_code == 200
        weeks_data = res.json()["data"] if "data" in res.json() else res.json()
        weeks = weeks_data["weeks"]
        assert len(weeks) > 0
        print(f"PASS: Retrieved {len(weeks)} weeks for WEB roadmap")
        
        # 10. Get week 1 detail and verify sequential items (lecture -> flashcard -> quiz -> code)
        res = await client.get(f"/curriculum/enrollments/{enr_1_id}/weeks/1", headers=CSRF_HEADERS)
        assert res.status_code == 200
        wk1 = res.json()["data"] if "data" in res.json() else res.json()
        items = wk1["items"]
        assert len(items) >= 4, f"Expected >= 4 sequential items, got {len(items)}"
        assert items[0]["itemType"] == "lecture", f"Item 1 type {items[0]['itemType']}"
        assert items[1]["itemType"] == "flashcard_deck", f"Item 2 type {items[1]['itemType']}"
        assert items[2]["itemType"] == "quiz", f"Item 3 type {items[2]['itemType']}"
        assert items[3]["itemType"] in ["code", "lab"], f"Item 4 type {items[3]['itemType']}"
        print("PASS: Week 1 detail verified with sequence: BÀI GIẢNG -> FLASHCARD -> TRẮC NGHIỆM -> CODE/LAB")

        # Check final week of module (week 6) has essay
        res_wk6 = await client.get(f"/curriculum/enrollments/{enr_1_id}/weeks/6", headers=CSRF_HEADERS)
        if res_wk6.status_code == 200:
            wk6 = res_wk6.json()["data"] if "data" in res_wk6.json() else res_wk6.json()
            items_wk6 = wk6["items"]
            assert len(items_wk6) == 5, f"Expected 5 items in final week of module, got {len(items_wk6)}"
            assert items_wk6[4]["itemType"] == "essay", f"Item 5 in week 6 is {items_wk6[4]['itemType']}"
            print("PASS: Final week of module (Week 6) verified with 5th item: TỰ LUẬN (essay)")
        
        # 11. Complete Item 1 (lecture)
        res = await client.post(
            f"/curriculum/items/{items[0]['id']}/complete",
            json={"enrollmentId": enr_1_id, "status": "completed", "timeSpentSeconds": 900},
            headers=CSRF_HEADERS
        )
        assert res.status_code == 200, f"Complete item failed: {res.status_code} {res.text}"
        print("PASS: Item completion verified on server")
        
        # 12. Enroll in Track 2: AIML
        enroll_payload_2 = {
            "trackId": aiml_track["id"],
            "weeklyHours": 8,
            "startDate": "2026-11-26",
            "selfAssessmentLevel": "beginner"
        }
        res = await client.post("/curriculum/enrollments", json=enroll_payload_2, headers=CSRF_HEADERS)
        assert res.status_code in (200, 201)
        enr_2 = res.json()["data"] if "data" in res.json() else res.json()
        print(f"PASS: Enrolled in 2nd track AIML successfully (Enrollment ID: {enr_2['id']})")
        
        # 13. Attempt to enroll in Track 3: SEC -> Expect 409 MAX_ACTIVE_TRACKS_EXCEEDED
        enroll_payload_3 = {
            "trackId": sec_track["id"],
            "weeklyHours": 8
        }
        res = await client.post("/curriculum/enrollments", json=enroll_payload_3, headers=CSRF_HEADERS)
        assert res.status_code == 409, f"Expected 409, got {res.status_code}: {res.text}"
        err = res.json()["error"] if "error" in res.json() else res.json()
        assert err["code"] == "MAX_ACTIVE_TRACKS_EXCEEDED"
        print("PASS: Enrolling in 3rd active track correctly blocked with 409 MAX_ACTIVE_TRACKS_EXCEEDED")
        
    # Teacher check
    async with httpx.AsyncClient(base_url="http://127.0.0.1:8080/api/v1") as client_teacher:
        login_tea = await client_teacher.post(
            "/auth/login",
            json={"code": "GV0219", "password": "123456"},
            headers=CSRF_HEADERS,
        )
        assert login_tea.status_code == 200
        res = await client_teacher.get("/curriculum/me/progress", headers=CSRF_HEADERS)
        assert res.status_code == 200
        print("PASS: Teacher GV0219 logged in and accessed curriculum without error (No forced redirect)")
        
    print("\n=== ALL CURRICULUM-1 E2E TESTS PASSED SUCCESSFULLY ===")

if __name__ == "__main__":
    asyncio.run(main())
