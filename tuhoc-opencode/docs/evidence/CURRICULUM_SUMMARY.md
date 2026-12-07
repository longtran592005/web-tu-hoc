# YT-FIX & CUR-4 SUMMARY: YOUTUBE ENGINE & DIVERSE CURRICULUM SOURCES

| Hạng mục kiểm tra | Kết quả | Chi tiết & Đường dẫn bằng chứng |
|---|:---:|---|
| Phân tích nguyên nhân gốc YouTube | PASS | [yt_root_cause.txt](file:///docs/evidence/yt_root_cause.txt) (5 định dạng URL) |
| Parser URL & Playlist thuần | PASS | [media-url.ts](file:///src/lib/media-url.ts), [youtube.py](file:///app/services/youtube.py) |
| YouTube Data API v3 & Real Duration | PASS | ISO 8601 PT#H#M#S parser, xóa hoàn toàn hash giả |
| Endpoint PATCH /documents/:id/duration | PASS | [test_youtube_duration_patch.py](file:///tests/integration/test_youtube_duration_patch.py) (1..43200s, 422 khi sai) |
| Danh mục YouTube tiếng Việt & Quốc tế | PASS | [YOUTUBE_SOURCES.md](file:///docs/curriculum/YOUTUBE_SOURCES.md) (32 playlist, 366 video) |
| Reseed 654 nguồn theo 5 ràng buộc | PASS | 477 URL duy nhất (72.9%), max 3 lần, 50% video, 33.3% tiếng Việt |
| Trình phát YouTube & Fallback 101/150 | PASS | [youtube-player.tsx](file:///src/components/features/video/youtube-player.tsx), Permissions-Policy Next.js |
| Giao diện Lộ trình & Ẩn footer demo | PASS | Ngày dd/MM/yyyy, Đang xem Tuần X/Y, ẩn banner khi useMock=false |
| Tự kiểm toán hệ thống (self-audit) | PASS | scripts/self_audit.py (ALL PASS, 0 missing endpoints) |

## Số liệu kiểm đếm thực tế
- **Nguồn học liệu**: 654 bản ghi (327 tuần x 2 nguồn), 477 URL sâu duy nhất (72.9%), 0 URL > 3 lần.
- **Tầng A (FND/WEB/AIML/DATA)**: 50.0% video (req ≥ 40%), 33.3% tiếng Việt trong FND/WEB (req ≥ 25%).
- **Playlist & Video YouTube thật**: 32 playlist (24 VN, 8 QT), 366 video có thời lượng thật qua API v3.
- **Database tổng thể**: 12 tracks, 77 modules, 327 weeks, 1.385 week items (100% ref_id thật).

## Biến động bộ kiểm thử tự động
- **Backend pytest**: 415 → 420 passed (+5 tests YouTube parser, duration patch, 0 giảm).
- **Frontend vitest**: 1.069 → 1.081 passed (+12 unit tests media-url, 0 giảm).
- **Self-audit**: ALL PASS (351 endpoints THẬT, 3 STUB, 0 thiếu, 0 rò rỉ secret).
