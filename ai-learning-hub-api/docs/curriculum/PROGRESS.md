# TIẾN ĐỘ THỰC HIỆN CURRICULUM-1 & YT-FIX

## 1. Trạng thái tổng quan các pha
| Pha | Nhánh | Nội dung chính | Trạng thái | Ghi chú / Số liệu |
|---|---|---|---|---|
| **P1** | `cur-1` | Khung 12 lĩnh vực + Migration/Models/Seed catalog + API curriculum + Onboarding Wizard 5 bước + Kiểm tra đầu vào & rút ngắn + Trang tuần + FND-01 & WEB-01 | **HOÀN THÀNH** | DB: 12 tracks, 77 modules, 327 weeks, 1385 items. Tests: backend 406/406, vitest 1068/1068. Tag: `cur-1-v1`. |
| **P1b** | `cur-1b` | E2E Playwright UI thật (7 ca) + Kiểm soát quyền riêng tư (403/404) + Điều kiện hoàn thành server + Ngân hàng đầu vào + Reset demo + Contract audit | **HOÀN THÀNH** | Playwright: 7/7 passed. Backend: 407 passed. Self-audit: ALL PASS. Tag: `cur-1b-v1`. |
| **P2** | `cur-2` | Nội dung Nền tảng FND-01..FND-10 Tầng A: >=2 bài giảng/tuần, >=12 flashcards/tuần, >=10 quiz/tuần, 15 câu tổng kết, code/lab test cases, tự luận rubric, verify code/sources | **HOÀN THÀNH** | Code snippets: 95/95 PASS (100%). Sources: 327/327 OK. Backend: 407 passed. Tag: `cur-2-v1`. |
| **P3** | `cur-3` | Sửa lộ trình học liệu làm trục chính (≥ 60%), ôn tập xen kẽ (≤ 40%), xóa "Bạn còn yếu", sửa "roadmap.tune", POST generate, seed toàn bộ Tầng A (FND, WEB, AIML, DATA), verify 257/257 code & 327/327 sources | **HOÀN THÀNH** | Playwright: 8/8 passed. Tests: backend 415/415, vitest 1069/1069. Self-audit: ALL PASS. Tag: `cur-3-v1`. |
| **YT-FIX / P4** | `yt-fix` | Xử lý YouTube URL parser 5 định dạng, playlist thuần, duration thực qua API v3, reseed 654 nguồn (477 URL duy nhất, 50% video, 33% VN), PATCH duration, player fallback 101/150, format ngày dd/MM/yyyy | **HOÀN THÀNH** | Tests: backend 420/420 (+5), vitest 1081/1081 (+12). Self-audit: ALL PASS. Tag: `yt-fix-v1`. |
| **P5-A** | `cur-5a` | Tái hiện Playwright (A1), sửa nút "Xong" & điều kiện hoàn thành server/client (A2), sửa badge chuẩn học liệu động theo tỉ lệ thực tế (A3) | **HOÀN THÀNH** | Playwright tái hiện pass. Tests: backend 156 unit + 5 integration pass, vitest 1096/1096 pass. Tag: `cur-5a-v1`. |
| **P5-B** | `cur-5b` | Học liệu đầy đủ từng môn khớp chủ đề (B1..B7), BM25 + từ điển đồng nghĩa + blacklist, model module_resources/week_resources/prerequisites, MATCH_AUDIT.md 127 tuần 0 lỗi | **HOÀN THÀNH** | Match audit: 127 tuần, 0 suspicious, điểm TB 0.87. Tests: backend 24 pass, vitest 1096 pass. Tag: `cur-5b-v1`. |
| **P5-C** | `cur-5c` | Sơ đồ kiến thức = sơ đồ lộ trình đã chọn (C1..C5) | Chờ | Sau Pha B |
| **P5-D** | `cur-5d` | Kiểm thử E2E 4 track, chụp ảnh màn hình, CUR5_SUMMARY.md | Chờ | Pha cuối |

## 2. Số liệu đếm từ Cơ sở dữ liệu (Live DB Counts)
- `curriculum_tracks`: 12
- `curriculum_modules`: 77
- `curriculum_module_weeks`: 327
- `curriculum_week_items`: 1.385 (100% có ref_id thật)
- `lecture_notes`: 263
- `documents`: 283
- `flashcard_decks`: 148 (2.306 flashcards)
- `quiz_questions`: 1.858
- `code_problems`: 147 (862 test cases)
- `essay_assignments`: 33
- `curriculum_content_sources`: 654 (477 URL sâu duy nhất, 50% video, 33.3% tiếng Việt)
- `youtube_catalog`: 32 playlists, 366 video có thời lượng thật

## 3. Việc tiếp theo (Pha 5 - `cur-5`)
- Kiểm thử mở rộng đa lộ trình (E2E >= 4 tracks).
- Cập nhật tài liệu API contract và giới hạn đã biết.
