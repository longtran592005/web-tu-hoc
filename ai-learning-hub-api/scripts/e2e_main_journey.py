"""E2E Main Journey Verification with Real Backend.

Exercises the full journey according to B-FAST.1 Item 1:
1. SV 2300273 đăng nhập -> mở tài liệu mẫu -> xem video (heartbeat) -> tạo điểm ghi nhớ -> mở lại từ /bookmarks
2. Giờ học hiện trong /stats
3. Ôn một thẻ flashcard
4. Làm một bài quiz thi thử và nộp
5. Hỏi AI một câu có trong tài liệu (có trích dẫn) và một câu ngoài tài liệu (không bịa)
6. Đăng câu hỏi diễn đàn
7. GV0219 soạn bài giảng (nháp -> xuất bản) và lưu một câu vào FAQ
8. SV hỏi lại câu hỏi đó, thấy nhãn FAQ và không trừ lượt quota
9. Admin xem /admin/users
"""

import sys
import time
import uuid

import httpx

BASE_URL = "http://localhost:8080/api/v1"
HEADERS = {"X-Requested-With": "XMLHttpRequest"}


def run_journey() -> None:
    results: list[tuple[str, bool, str]] = []

    def check(step_name: str, condition: bool, detail: str = "") -> None:
        results.append((step_name, condition, detail))
        mark = "✓" if condition else "✗"
        print(f"[{mark}] {step_name}: {detail}")
        if not condition:
            print(f"  --> FATAL: {step_name} failed: {detail}")

    # =========================================================================
    # Step 1: SV 2300273 Đăng nhập
    # =========================================================================
    sv = httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0)
    r = sv.post("/auth/login", json={"code": "2300273", "password": "123456"})
    check("1. SV 2300273 Đăng nhập", r.status_code == 200, f"status={r.status_code}")

    # =========================================================================
    # Step 2: Mở tài liệu mẫu
    # =========================================================================
    r_docs = sv.get("/documents")
    raw_docs = r_docs.json().get("data", {})
    docs_data = (
        raw_docs.get("items", [])
        if isinstance(raw_docs, dict)
        else (raw_docs if isinstance(raw_docs, list) else [])
    )
    doc_id = docs_data[0]["id"] if docs_data else "doc_c_video_01"
    check(
        "2. Mở danh sách tài liệu mẫu",
        r_docs.status_code == 200 and len(docs_data) > 0,
        f"found {len(docs_data)} docs, target={doc_id}",
    )

    r_doc_detail = sv.get(f"/documents/{doc_id}")
    doc_title = r_doc_detail.json().get("data", {}).get("title")
    check(
        "2b. Xem chi tiết tài liệu",
        r_doc_detail.status_code == 200 and bool(doc_title),
        f"title={doc_title}",
    )

    # =========================================================================
    # Step 3: Xem video (heartbeat) & tạo bookmark & mở lại từ /bookmarks
    # =========================================================================
    r_sess = sv.post(
        "/study/sessions",
        json={
            "resourceId": doc_id,
            "courseId": "crs_c",
            "durationSeconds": 600,
            "resourceType": "video",
        },
    )
    if r_sess.status_code == 423:
        session_id = r_sess.json().get("error", {}).get("details", {}).get("lockedBySessionId")
    else:
        session_id = r_sess.json().get("data", {}).get("id")
    check("3a. Bắt đầu phiên học video", bool(session_id), f"sessionId={session_id}")

    # Gửi heartbeat 1 (khởi tạo mốc thời gian)
    sv.post(
        "/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": f"hb_{uuid.uuid4().hex[:8]}",
            "activeSeconds": 2,
            "segments": [[0, 2]],
        },
    )
    time.sleep(2)
    # Gửi heartbeat 2 (sau 2s thực tế -> tính đúng 2s học)
    r_hb2 = sv.post(
        "/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": f"hb_{uuid.uuid4().hex[:8]}",
            "activeSeconds": 2,
            "segments": [[2, 4]],
        },
    )
    hb_counted = r_hb2.json().get("data", {}).get("countedSeconds", 0)
    check(
        "3b. Xem video (heartbeat tính giây thực tế)",
        r_hb2.status_code == 200 and hb_counted > 0,
        f"counted={hb_counted}s",
    )

    # Tạo bookmark
    r_bm_create = sv.post(
        "/study/bookmarks",
        json={
            "resourceId": doc_id,
            "positionSeconds": 12,
            "title": "Điểm lưu ý con trỏ C",
            "note": "Cần xem lại con trỏ hàm",
        },
    )
    bm_id = r_bm_create.json().get("data", {}).get("id")
    check(
        "3c. Tạo điểm ghi nhớ (bookmark)",
        r_bm_create.status_code in (200, 201) and bool(bm_id),
        f"bm_id={bm_id}",
    )

    # Mở lại từ /study/bookmarks
    r_bms = sv.get("/study/bookmarks")
    bms_list = r_bms.json().get("data", [])
    has_bm = any(b.get("id") == bm_id for b in bms_list) if isinstance(bms_list, list) else False
    check(
        "3d. Mở lại từ /bookmarks",
        r_bms.status_code == 200 and has_bm,
        f"total bookmarks={len(bms_list)}",
    )

    # =========================================================================
    # Step 4: Giờ học hiện trong /stats
    # =========================================================================
    r_stats = sv.get("/study/stats")
    stats_data = r_stats.json().get("data", {})
    total_seconds = stats_data.get("totalSeconds", 0)
    check(
        "4. Giờ học hiện trong /stats",
        r_stats.status_code == 200 and total_seconds > 0,
        f"totalSeconds={total_seconds}s",
    )

    # =========================================================================
    # Step 5: Ôn một thẻ flashcard
    # =========================================================================
    r_decks = sv.get("/flashcards/decks")
    decks = r_decks.json().get("data", [])
    deck_id = decks[0]["id"] if decks else "deck_c_pointers"
    r_cards = sv.get(f"/flashcards/decks/{deck_id}/cards")
    cards = r_cards.json().get("data", [])
    card_id = cards[0]["id"] if cards else "c_ptr_1"

    r_review = sv.post(
        "/flashcards/reviews",
        json={
            "deckId": deck_id,
            "cardId": card_id,
            "rating": 2,  # Good
            "responseSeconds": 5,
        },
    )
    check(
        "5. Ôn một thẻ flashcard (SM-2)",
        r_review.status_code in (200, 201),
        f"cardId={card_id}, deckId={deck_id}",
    )

    # =========================================================================
    # Step 6: Làm một bài quiz thi thử và nộp
    # =========================================================================
    r_quiz_start = sv.post(
        "/quiz/practice", json={"bankId": "bank_crs_c", "questionCount": 5, "difficulty": "mixed"}
    )
    quiz_data = r_quiz_start.json().get("data", {})
    attempt_id = quiz_data.get("attemptId")
    questions = quiz_data.get("questions", [])
    q0 = (
        questions[0]
        if (questions and isinstance(questions, list))
        else {"id": "q_c_01", "options": [{"id": "q_c_01_o2"}]}
    )
    opts = q0.get("options", [{}]) if isinstance(q0, dict) else [{}]
    first_opt = opts[0] if opts and isinstance(opts, list) else {}
    chosen_opt_id = first_opt.get("id", "opt_1") if isinstance(first_opt, dict) else "opt_1"
    check(
        "6a. Bắt đầu làm bài thi thử",
        r_quiz_start.status_code in (200, 201) and bool(attempt_id),
        f"attemptId={attempt_id}",
    )

    r_quiz_submit = sv.post(
        f"/quiz/attempts/{attempt_id}/submit",
        json={
            "attemptId": attempt_id,
            "answers": [
                {"questionId": q0["id"], "selectedOptionIds": [chosen_opt_id]},
            ],
            "timeSpentSeconds": 25,
        },
    )
    score = r_quiz_submit.json().get("data", {}).get("score")
    check(
        "6b. Nộp bài quiz thi thử (chấm tại server)",
        r_quiz_submit.status_code == 200 and score is not None,
        f"score={score}",
    )

    # =========================================================================
    # Step 7: Hỏi AI (1 câu trong tài liệu + 1 câu ngoài tài liệu)
    # =========================================================================
    r_conv = sv.post(
        "/ai/conversations", json={"title": "Hành trình chính E2E", "courseId": "crs_c"}
    )
    conv_id = r_conv.json().get("data", {}).get("id")

    # Câu trong tài liệu -> có trích dẫn
    r_ai_in = sv.post(
        "/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Con trỏ trong C là một biến lưu trữ gì?",
        },
    )
    in_citations = r_ai_in.json().get("data", {}).get("citations", [])
    check(
        "7a. Hỏi AI câu có trong tài liệu (có trích dẫn)",
        r_ai_in.status_code in (200, 201) and len(in_citations) > 0,
        f"citations={len(in_citations)}",
    )

    # Câu ngoài tài liệu -> không bịa, trả 'Không tìm thấy' và 0 trích dẫn
    r_ai_out = sv.post(
        "/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Nền văn minh Maya biến mất năm nào?",
        },
    )
    out_content = r_ai_out.json().get("data", {}).get("content", "")
    out_citations = r_ai_out.json().get("data", {}).get("citations", [])
    check(
        "7b. Hỏi AI câu ngoài tài liệu (không bịa, 0 trích dẫn)",
        r_ai_out.status_code in (200, 201)
        and len(out_citations) == 0
        and "Không tìm thấy" in out_content,
        f"citations={len(out_citations)}, content={out_content[:40]}...",
    )

    # =========================================================================
    # Step 8: Đăng câu hỏi diễn đàn
    # =========================================================================
    r_forum = sv.post(
        "/forum/questions",
        json={
            "title": "Cách tối ưu hóa cấp phát bộ nhớ động trong C",
            "content": "Có nên dùng `calloc` thay cho `malloc` + `memset` không?",
            "courseId": "crs_c",
            "tags": ["c", "memory"],
        },
    )
    q_id = r_forum.json().get("data", {}).get("id")
    check("8. Đăng câu hỏi diễn đàn", r_forum.status_code in (200, 201), f"q_id={q_id}")

    # =========================================================================
    # Step 9: GV0219 soạn bài giảng (nháp -> xuất bản) & lưu một câu vào FAQ
    # =========================================================================
    gv = httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0)
    r_gv_login = gv.post("/auth/login", json={"code": "GV0219", "password": "123456"})
    check("9a. GV0219 Đăng nhập", r_gv_login.status_code == 200, f"status={r_gv_login.status_code}")

    # Soạn bài giảng (nháp)
    r_lec_draft = gv.put(
        f"/documents/{doc_id}/lecture-notes",
        json={
            "title": "Bài giảng Con trỏ nâng cao",
            "contentMarkdown": "# Bài giảng mới về Con trỏ nâng cao\nNội dung con trỏ hàm.",
        },
    )
    check(
        "9b. GV soạn bài giảng nháp",
        r_lec_draft.status_code in (200, 201),
        f"status={r_lec_draft.status_code}",
    )

    # Xuất bản bài giảng
    r_lec_pub = gv.post(f"/documents/{doc_id}/lecture-notes/publish", json={"published": True})
    check(
        "9c. GV xuất bản bài giảng",
        r_lec_pub.status_code in (200, 201),
        f"status={r_lec_pub.status_code}",
    )

    # Lưu một câu vào FAQ
    faq_msg_id = r_ai_in.json().get("data", {}).get("id")
    r_faq_save = gv.post(f"/ai/messages/{faq_msg_id}/faq", json={})
    check(
        "9d. GV lưu câu hỏi vào FAQ",
        r_faq_save.status_code == 200,
        f"isFaq={r_faq_save.json().get('data', {}).get('isFaq')}",
    )

    # =========================================================================
    # Step 10: SV hỏi lại câu FAQ -> nhãn FAQ và KHÔNG trừ quota
    # =========================================================================
    quota_before = sv.get("/ai/quota").json().get("data", {}).get("usedToday", 0)
    r_ai_faq_reask = sv.post(
        "/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Con trỏ trong C là một biến lưu trữ gì?",
        },
    )
    quota_after = sv.get("/ai/quota").json().get("data", {}).get("usedToday", 0)
    is_faq = (
        r_ai_faq_reask.json().get("data", {}).get("origin") == "faq-verified"
        or r_ai_faq_reask.json().get("data", {}).get("isFaq") is True
    )
    quota_unchanged = quota_after == quota_before
    check(
        "10. SV hỏi lại FAQ: có nhãn FAQ & không trừ quota",
        is_faq and quota_unchanged,
        f"used_before={quota_before}, used_after={quota_after}",
    )

    # =========================================================================
    # Step 11: Admin xem /admin/users
    # =========================================================================
    admin = httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0)
    r_ad_login = admin.post("/auth/login", json={"code": "AD0001", "password": "123456"})
    check(
        "11a. Admin AD0001 Đăng nhập",
        r_ad_login.status_code == 200,
        f"status={r_ad_login.status_code}",
    )

    r_ad_users = admin.get("/admin/users")
    raw_users = r_ad_users.json().get("data", [])
    user_count = len(raw_users.get("items", [])) if isinstance(raw_users, dict) else len(raw_users)
    check(
        "11b. Admin xem /admin/users",
        r_ad_users.status_code == 200 and user_count > 0,
        f"found {user_count} users",
    )

    # =========================================================================
    # TỔNG KẾT BẰNG CHỨNG
    # =========================================================================
    print("\n" + "=" * 70)
    passed_count = sum(1 for _, ok, _ in results if ok)
    total_count = len(results)
    print(f"BẰNG CHỨNG E2E HÀNH TRÌNH CHÍNH (BACKEND THẬT): {passed_count}/{total_count} ca đạt")
    print("=" * 70)
    if passed_count < total_count:
        sys.exit(1)


if __name__ == "__main__":
    run_journey()
