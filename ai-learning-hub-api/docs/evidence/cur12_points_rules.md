# CUR-12c (C1): Quy tắc tính điểm XP, Cấp độ, Chuỗi ngày & Huy hiệu

## 1. Bảng nguồn cộng / trừ XP

| Sự kiện (`event_type`) | Số XP | Điều kiện | Giới hạn / Ngày | Tệp : Dòng |
|---|---|---|---|---|
| `complete_document` / `study-document` | +20 XP | Sinh viên hoàn thành tài liệu/đọc | Trần nhóm học liệu 100 XP/ngày; trần tổng 1.000 XP/ngày | `app/services/xp.py:19-20, 32-37` |
| `study-video` | +20 XP | Sinh viên hoàn thành video | Trần nhóm học liệu 100 XP/ngày; trần tổng 1.000 XP/ngày | `app/services/xp.py:21, 32-37` |
| `study_15m` | +10 XP | Phiên học hiệu quả (>= 5 phút / block 15p) | Trần nhóm học liệu 100 XP/ngày; trần tổng 1.000 XP/ngày | `app/services/xp.py:18, 32-37` |
| `review_flashcard` | +5 XP | Sinh viên ôn flashcard (idempotent theo thẻ/ngày) | Trần tổng 1.000 XP/ngày (trước sửa bị cứng 100 XP trong `flashcards.py:745`) | `app/services/xp.py:22`, `app/api/v1/flashcards.py:735` |
| `quiz_attempt` | +15 XP | Nộp bài trắc nghiệm (`attempt_id` duy nhất) | Trần tổng 1.000 XP/ngày (trước sửa bị cứng 100 XP trong `quiz.py:668`) | `app/services/xp.py:23`, `app/api/v1/quiz.py:658` |
| `code_accepted` | +25 / +50 / +100 XP | Nộp code `Accepted` **lần đầu** theo độ khó (`easy`: 25, `medium`: 50, `hard`: 100); `Chạy thử` & nộp lại = 0 XP | Trần tổng 1.000 XP/ngày | `app/services/xp.py:25`, `app/services/code_service.py:600-607` |
| `forum_accepted_answer` | +15 XP | Câu trả lời được đánh dấu đáp án đúng (`accept_<answer_id>`) | Trần tổng 1.000 XP/ngày | `app/services/xp.py:24`, `app/api/v1/forum.py:482` |
| `contribution_approved` | +50 XP | Đóng góp học liệu được duyệt | Trần tổng 1.000 XP/ngày | `app/services/xp.py:26`, `app/services/contributions.py:53` |
| `quest_completed` | +25 / +30 / +35 / +100 XP | Nhận thưởng nhiệm vụ ngày/tuần (1 lần/kỳ) | Trần tổng 1.000 XP/ngày | `app/services/gamification.py:415-559` |
| `badge_unlocked` | +20..+60 XP | Đạt điều kiện huy hiệu (1 lần duy nhất/huy hiệu) | Không giới hạn | `app/services/gamification.py:58-143` |
| `ai_hint` / `ai_conversation` | 0 XP | Hỏi/gợi ý AI không sinh XP | — | `app/services/xp.py:28-29` |
| Giảng viên / Admin | 0 XP | Không cộng XP, không xuất hiện trên BXH | — | `app/services/xp.py:57-58`, `app/api/v1/gamification.py:37-44` |

## 2. Công thức Cấp độ (`LEVEL_TIERS`)

`1: 0`, `2: 100`, `3: 250`, `4: 450`, `5: 700`, `6: 1000`, `7: 1350`, `8: 1750`, `9: 2200`, `10: 2700` (mỗi bậc tiếp theo +500 XP; `app/services/gamification.py:26-37, 146-168`).

## 3. Chuỗi ngày (`Asia/Ho_Chi_Minh`)

- Múi giờ tính ngày: `Asia/Ho_Chi_Minh` (`UTC+7`, `vn_date_key` trong `app/services/sm2.py`).
- Quy tắc: cùng ngày → giữ nguyên `streak_days`; ngày kế tiếp (`today == last + 1d`) → `streak_days += 1`; bỏ lỡ >= 2 ngày → reset về `1`; cập nhật `longest_streak = max(longest_streak, streak_days)`.

## 4. Các mâu thuẫn & lỗi đã phát hiện trong mã trước khi sửa (C1 → C2)

1. **Mâu thuẫn công thức cấp độ**: `xp.py:113`, `flashcards.py:750`, `quiz.py:673` dùng `1 + xp // 100`, trong khi `gamification.py:146` dùng `LEVEL_TIERS` → `leaderboard` và `progress/me` lệch cấp từ mốc ≥ 200 XP.
2. **Idempotency chỉ theo ngày (`xp.py:85-92`)**: `_events_{today_key}` reset sang ngày mới, nên lặp lại cùng `event_id` vào ngày khác vẫn cộng XP lần 2.
3. **Thiếu sổ cái bất biến (`xp_ledger`)**: `xp` bị cộng trực tiếp trên `UserGamification`; `flashcards.py:747`, `quiz.py:670`, `gamification.py:548` đi đường vòng không qua `award_xp()`.
4. **Chuỗi ngày không cập nhật & `longestStreak` giả (`xp.py:114`, `dashboard.py:206`, `gamification.py:295,620`)**: `xp.py` không tăng/reset `streak_days` khi qua ngày mới; `dashboard.py` cứng `max(streak_days, 7)` còn `gamification.py` cứng `max(g.streak_days, 14)`.
5. **Nhiệm vụ `q_s1` luôn `completed: True` (`gamification.py:481-497`)**: cứng `current=3, completed=True` dù streak = 0/1.
6. **Huy hiệu chưa lưu & chưa cộng `xpReward` (`gamification.py:345-375`)**: chỉ tính động khi GET, không lưu `user_badges` và không cộng `xpReward`.
7. **`code_accepted` chưa phân biệt độ khó (`code_service.py:602`)**: luôn cộng 25 XP thay vì 25/50/100 theo `easy`/`medium`/`hard`.
