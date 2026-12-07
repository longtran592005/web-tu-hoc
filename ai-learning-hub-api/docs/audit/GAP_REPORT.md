# AUDIT-1 — Báo cáo kiểm kê khoảng trống (GAP REPORT)

- Sinh lúc: 2026-11-23T04:35:16.404461+00:00 — nhánh `audit-1` (commit LOCAL, chưa merge/push)
- Backend HEAD: `b5d414d feat(finish-a): runtime endpoints 100%, sandbox hardening, extended attack suite, XP caps` (commit lúc 2026-11-22 20:37:49 +0700)
- Frontend HEAD: `509f3f2 fix(finish-a): optional chaining on badgeCollection in profile summary` (commit lúc 2026-11-23 11:30:31 +0700)
- Môi trường đo: docker compose 4 container healthy (api/worker/postgres/redis); frontend production build NEXT_PUBLIC_USE_MOCK=false trên cổng 3000
- Mức bằng chứng: [ĐÃ CHẠY]=lệnh thật; [ĐỌC MÃ]=đã đọc tệp (đường dẫn:dòng); [SUY RA]=suy luận có lý do

## Mục lục
- [A. Kiểm kê endpoint backend](#a-kiểm-kê-endpoint-backend)
- [B. Kiểm kê giao diện](#b-kiểm-kê-giao-diện)
- [C. Kiểm kê dữ liệu mẫu](#c-kiểm-kê-dữ-liệu-mẫu)
- [D. Chức năng theo đặc tả](#d-chức-năng-theo-đặc-tả)
- [E. Nợ kỹ thuật và rủi ro](#e-nợ-kỹ-thuật-và-rủi-ro)
- [F. Phụ thuộc người dùng/bên ngoài](#f-phụ-thuộc-người-dùngbên-ngoài)
- [G. Kế hoạch hoàn thiện](#g-kế-hoạch-hoàn-thiện)

## A. Kiểm kê endpoint backend

**[ĐÃ CHẠY]** Duyệt OpenAPI thật (GET /openapi.json) + gọi thật từng endpoint với token phù hợp (student/teacher/admin) — `scripts/audit_backend_endpoints.py`, kết quả `docs/audit/backend_endpoints_audit.json`.

- Hợp đồng docs/API_CONTRACT.md: 354 endpoint; OpenAPI thật: 354
- THẬT: 340 (trong đó 162 THẬT NHƯNG THIẾU TEST)
- STUB 501: 3

### A2. Tổng hợp theo module

| Module | Tổng | THẬT | STUB 501 | Thiếu test | Nhóm chức năng người dùng bị ảnh hưởng |
|---|---:|---:|---:|---:|---|
| admin | 31 | 30 | 1 | 13 | Một phần admin (jobs, một số cấu hình) |
| ai | 29 | 27 | 2 | 10 | cache + forum-threads trả rỗng cứng |
| auth | 12 | 12 | 0 | 1 | — |
| calendar | 6 | 6 | 0 | 2 | Lịch học: sự kiện, nhắc việc |
| career | 10 | 10 | 0 | 2 | Hướng nghiệp, khảo sát nghề, gợi ý nghề |
| code | 22 | 19 | 0 | 13 | Luyện code (judge), playground, problems, submissions |
| contributions | 6 | 6 | 0 | 4 | Đóng góp: điểm đóng góp, bảng đóng góp |
| courses | 9 | 9 | 0 | 3 | — |
| dashboard | 2 | 2 | 0 | 0 | — |
| documents | 37 | 37 | 0 | 26 | 1 stub (processing/worker) |
| essays | 18 | 18 | 0 | 14 | Tự luận: đề, nộp bài, chấm, rubric |
| flashcards | 25 | 25 | 0 | 13 | 1 stub |
| forum | 12 | 12 | 0 | 6 | 1 stub |
| gamification | 10 | 9 | 0 | 1 | badge/quest/streak còn stub |
| groups | 7 | 7 | 0 | 4 | Nhóm học tập |
| knowledge | 5 | 4 | 0 | 2 | Sơ đồ kiến thức, khái niệm liên quan |
| learning-events | 3 | 3 | 0 | 0 | Sự kiện học tập (adaptive) |
| misc | 6 | 5 | 0 | 5 | — |
| notes | 4 | 4 | 0 | 2 | Ghi chú cá nhân /notes |
| notifications | 7 | 7 | 0 | 2 | — |
| placement | 8 | 8 | 0 | 6 | Kiểm tra đầu vào: đề + làm bài + kết quả |
| pomodoro | 7 | 4 | 0 | 0 | Pomodoro (chỉ summary thật) |
| quiz | 23 | 23 | 0 | 12 | — |
| roadmap | 14 | 14 | 0 | 9 | Lộ trình học, cột mốc, tiến độ lộ trình |
| search | 3 | 3 | 0 | 0 | Tìm kiếm toàn cục |
| study | 19 | 17 | 0 | 6 | — |
| survey | 3 | 3 | 0 | 0 | Khảo sát SUS |
| teacher-analytics | 8 | 8 | 0 | 1 | Dashboard GV + cảnh báo sớm |
| users | 8 | 8 | 0 | 5 | — |

### A3. Đối chiếu hợp đồng ↔ frontend

Frontend gọi nhưng KHÔNG có trong hợp đồng:

| Method | Path | Frontend callers |
|---|---|---|
| POST | /api/v1/judge/run | src/services/judge/http-judge.ts |
| POST | /api/v1/judge/submit | src/services/judge/http-judge.ts |
| GET | /api/v1/users/me | src/services/__tests__/http-client.test.ts |
| POST | /api/v1/admin/users/usr_1/lock | src/services/__tests__/http-client.test.ts |
| PUT | /api/v1/admin/users/usr_1/role | src/services/__tests__/http-client.test.ts |
| PATCH | /api/v1/profile | src/services/__tests__/http-client.test.ts |
| DELETE | /api/v1/admin/users/usr_1 | src/services/__tests__/http-client.test.ts |
| POST | /api/v1/courses | src/services/__tests__/http-client.test.ts |
| GET | /api/v1/offline | src/services/__tests__/http-client.test.ts |

Endpoint trong OpenAPI nhưng frontend KHÔNG gọi: **38** (chi tiết cột `frontend_callers` rỗng trong `gap_report.json:endpoints`).

### A1. Bảng đầy đủ 319 endpoint

| Service | Method | Path | Trạng thái | HTTP thật | Test | Frontend gọi |
|---|---|---|---|---|---|---|
| admin | GET | `/admin/ai/config` | THẬT | 200 | 1 file | 1 |
| admin | PUT | `/admin/ai/config` | THẬT | 200 | 1 file | 1 |
| admin | POST | `/admin/ai/config/impact` | THẬT | 200 | 2 file | 1 |
| admin | POST | `/admin/ai/config/restore-defaults` | THẬT | 200 | 1 file | 1 |
| admin | GET | `/admin/ai/cost-analytics` | THẬT | 200 | 2 file | 1 |
| admin | GET | `/admin/ai/usage-logs` | THẬT (THIẾU TEST) | 200 | 0 file | 0 |
| admin | POST | `/admin/ai/users/:id/reveal` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| admin | GET | `/admin/audit` | THẬT | 200 | 1 file | 1 |
| admin | GET | `/admin/audit/export.csv` | THẬT | 200 | 1 file | 1 |
| admin | GET | `/admin/courses` | THẬT | 200 | 1 file | 1 |
| admin | DELETE | `/admin/courses/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| admin | POST | `/admin/courses/:id/concepts` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| admin | POST | `/admin/evaluation/run` | THẬT | 200 | 3 file | 1 |
| admin | GET | `/admin/evaluation/runs` | THẬT | 200 | 2 file | 1 |
| admin | GET | `/admin/evaluation/runs/:id/export` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| admin | GET | `/admin/evaluation/sus` | THẬT | 200 | 1 file | 1 |
| admin | GET | `/admin/jobs` | THẬT | 200 | 1 file | 1 |
| admin | POST | `/admin/jobs/:id/cancel` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| admin | POST | `/admin/jobs/:id/retry` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| admin | POST | `/admin/jobs/:id/trigger` | STUB 501 | 501 | 0 file | 1 |
| admin | DELETE | `/admin/jobs/:job_id` | THẬT (THIẾU TEST) | 400 | 0 file | 0 |
| admin | GET | `/admin/logs/export.csv` | THẬT | 200 | 1 file | 1 |
| admin | GET | `/admin/search/students` | THẬT | 200 | 1 file | 1 |
| admin | GET | `/admin/users` | THẬT | 200 | 2 file | 1 |
| admin | POST | `/admin/users/:id/assign` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| admin | POST | `/admin/users/:id/reset-password` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| admin | PATCH | `/admin/users/:id/role` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| admin | POST | `/admin/users/:id/toggle-status` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| admin | GET | `/admin/users/:user_id` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| admin | POST | `/admin/users/import-csv` | THẬT | 422 | 2 file | 1 |
| admin | POST | `/sus` | THẬT | 422 | 1 file | 1 |
| ai | GET | `/ai/cache` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/config` | STUB 501 | 501 | 0 file | 1 |
| ai | PATCH | `/ai/config` | STUB 501 | 501 | 0 file | 1 |
| ai | GET | `/ai/conversations` | THẬT | 200 | 1 file | 1 |
| ai | POST | `/ai/conversations` | THẬT | 201 | 4 file | 1 |
| ai | DELETE | `/ai/conversations/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| ai | GET | `/ai/conversations/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| ai | PATCH | `/ai/conversations/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 2 |
| ai | POST | `/ai/conversations/:id/pin` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| ai | POST | `/ai/document-content` | THẬT | 400 | 1 file | 1 |
| ai | POST | `/ai/escalations` | THẬT | 200 | 3 file | 1 |
| ai | GET | `/ai/faq` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/forum-threads` | THẬT | 200 | 1 file | 1 |
| ai | POST | `/ai/messages` | THẬT | 422 | 4 file | 2 |
| ai | POST | `/ai/messages/:id/feedback` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| ai | POST | `/ai/messages/:id/report` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| ai | POST | `/ai/messages/:message_id/faq` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| ai | POST | `/ai/quick-suggestions` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/quota` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/quota/state` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/saving-tip` | THẬT | 200 | 1 file | 1 |
| ai | POST | `/ai/similar-questions` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/suggestions` | THẬT | 200 | 1 file | 1 |
| ai | GET | `/ai/teacher-inbox` | THẬT | 200 | 2 file | 1 |
| ai | POST | `/ai/teacher-inbox/:id/answer` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| ai | POST | `/ai/teacher-inbox/:id/assign` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| ai | PATCH | `/ai/teacher-inbox/:id/status` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| ai | GET | `/ai/usage-logs` | THẬT | 403 | 1 file | 1 |
| ai | GET | `/ai/usage/my` | THẬT | 200 | 1 file | 0 |
| auth | POST | `/auth/change-password` | THẬT | 422 | 1 file | 1 |
| auth | POST | `/auth/dev/unlock-all` | THẬT | 200 | 1 file | 0 |
| auth | GET | `/auth/devices` | THẬT | 200 | 1 file | 1 |
| auth | DELETE | `/auth/devices/:id` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| auth | POST | `/auth/forgot-password` | THẬT | 422 | 2 file | 1 |
| auth | POST | `/auth/login` | THẬT | 422 | 3 file | 1 |
| auth | POST | `/auth/logout` | THẬT | 200 | 1 file | 1 |
| auth | GET | `/auth/me` | THẬT | 200 | 3 file | 1 |
| auth | POST | `/auth/refresh` | THẬT | 401 | 2 file | 0 |
| auth | POST | `/auth/register` | THẬT | 422 | 2 file | 1 |
| auth | POST | `/auth/reset-password` | THẬT | 422 | 2 file | 1 |
| auth | PATCH | `/users/me` | THẬT | 200 | 1 file | 1 |
| calendar | GET | `/calendar/deadlines` | THẬT | 200 | 1 file | 1 |
| calendar | GET | `/calendar/events` | THẬT | 200 | 1 file | 1 |
| calendar | POST | `/calendar/events` | THẬT | 422 | 1 file | 1 |
| calendar | DELETE | `/calendar/events/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| calendar | PATCH | `/calendar/events/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| calendar | GET | `/calendar/export.ics` | THẬT | 200 | 1 file | 0 |
| career | GET | `/career/advisor-summary` | THẬT | 200 | 1 file | 1 |
| career | GET | `/career/matches` | THẬT | 200 | 1 file | 1 |
| career | DELETE | `/career/survey` | THẬT | 204 | 1 file | 1 |
| career | GET | `/career/survey` | THẬT | 200 | 1 file | 1 |
| career | PUT | `/career/survey` | THẬT | 422 | 1 file | 1 |
| career | GET | `/career/survey/questions` | THẬT | 200 | 1 file | 1 |
| career | POST | `/career/survey/submit` | THẬT | 422 | 1 file | 1 |
| career | GET | `/career/tracks` | THẬT | 200 | 1 file | 1 |
| career | GET | `/career/tracks/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| career | POST | `/career/tracks/:id/roadmap` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| code | POST | `/code/explain-error` | THẬT | 422 | 1 file | 1 |
| code | GET | `/code/playground/draft` | THẬT | 200 | 1 file | 1 |
| code | PUT | `/code/playground/draft` | THẬT | 422 | 1 file | 1 |
| code | GET | `/code/problems` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 0 file | 0 |
| code | POST | `/code/problems` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 422 | 3 file | 1 |
| code | DELETE | `/code/problems/:id` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| code | GET | `/code/problems/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | PATCH | `/code/problems/:id` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| code | DELETE | `/code/problems/:id/draft` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | GET | `/code/problems/:id/draft` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | PUT | `/code/problems/:id/draft` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| code | POST | `/code/problems/:id/hints` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| code | GET | `/code/problems/:id/solution` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | GET | `/code/problems/:id/submissions` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | GET | `/code/problems/:id/teacher` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | GET | `/code/problems/slug/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | POST | `/code/run` | THẬT | 422 | 2 file | 1 |
| code | GET | `/code/submissions` | THẬT | 200 | 1 file | 1 |
| code | GET | `/code/submissions/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| code | POST | `/code/submit` | THẬT | 422 | 2 file | 1 |
| code | GET | `/code/suggested-problem` | THẬT | 200 | 1 file | 1 |
| code | GET | `/code/summary` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 1 |
| contributions | GET | `/contributions` | THẬT | 200 | 1 file | 1 |
| contributions | POST | `/contributions` | THẬT | 422 | 1 file | 1 |
| contributions | POST | `/contributions/:id/approve` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| contributions | POST | `/contributions/:id/rate` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| contributions | POST | `/contributions/:id/reject` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| contributions | POST | `/contributions/:id/revision` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| courses | GET | `/courses` | THẬT | 200 | 2 file | 1 |
| courses | GET | `/courses/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| courses | GET | `/courses/:id/chapters` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| courses | GET | `/courses/:id/progress` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| courses | GET | `/courses/enrolled/me` | THẬT | 200 | 1 file | 1 |
| courses | GET | `/courses/progress/me` | THẬT | 200 | 1 file | 1 |
| courses | GET | `/majors` | THẬT | 200 | 1 file | 1 |
| courses | GET | `/semesters` | THẬT | 200 | 1 file | 1 |
| courses | GET | `/semesters/current` | THẬT | 200 | 1 file | 1 |
| dashboard | GET | `/dashboard/study-comparison` | THẬT | 200 | 1 file | 1 |
| dashboard | GET | `/dashboard/summary` | THẬT | 200 | 1 file | 1 |
| documents | GET | `/documents` | THẬT | 200 | 1 file | 0 |
| documents | POST | `/documents/:document_id/ai-summary` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| documents | GET | `/documents/:document_id/file` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| documents | POST | `/documents/:document_id/retry` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| documents | POST | `/documents/:document_id/versions` | THẬT (THIẾU TEST) | 422 | 0 file | 0 |
| documents | DELETE | `/documents/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id/ai-summary` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | POST | `/documents/:id/favorite` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id/lecture-notes` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | PUT | `/documents/:id/lecture-notes` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| documents | POST | `/documents/:id/lecture-notes/publish` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| documents | GET | `/documents/:id/lecture-notes/versions` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | POST | `/documents/:id/lecture-notes/versions/:id/restore` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| documents | GET | `/documents/:id/notes` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| documents | POST | `/documents/:id/notes` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id/outline` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id/player` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id/processing` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | POST | `/documents/:id/retry-processing` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | GET | `/documents/:id/search` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | POST | `/documents/:id/toggle-visibility` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | POST | `/documents/:id/video-notes` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| documents | POST | `/documents/link` | THẬT | 422 | 1 file | 1 |
| documents | DELETE | `/documents/notes/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| documents | PATCH | `/documents/notes/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| documents | POST | `/documents/official-metadata` | THẬT | 422 | 1 file | 1 |
| documents | POST | `/documents/preview/link` | THẬT | 422 | 1 file | 1 |
| documents | POST | `/documents/preview/youtube` | THẬT | 400 | 2 file | 1 |
| documents | GET | `/documents/tags` | THẬT | 200 | 2 file | 1 |
| documents | POST | `/documents/upload` | THẬT | 422 | 1 file | 1 |
| documents | GET | `/documents/versions` | THẬT | 422 | 1 file | 0 |
| documents | POST | `/documents/versions` | THẬT | 422 | 1 file | 1 |
| documents | DELETE | `/documents/video-notes/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| documents | PATCH | `/documents/video-notes/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| documents | GET | `/documents/videos` | THẬT | 200 | 1 file | 1 |
| documents | GET | `/documents/without-lecture-notes` | THẬT | 403 | 1 file | 1 |
| essays | GET | `/essays` | THẬT | 200 | 1 file | 1 |
| essays | GET | `/essays/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| essays | POST | `/essays/:id/attachments` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| essays | DELETE | `/essays/:id/draft` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| essays | GET | `/essays/:id/draft` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| essays | PUT | `/essays/:id/draft` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| essays | GET | `/essays/:id/my-submission` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| essays | POST | `/essays/:id/precheck` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| essays | GET | `/essays/:id/submissions` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| essays | POST | `/essays/:id/submit` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| essays | POST | `/essays/assignments` | THẬT | 422 | 2 file | 1 |
| essays | PUT | `/essays/assignments/:id/rubric` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| essays | POST | `/essays/attachments/lookup` | THẬT | 422 | 1 file | 1 |
| essays | GET | `/essays/review-queue` | THẬT | 403 | 1 file | 1 |
| essays | GET | `/essays/submissions/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| essays | POST | `/essays/submissions/:id/ai-feedback` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| essays | POST | `/essays/submissions/:id/grade` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| essays | POST | `/essays/submissions/:id/reopen` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| flashcards | GET | `/flashcards/ai-batches` | THẬT | 200 | 1 file | 1 |
| flashcards | POST | `/flashcards/ai-batches/accept` | THẬT | 200 | 1 file | 1 |
| flashcards | POST | `/flashcards/ai-batches/generate` | THẬT | 200 | 1 file | 1 |
| flashcards | GET | `/flashcards/cards` | THẬT | 200 | 1 file | 1 |
| flashcards | DELETE | `/flashcards/cards/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | PATCH | `/flashcards/cards/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | GET | `/flashcards/decks` | THẬT | 200 | 1 file | 1 |
| flashcards | POST | `/flashcards/decks` | THẬT | 422 | 3 file | 1 |
| flashcards | DELETE | `/flashcards/decks/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | GET | `/flashcards/decks/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | PATCH | `/flashcards/decks/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | GET | `/flashcards/decks/:id/cards` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | POST | `/flashcards/decks/:id/cards` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| flashcards | GET | `/flashcards/decks/:id/export` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | POST | `/flashcards/decks/:id/import` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| flashcards | GET | `/flashcards/decks/:id/stats` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | GET | `/flashcards/due-summary` | THẬT | 200 | 2 file | 1 |
| flashcards | GET | `/flashcards/overview` | THẬT | 200 | 1 file | 1 |
| flashcards | GET | `/flashcards/preferences` | THẬT | 200 | 1 file | 1 |
| flashcards | PATCH | `/flashcards/preferences` | THẬT | 200 | 1 file | 1 |
| flashcards | POST | `/flashcards/reviews` | THẬT | 422 | 1 file | 1 |
| flashcards | POST | `/flashcards/sessions` | THẬT | 422 | 1 file | 1 |
| flashcards | GET | `/flashcards/sessions/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| flashcards | POST | `/flashcards/sessions/:id/finish` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| flashcards | POST | `/flashcards/sessions/:id/undo` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| forum | POST | `/forum/answers` | THẬT | 422 | 1 file | 1 |
| forum | GET | `/forum/questions` | THẬT | 200 | 1 file | 0 |
| forum | POST | `/forum/questions` | THẬT | 422 | 3 file | 1 |
| forum | GET | `/forum/questions/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| forum | POST | `/forum/questions/:id/accept/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| forum | POST | `/forum/questions/:id/ai-answer` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| forum | DELETE | `/forum/questions/:question_id` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| forum | PUT | `/forum/questions/:question_id` | THẬT (THIẾU TEST) | 422 | 0 file | 0 |
| forum | POST | `/forum/questions/:question_id/answers` | THẬT (THIẾU TEST) | 422 | 0 file | 0 |
| forum | GET | `/forum/tags` | THẬT | 200 | 1 file | 1 |
| forum | POST | `/forum/vote` | THẬT | 422 | 1 file | 0 |
| forum | POST | `/forum/votes` | THẬT | 422 | 1 file | 1 |
| gamification | GET | `/gamification/badges/me` | THẬT | 200 | 1 file | 1 |
| gamification | GET | `/gamification/heatmap/me` | THẬT | 200 | 1 file | 1 |
| gamification | GET | `/gamification/leaderboard` | THẬT | 200 | 1 file | 1 |
| gamification | PUT | `/gamification/leaderboard/anonymous` | THẬT | 422 | 1 file | 1 |
| gamification | GET | `/gamification/levels` | THẬT | 200 | 1 file | 1 |
| gamification | GET | `/gamification/progress/me` | THẬT | 200 | 2 file | 1 |
| gamification | POST | `/gamification/quests/:id/claim` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| gamification | GET | `/gamification/quests/me` | THẬT | 200 | 1 file | 1 |
| gamification | GET | `/gamification/rewards/me` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 2 file | 1 |
| gamification | GET | `/gamification/streak/me` | THẬT | 200 | 1 file | 1 |
| groups | GET | `/groups` | THẬT | 200 | 1 file | 0 |
| groups | POST | `/groups` | THẬT | 422 | 1 file | 1 |
| groups | GET | `/groups/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| groups | POST | `/groups/:id/join` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| groups | POST | `/groups/:id/leave` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| groups | POST | `/groups/:id/messages` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| groups | GET | `/groups/buddy-match` | THẬT | 422 | 1 file | 0 |
| knowledge | GET | `/knowledge-graph` | THẬT | 200 | 1 file | 1 |
| knowledge | GET | `/knowledge-graph/concepts` | THẬT (THIẾU TEST) | 200 | 0 file | 2 |
| knowledge | POST | `/knowledge-graph/document-concepts` | THẬT | 422 | 1 file | 1 |
| knowledge | GET | `/knowledge-graph/gaps` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 1 |
| knowledge | GET | `/knowledge-graph/nodes/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| learning-events | DELETE | `/learning-events` | THẬT | 204 | 1 file | 1 |
| learning-events | GET | `/learning-events` | THẬT | 200 | 1 file | 1 |
| learning-events | POST | `/learning-events` | THẬT | 422 | 1 file | 1 |
| misc | DELETE | `/:full_path` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| misc | GET | `/:full_path` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| misc | PATCH | `/:full_path` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| misc | POST | `/:full_path` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| misc | PUT | `/:full_path` | THẬT (THIẾU TEST) | 404 | 0 file | 0 |
| misc | GET | `/dev/force-500` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 500 | 2 file | 0 |
| notes | GET | `/notes` | THẬT | 200 | 1 file | 0 |
| notes | POST | `/notes` | THẬT | 422 | 1 file | 1 |
| notes | DELETE | `/notes/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| notes | PATCH | `/notes/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| notifications | GET | `/notifications` | THẬT | 200 | 3 file | 0 |
| notifications | DELETE | `/notifications/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| notifications | PATCH | `/notifications/:id/read` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| notifications | GET | `/notifications/preferences` | THẬT | 200 | 1 file | 1 |
| notifications | PATCH | `/notifications/preferences` | THẬT | 200 | 1 file | 1 |
| notifications | POST | `/notifications/read-all` | THẬT | 200 | 1 file | 1 |
| notifications | GET | `/notifications/summary` | THẬT | 200 | 1 file | 1 |
| placement | POST | `/placement/attempts/:id/next` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| placement | PUT | `/placement/attempts/:id/progress` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| placement | POST | `/placement/attempts/:id/submit` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| placement | GET | `/placement/results` | THẬT | 200 | 1 file | 1 |
| placement | GET | `/placement/tests` | THẬT | 200 | 1 file | 1 |
| placement | GET | `/placement/tests/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| placement | GET | `/placement/tests/:id/result` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| placement | POST | `/placement/tests/:id/start` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| pomodoro | GET | `/pomodoro/sessions` | THẬT | 200 | 1 file | 1 |
| pomodoro | POST | `/pomodoro/sessions` | THẬT | 422 | 1 file | 1 |
| pomodoro | GET | `/pomodoro/settings` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 1 |
| pomodoro | PATCH | `/pomodoro/settings` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 1 |
| pomodoro | PUT | `/pomodoro/settings` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 0 |
| pomodoro | GET | `/pomodoro/stats` | THẬT | 200 | 1 file | 0 |
| pomodoro | GET | `/pomodoro/summary` | THẬT | 200 | 1 file | 0 |
| quiz | POST | `/quiz/attempts/:id/abandon` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| quiz | GET | `/quiz/attempts/:id/result` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| quiz | POST | `/quiz/attempts/:id/submit` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| quiz | POST | `/quiz/attempts/:id/to-flashcards` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| quiz | GET | `/quiz/banks` | THẬT | 200 | 1 file | 1 |
| quiz | DELETE | `/quiz/banks/:id` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| quiz | GET | `/quiz/banks/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| quiz | DELETE | `/quiz/drafts/:id` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| quiz | GET | `/quiz/drafts/:id` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| quiz | PUT | `/quiz/drafts/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| quiz | GET | `/quiz/exams` | THẬT | 200 | 1 file | 1 |
| quiz | GET | `/quiz/exams/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| quiz | GET | `/quiz/history` | THẬT | 200 | 2 file | 1 |
| quiz | POST | `/quiz/practice` | THẬT | 422 | 1 file | 1 |
| quiz | GET | `/quiz/quality-stats` | THẬT | 200 | 1 file | 1 |
| quiz | POST | `/quiz/questions` | THẬT | 422 | 1 file | 1 |
| quiz | POST | `/quiz/questions/:id/review` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| quiz | GET | `/quiz/questions/ai-generated` | THẬT | 403 | 1 file | 1 |
| quiz | GET | `/quiz/review-list` | THẬT | 200 | 1 file | 1 |
| quiz | POST | `/quiz/review-list` | THẬT | 422 | 1 file | 1 |
| quiz | POST | `/quiz/review-list/remove` | THẬT | 422 | 1 file | 1 |
| quiz | POST | `/quiz/sessions` | THẬT | 422 | 1 file | 1 |
| quiz | GET | `/quiz/sessions/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| roadmap | GET | `/roadmap/goals` | THẬT | 200 | 1 file | 1 |
| roadmap | GET | `/roadmap/paths` | THẬT | 200 | 1 file | 1 |
| roadmap | POST | `/roadmap/paths` | THẬT | 422 | 1 file | 1 |
| roadmap | DELETE | `/roadmap/paths/:id` | THẬT (THIẾU TEST) | 204 | 0 file | 1 |
| roadmap | GET | `/roadmap/paths/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| roadmap | PATCH | `/roadmap/paths/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| roadmap | POST | `/roadmap/paths/:id/apply` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| roadmap | PATCH | `/roadmap/paths/:id/items/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| roadmap | POST | `/roadmap/paths/:id/regenerate` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| roadmap | POST | `/roadmap/paths/:id/reorder` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| roadmap | POST | `/roadmap/paths/:id/tune` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| roadmap | GET | `/roadmap/paths/active` | THẬT | 200 | 1 file | 1 |
| roadmap | POST | `/roadmap/paths/from-placement` | THẬT | 422 | 1 file | 1 |
| roadmap | GET | `/roadmap/progress` | THẬT (THIẾU TEST) | 200 | 0 file | 1 |
| search | GET | `/search` | THẬT | 200 | 1 file | 1 |
| search | DELETE | `/search/history` | THẬT | 204 | 1 file | 1 |
| search | GET | `/search/history` | THẬT | 200 | 1 file | 1 |
| study | GET | `/study/bookmarks` | THẬT | 200 | 2 file | 1 |
| study | POST | `/study/bookmarks` | THẬT | 422 | 2 file | 1 |
| study | DELETE | `/study/bookmarks/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| study | PATCH | `/study/bookmarks/:id` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| study | POST | `/study/complete/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| study | POST | `/study/heartbeat` | THẬT | 422 | 2 file | 1 |
| study | POST | `/study/heartbeat/batch` | THẬT | 422 | 1 file | 1 |
| study | GET | `/study/pomodoro/settings` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 0 |
| study | PATCH | `/study/pomodoro/settings` | THẬT (GÕ CỨNG/CHƯA ĐỦ) | 200 | 1 file | 0 |
| study | GET | `/study/pomodoro/summary` | THẬT | 200 | 1 file | 1 |
| study | POST | `/study/progress/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| study | POST | `/study/reading/:id` | THẬT (THIẾU TEST) | 404 | 0 file | 1 |
| study | GET | `/study/resume-points` | THẬT | 200 | 1 file | 1 |
| study | GET | `/study/sessions` | THẬT | 200 | 1 file | 0 |
| study | POST | `/study/sessions` | THẬT | 422 | 2 file | 1 |
| study | POST | `/study/sessions/:id/end` | THẬT (THIẾU TEST) | 422 | 0 file | 1 |
| study | GET | `/study/sessions/export.csv` | THẬT | 200 | 1 file | 1 |
| study | GET | `/study/stats` | THẬT | 200 | 1 file | 1 |
| study | GET | `/study/summary` | THẬT | 200 | 1 file | 0 |
| survey | POST | `/surveys/sus` | THẬT | 422 | 1 file | 1 |
| survey | GET | `/surveys/sus/me` | THẬT | 200 | 1 file | 1 |
| survey | GET | `/surveys/sus/summary` | THẬT | 403 | 1 file | 1 |
| teacher-analytics | GET | `/analytics/assigned-classes` | THẬT | 200 | 1 file | 1 |
| teacher-analytics | GET | `/analytics/class` | THẬT | 200 | 1 file | 1 |
| teacher-analytics | GET | `/analytics/class/activity` | THẬT | 200 | 1 file | 1 |
| teacher-analytics | GET | `/analytics/evaluation` | THẬT | 200 | 1 file | 1 |
| teacher-analytics | GET | `/analytics/student-risks` | THẬT | 200 | 1 file | 1 |
| teacher-analytics | GET | `/analytics/student-risks/:id` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| teacher-analytics | GET | `/analytics/student-risks/export-csv` | THẬT | 200 | 1 file | 1 |
| teacher-analytics | GET | `/teachers/colleagues` | THẬT | 200 | 1 file | 1 |
| users | GET | `/teachers/:id/profile` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| users | GET | `/users` | THẬT (THIẾU TEST) | 403 | 0 file | 0 |
| users | POST | `/users` | THẬT | 422 | 1 file | 1 |
| users | DELETE | `/users/:id` | THẬT (THIẾU TEST) | 403 | 0 file | 1 |
| users | GET | `/users/:id` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| users | PATCH | `/users/:id` | THẬT (THIẾU TEST) | 400 | 0 file | 1 |
| users | POST | `/users/bulk-status` | THẬT | 422 | 1 file | 1 |
| users | GET | `/users/export.csv` | THẬT | 403 | 1 file | 1 |

## B. Kiểm kê giao diện

**[ĐÃ CHẠY]** Playwright trình duyệt thật, đăng nhập từng vai trò (form UI), backend thật (production build USE_MOCK=false) — `scripts/audit_frontend_routes.mjs`, kết quả `docs/audit/frontend_routes_audit.json` + 60 ảnh `docs/audit/screenshots/`.

### B1. Phân loại 59 route

- (1) Hoạt động đầy đủ có dữ liệu: **41**
- (2) Hoạt động nhưng TRỐNG (empty state): **2**
- (3) Một phần (khối đang phát triển / 501): **28**

| Route | Vai trò | Loại | Endpoint 501 liên quan | Console errors |
|---|---|---|---|---:|
| `/vi/login` | public | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/register` | public | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/forgot-password` | public | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/about` | public | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/dashboard` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/library` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/documents/doc_c_video_01` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/video/doc_c_video_01` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/bookmarks` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/notes` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/notes?courseId=all&targetType=all&sortBy=recent | 0 |
| `/vi/quiz` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/flashcards` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/flashcards/deck_c_pointers` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/flashcards/review` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/code` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/code/playground` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/essays` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/essays?sortBy=due | 0 |
| `/vi/essays/review` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/stats` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/achievements` | student | (3) Một phần (khối đang phát triển / 501) | — | 0 |
| `/vi/advisor` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/forum` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/groups` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/groups?onlyMine=false&level=all | 0 |
| `/vi/placement` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/placement/tests, /api/v1/placement/results | 0 |
| `/vi/roadmap` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/roadmap/goals, /api/v1/roadmap/paths | 0 |
| `/vi/knowledge-graph` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/knowledge-graph?courseId=all&mastery=all | 0 |
| `/vi/career` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/career/survey, /api/v1/career/survey/questions, /api/v1/career/matches | 0 |
| `/vi/contributions` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/contributions?status=all | 0 |
| `/vi/notifications` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/settings` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/profile` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/search` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/search/history | 0 |
| `/vi/school` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/sus` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/tools/pomodoro` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/pomodoro/sessions | 0 |
| `/vi/calendar` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/calendar/events, /api/v1/calendar/deadlines | 0 |
| `/vi/documents/doc_c_textbook` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/documents/doc_dsa_youtube_linkedlist` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/documents/doc_dsa_slide_graph` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/documents/doc_my_pdf_java_oop` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/forum/fq_c_01` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/groups/grp_dsa_dh12` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/groups/grp_dsa_dh12?markRead=true | 0 |
| `/vi/quiz/session/qa_cc4abfe9dee8` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/quiz/result/qa_cc4abfe9dee8` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/placement/plc_c_01` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/placement/tests/plc_c_01 | 0 |
| `/vi/essays/asm_c_01` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/essays/asm_c_01, /api/v1/essays/asm_c_01/submissions | 0 |
| `/vi/code/cp_c_01` | student | (3) Một phần (khối đang phát triển / 501) | /api/v1/code/problems/cp_c_01, /api/v1/code/problems/cp_c_01/submissions | 0 |
| `/vi/flashcards/deck_dsa_core` | student | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/teacher` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/analytics/assigned-classes, /api/v1/analytics/class, /api/v1/analytics/class/activity | 0 |
| `/vi/teacher/dashboard` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/analytics/assigned-classes, /api/v1/analytics/class, /api/v1/analytics/class/activity | 0 |
| `/vi/teacher/library` | teacher | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/teacher/documents` | teacher | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/teacher/questions` | teacher | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/teacher/problems` | teacher | (2) Hoạt động nhưng TRỐNG (empty state) | — | 0 |
| `/vi/teacher/code` | teacher | (2) Hoạt động nhưng TRỐNG (empty state) | — | 0 |
| `/vi/teacher/essays` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/essays/review-queue, /api/v1/essays | 0 |
| `/vi/teacher/at-risk` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/analytics/assigned-classes, /api/v1/analytics/student-risks | 0 |
| `/vi/teacher/inbox` | teacher | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/teacher/moderation` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/contributions?status=pending | 0 |
| `/vi/teacher/contributions` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/contributions?status=pending | 0 |
| `/vi/teacher/students` | teacher | (3) Một phần (khối đang phát triển / 501) | /api/v1/analytics/assigned-classes, /api/v1/analytics/student-risks | 0 |
| `/vi/admin` | admin | (3) Một phần (khối đang phát triển / 501) | — | 0 |
| `/vi/admin/users` | admin | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/admin/courses` | admin | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/admin/ai` | admin | (3) Một phần (khối đang phát triển / 501) | — | 0 |
| `/vi/admin/ai/config` | admin | (3) Một phần (khối đang phát triển / 501) | — | 0 |
| `/vi/admin/ai/cost-analytics` | admin | (3) Một phần (khối đang phát triển / 501) | — | 0 |
| `/vi/admin/jobs` | admin | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/admin/audit` | admin | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/admin/logs` | admin | (1) Hoạt động đầy đủ có dữ liệu | — | 0 |
| `/vi/admin/evaluation` | admin | (3) Một phần (khối đang phát triển / 501) | — | 0 |

### B2. Nav/nút không làm gì

- Không còn mục nav `status: 'planned'` trong `src/lib/navigation.ts` (tất cả đánh `ready`) [ĐỌC MÃ].
- Nav dẫn tới trang trống/chờ backend (đồng nghĩa B1 loại 3/4/5): `/vi/notes`, `/vi/essays`, `/vi/achievements`, `/vi/groups`, `/vi/placement`, `/vi/roadmap`, `/vi/knowledge-graph`, `/vi/career`, `/vi/contributions`, `/vi/search`, `/vi/tools/pomodoro`, `/vi/calendar`, `/vi/groups/grp_dsa_dh12`, `/vi/placement/plc_c_01`, `/vi/essays/asm_c_01`, `/vi/code/cp_c_01`, `/vi/teacher`, `/vi/teacher/dashboard`, `/vi/teacher/problems`, `/vi/teacher/code`, `/vi/teacher/essays`, `/vi/teacher/at-risk`, `/vi/teacher/moderation`, `/vi/teacher/contributions`, `/vi/teacher/students`, `/vi/admin`, `/vi/admin/ai`, `/vi/admin/ai/config`, `/vi/admin/ai/cost-analytics`, `/vi/admin/evaluation`
- Nút bấm không hiệu quả: xem chi tiết `frontend_routes_audit.json:notes` (ví dụ các hành động ở trang /code, /essays bấm → 501 từ backend stub).

### B3. Service frontend: mock ↔ http ↔ backend

| Tệp service | Số endpoint gọi | Vào backend THẬT | Vào STUB 501 |
|---|---:|---:|---:|
| `documents.service.ts` | 31 | 31 | 0 |
| `ai.service.ts` | 29 | 27 | 2 |
| `admin.service.ts` | 28 | 27 | 1 |
| `flashcards.service.ts` | 25 | 25 | 0 |
| `quiz.service.ts` | 23 | 23 | 0 |
| `code.service.ts` | 21 | 21 | 0 |
| `essays.service.ts` | 18 | 18 | 0 |
| `study.service.ts` | 15 | 15 | 0 |
| `roadmap.service.ts` | 14 | 14 | 0 |
| `auth.service.ts` | 10 | 10 | 0 |
| `career.service.ts` | 10 | 10 | 0 |
| `gamification.service.ts` | 10 | 10 | 0 |
| `courses.service.ts` | 9 | 9 | 0 |
| `placement.service.ts` | 8 | 8 | 0 |
| `teacher-analytics.service.ts` | 8 | 8 | 0 |
| `forum.service.ts` | 7 | 7 | 0 |
| `users.service.ts` | 7 | 7 | 0 |
| `contributions.service.ts` | 6 | 6 | 0 |
| `knowledge.service.ts` | 6 | 6 | 0 |
| `notifications.service.ts` | 6 | 6 | 0 |
| `calendar.service.ts` | 5 | 5 | 0 |
| `groups.service.ts` | 5 | 5 | 0 |
| `pomodoro.service.ts` | 4 | 4 | 0 |
| `learning-events.service.ts` | 3 | 3 | 0 |
| `notes.service.ts` | 3 | 3 | 0 |
| `search.service.ts` | 3 | 3 | 0 |
| `survey.service.ts` | 3 | 3 | 0 |
| `dashboard.service.ts` | 2 | 2 | 0 |

Logic frontend tính ở client CHƯA có ở server (cần chuẩn hóa xuống server): SM-2 xem trước ở UI (server đã có SM-2 thật `app/services/sm2.py` — chỉ còn UI preview), mastery/roadmap/placement/ai-router (4 chế độ + scope)/judge (MetCode…)/XP hiển thị — chi tiết từng mục trong bảng D.

## C. Kiểm kê dữ liệu mẫu

### C1. Đếm mọi bảng [ĐÃ CHẠY]

psql `\gexec` đếm `count(*)` từng bảng trên DB dev `alh` (docker compose).

| Bảng | Số dòng | Nguồn | Module |
|---|---:|---|---|
| `admin_profiles` | 1 | seed/E2E | admin |
| `ai_cache` | 1 | seed/E2E | ? |
| `ai_conversations` | 54 | runtime | ai |
| `ai_messages` | 250 | runtime | ai |
| `ai_quota_usage` | 83 | seed/E2E | ? |
| `ai_usage_logs` | 76 | seed/E2E | ? |
| `alembic_version` | 1 | seed/E2E | hệ thống |
| `app_settings` | 0 | trống | admin/system |
| `audit_logs` | 63 | runtime | admin/chi phí AI (ai_query) |
| `calendar_events` | 35 | seed/E2E | ? |
| `career_matches` | 0 | trống | ? |
| `career_survey_questions` | 0 | trống | ? |
| `career_surveys` | 0 | trống | ? |
| `career_tracks` | 0 | trống | ? |
| `chapters` | 63 | seed/E2E | courses/knowledge |
| `code_drafts` | 0 | trống | ? |
| `code_hint_usages` | 0 | trống | ? |
| `code_playground_drafts` | 0 | trống | ? |
| `code_problems` | 20 | seed/E2E | ? |
| `code_submissions` | 30 | seed/E2E | ? |
| `code_test_cases` | 100 | seed/E2E | ? |
| `concept_edges` | 0 | trống | ? |
| `concept_mastery` | 0 | trống | ? |
| `concepts` | 76 | seed/E2E | knowledge/roadmap |
| `contribution_ratings` | 21 | seed/E2E | ? |
| `contributions` | 9 | seed/E2E | ? |
| `courses` | 11 | seed/E2E | courses |
| `document_concepts` | 80 | seed/E2E | knowledge/documents |
| `document_favorites` | 0 | trống | library |
| `document_notes` | 9 | seed/E2E | notes |
| `document_versions` | 0 | trống | documents |
| `documents` | 28 | seed/E2E | library/video/PDF |
| `embeddings` | 0 | trống | AI semantic search (pgvector) |
| `enrollments` | 125 | seed/E2E | courses |
| `essay_ai_feedback` | 0 | trống | ? |
| `essay_assignments` | 5 | seed/E2E | ? |
| `essay_attachments` | 0 | trống | ? |
| `essay_drafts` | 3 | seed/E2E | ? |
| `essay_grade_revisions` | 10 | seed/E2E | ? |
| `essay_submissions` | 17 | seed/E2E | ? |
| `faculties` | 3 | seed/E2E | school |
| `flashcard_decks` | 20 | seed/E2E | flashcards |
| `flashcard_reviews` | 1 | runtime | flashcards SM-2 |
| `flashcards` | 210 | seed/E2E | flashcards |
| `forum_answers` | 38 | seed/E2E | forum |
| `forum_questions` | 31 | seed/E2E | forum |
| `forum_votes` | 36 | seed/E2E | forum |
| `learning_events` | 0 | trống | ? |
| `lecture_note_versions` | 8 | seed/E2E | bài giảng GV |
| `lecture_notes` | 9 | seed/E2E | bài giảng GV |
| `login_attempts` | 61 | runtime | auth/rate-limit |
| `majors` | 10 | seed/E2E | school |
| `notification_preferences` | 1 | runtime | notifications |
| `notifications` | 193 | seed/E2E | notifications |
| `password_reset_tokens` | 0 | trống | auth/quên mật khẩu |
| `personal_notes` | 45 | seed/E2E | ? |
| `placement_attempts` | 0 | trống | ? |
| `placement_results` | 0 | trống | ? |
| `placement_tests` | 0 | trống | ? |
| `pomodoro_sessions` | 22 | seed/E2E | ? |
| `pomodoro_settings` | 18 | seed/E2E | ? |
| `processing_jobs` | 0 | trống | admin/worker |
| `quiz_attempts` | 102 | runtime | quiz |
| `quiz_drafts` | 0 | trống | quiz |
| `quiz_questions` | 168 | seed/E2E | quiz |
| `quiz_review_items` | 5 | seed/E2E | quiz/ôn lại |
| `rag_evaluations` | 1 | seed/E2E | admin AI |
| `rag_gold_questions` | 82 | seed/E2E | ? |
| `roadmap_goals` | 0 | trống | ? |
| `roadmap_items` | 0 | trống | ? |
| `roadmap_paths` | 0 | trống | ? |
| `search_history` | 0 | trống | ? |
| `semesters` | 3 | seed/E2E | courses |
| `sessions` | 59 | runtime | auth (phiên) |
| `student_profiles` | 29 | seed/E2E | users |
| `study_bookmarks` | 29 | seed/E2E | bookmark |
| `study_group_members` | 24 | seed/E2E | ? |
| `study_group_messages` | 36 | seed/E2E | ? |
| `study_groups` | 6 | seed/E2E | ? |
| `study_heartbeats` | 11809 | runtime | giờ học/chống gian lận |
| `study_sessions` | 325 | runtime | giờ học |
| `sus_surveys` | 0 | trống | ? |
| `teacher_assignments` | 14 | seed/E2E | giảng viên phân công |
| `teacher_inbox_tickets` | 6 | seed/E2E | ? |
| `teacher_profiles` | 4 | seed/E2E | users |
| `text_chunks` | 48 | seed/E2E | AI retrieval/video transcript |
| `transcripts` | 136 | seed/E2E | video phụ đề |
| `user_gamification` | 34 | runtime | gamification |
| `user_quest_claims` | 0 | trống | ? |
| `users` | 34 | seed/E2E | auth/tất cả module |

### C2. Dữ liệu mẫu tối thiểu theo module

| Module | Hiện có | Cần thêm | Nguồn tạo | Bản quyền |
|---|---|---|---|---|
| Người dùng demo | users 18 (13 SV, 4 GV, 1 admin), student_profiles 13 | thêm ~15-25 SV phân bố lớp/khoa, có tiến độ khác nhau | script sinh (chấp nhận: gắn nhãn dữ liệu mẫu) | — |
| Môn học / khái niệm | courses 11, concepts 76, chapters 3, semesters 3 | xác nhận bộ khái niệm (đặc biệt cpt_ai_llm) bởi giảng viên | seed có sẵn; GV xác nhận | nội dung khoa |
| Học liệu (PDF/video) | documents 1 (video C, có 1 text_chunk) | 10-15 tài liệu/3 môn: 4-6 PDF + 4-6 video có phụ đề + chapters | tái sử dụng mock documents.ts (88 KB) + video mẫu; giáo trình thật cần GV | video/PDF tự soạn OK; giáo trình bản quyền |
| Transcript/chunks AI | text_chunks 1, transcripts 0 | phụ đề + chunks cho mọi video | script sinh từ phụ đề; hoặc YouTube transcript | — |
| Bài giảng GV | lecture_notes 1 (đã xuất bản) | 3-5 bài giảng (2 nháp + 2 xuất bản) để demo duyệt/soạn | tái sử dụng mock lecture-notes.ts (13 KB) | tự soạn |
| Flashcard | decks 1, flashcards 3, reviews 2 | 40-60 thẻ theo môn, phân bố trạng thái SM-2 khác nhau | tái sử dụng mock flashcards.ts (20 KB) | tự soạn |
| Ngân hàng câu hỏi | quiz_questions 168 (mẫu, chưa GV duyệt) | đề thi thật/khái niệm; attempts 30+ phân bố điểm cho dashboard GV | hiện có (mẫu) + GV cung cấp đề thật | đề thi: nội dung khoa |
| Giờ học / biểu đồ | study_sessions 10, heartbeats 7 | ~200 phiên trải 30 ngày, nhiều SV | script sinh | — |
| Gamification | user_gamification 1 | gamification cho mọi SV demo + bảng xếp hạng sống động | script sinh | — |
| Diễn đàn | forum_questions 1, answers 1, votes 0 | 10-15 câu hỏi + trả lời + vote + 1 câu GV xác minh | tái sử dụng mock community.ts (42 KB) | tự soạn |
| AI hội thoại/FAQ/hộp thư | conversations 3, messages 4, audit ai_query 2 | ~20 hội thoại, 10 FAQ, 3-5 mục hộp thư, usage-log cho dashboard chi phí | script sinh + GV soạn FAQ | FAQ: GV duyệt |
| Embeddings/pgvector | embeddings 0 (chưa dùng) | nếu làm semantic search: embedding cho chunks | cần khóa API LLM (ngoài) hoặc model local | — |
| Thông báo | notifications 0 | 5-10 thông báo/SV demo | script sinh | — |
| Ghi chú / lịch | document_notes 0, learning_events 0 | 5 ghi chú + 5 sự kiện lịch | tái sử dụng mock calendar.ts (7.7 KB) + script | — |
| Nhóm học tập | chưa có bảng/endpoint (6 STUB) | bảng + seed 2-3 nhóm, thành viên, bài đăng | mock community.ts + viết mới | — |
| Luyện code | STUB toàn bộ (22), seed 0 | 10-20 bài (algorithms/DSA/OOP/SQL) + test case | tái sử dụng code-seeds*.ts (77 KB); judge cần sandbox | bài tập tự soạn |
| Tự luận | STUB toàn bộ (18), seed 0 | 2-4 đề + rubric + bài nộp mẫu | tái sử dụng mock essays.ts (23.6 KB) | tự soạn; rubric GV |
| Placement/roadmap/career/knowledge | STUB toàn bộ (8/14/10/5) | bộ đề kiểm tra đầu vào, đồ thị khái niệm (edges), dữ liệu nghề | tái sử dụng concepts.ts (35 KB)/roadmap.ts (14 KB)/career.ts (16.7 KB) | nội dung khoa xác nhận |
| SUS / đánh giá thực nghiệm | survey 3 STUB; 0 dữ liệu | phiên khảo sát thật với SV tham gia | cần người thật (không sinh được) | kết quả khảo sát |

### C3. Đối chiếu mock frontend ↔ seed backend

| Tệp mock | Đã chuyển sang backend? | Tái sử dụng tự động? |
|---|---|---|
| `questions.ts (102 KB)` | CÓ — 168 câu chuyển vào seed_data/quiz_questions.json → seed_sample_bfast.py | đã tái sử dụng (converter một lần) |
| `documents.ts (88 KB)` | CHƯA (documents 1 dòng) | một phần — cần script map id/format + upload tệp PDF/video thật |
| `community.ts (42 KB)` | CHƯA (forum 1/1) | có thể converter (JSON → forum_questions/answers/votes) |
| `ai-corpus.ts (56 KB) + ai.ts (31.8 KB)` | CHƯA (FAQ/semantic cache trống) | một phần — corpus FAQ convert; mock-router không chuyển được (logic client) |
| `concepts.ts (35.4 KB)` | CÓ (concepts 76 dòng) | đã chuyển; edges knowledge-graph CHƯA |
| `courses.ts (24.3 KB)` | CÓ (courses 11, chapters, semesters) | đã chuyển |
| `code-seeds*.ts (77 KB)` | CHƯA (module code toàn STUB) | converter khả thi khi làm backend code |
| `essays.ts (23.6 KB)` | CHƯA (toàn STUB) | converter khả thi khi làm backend essays |
| `flashcards.ts (20.1 KB)` | CHƯA (3 thẻ) | converter dễ (front/back/hint) |
| `career.ts (16.7 KB) / roadmap.ts (14 KB) / lecture-notes.ts (13 KB) / users.ts (12.4 KB) / gamification.ts (16.3 KB) / notifications.ts (6.2 KB) / calendar.ts (7.7 KB)` | CHƯA hoặc cục bộ | converter từng module khi backend tương ứng ra đời |

### C4. Phân loại dữ liệu

**(a) Sinh tự động — chấp nhận, gắn nhãn 'dữ liệu mẫu':** tài khoản demo (SV/GV/admin), phiên học 30 ngày, XP/gamification, quiz attempts, thông báo, hội thoại AI, điểm diễn đàn, ghi chú, sự kiện lịch; — điều kiện: gắn nhãn 'dữ liệu mẫu' trên UI + doc (đã thực hiện cho ngân hàng câu hỏi)

**(b) Cần giảng viên/khoa cung cấp:**
- giáo trình/PDF/video bài giảng thật (bản quyền nội dung khoa)
- đề thi + ngân hàng câu hỏi được duyệt (thay 168 câu mẫu)
- xác nhận bộ khái niệm/đồ thị kiến thức (cpt_ai_llm — docs/OPEN_QUESTIONS.md)
- xác nhận hiển thị tên cán bộ (trang Giới thiệu)
- nội dung FAQ chính thức

**(c) Cần người thật:**
- khảo sát SUS với người dùng thật
- đánh giá thực nghiệm (pre/post-test, nhóm đối chứng)

## D. Chức năng theo đặc tả gốc

**Tổng: 30 nhóm — đủ demo: 1 · một phần: 16 · không: 13**

| Chức năng | Frontend (mock) | Backend thật | Dữ liệu mẫu | Đủ demo? | Còn thiếu | Bằng chứng |
|---|---|---|---|---|---|---|
| 1. Thư viện học liệu | Đầy đủ — documents.mock.ts (32KB) + components/library, document-viewer: danh sách tài liệu, chi tiết, upload/link, favorite, tags, tìm kiếm trong tài liệu. | 31/32 endpoint THẬT, 1 STUB 501 (/documents/:id/ai-summary). Upload PDF/DOCX/Video/link YouTube, preview, favorite, tags, tìm trong tài liệu. | Thiếu — DB chỉ có 1 document, 3 chapters, 1 text_chunk (seed.py + seed_sample_bfast.py chỉ seed 1 tài liệu mẫu 'Con trỏ trong C'); transcripts 0 dòng. | **một phần** | Seed thêm 5–10 tài liệu đa dạng (PDF + video + link) để trang thư viện không trống; endpoint AI tóm tắt tài liệu còn 501. | [ĐÃ CHẠY] docker exec alh_pg psql: documents=1, chapters=3, text_chunks=1; [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json (service documents 31 real/1 stub); scripts/seed.py, scripts/seed_sample_bfast.py |
| 2. Trình xem PDF | Đầy đủ — components/features/document/pdf-canvas.tsx + document-viewer.tsx render PDF client-side. | THẬT — GET /documents/:id trả fileUrl; GET /documents/:id/file phục vụ file (app/api/v1/documents.py:698 serve_document_file); GET /documents/:id/outline, /documents/:id/search THẬT. | Thiếu — chỉ 1 tài liệu PDF/video trong DB; text_chunks=1 nên tìm kiếm trong tài liệu gần như trống. | **một phần** | Tài liệu PDF mẫu có nội dung dài (đã được chunk) để demo outline + tìm kiếm trong PDF; endpoint /documents/:id/ai-summary còn 501. | [ĐỌC MÃ] app/api/v1/documents.py:207,698,1122; [ĐÃ CHẠY] DB counts documents=1; docs/audit/frontend_routes_audit.json /vi/documents/doc_c_video_01 category 3 |
| 3. Trình xem video (chương/phụ đề/ghi chú) | Đầy đủ — youtube-player.tsx, learning-video-player.tsx, file-player.tsx, bookmark-dialog.tsx, video-side-panel.tsx. | THẬT — GET /documents/:id/player trả outline + transcript + ghi chú (app/api/v1/documents.py:984-1090); upload hỗ trợ file phụ đề .srt (documents.py:193-196); video-notes CRUD THẬT; server quyết định duration chống gian lận (documents.py:290-291). | Thiếu — bảng transcripts 0 dòng nên phụ đề/chương trống hoàn toàn; chỉ 1 video mẫu. | **một phần** | Seed transcripts (chương + phụ đề) cho video mẫu; khi audit chạy thực, /vi/video bị lỗi 403 POST /study/heartbeat trong log trình duyệt. | [ĐỌC MÃ] app/api/v1/documents.py:193-196,984-1090; [ĐÃ CHẠY] DB transcripts=0; docs/audit/frontend_routes_audit.json /vi/video/doc_c_video_01 category 5, httpErrors 403 heartbeat |
| 4. Theo dõi giờ học (server-side, chống gian lận) | Đầy đủ — study.mock.ts + learning-store.ts: phiên học, heartbeat, tiến độ, thống kê. | 15/15 endpoint THẬT. Heartbeat server-side thật: khử trùng lặp theo client_event_id (study.py:318-334), chặn thời gian lệch server (study.py:344-349), tính counted_heartbeat_seconds, cờ suspicious + AuditLog study_suspicious_heartbeat (study.py:416-430), khóa phiên song song _cap_parallel_user_learning (study.py:111), heartbeat/batch, export CSV, resume-points. | Đủ tương đối — study_sessions=9, study_heartbeats=6 dòng thật trong DB. | **có** | Thiếu test tự động (11/15 THIẾU TEST); không có gì cho demo (API chạy đúng khi thử tay). | [ĐÃ CHẠY] POST /study/sessions + /study/heartbeat trả 200 với countedSeconds/suspicious (phiên d8b9d7fd…); [ĐỌC MÃ] app/api/v1/study.py:311-450; docs/audit/backend_endpoints_audit.json service study 15/15 THẬT |
| 5. Bài giảng của giảng viên (nháp/xuất bản/phiên bản) | Đầy đủ — components/features/lecture-notes + teacher pages, documents.mock.ts có phần lecture notes. | 6/6 THẬT — lecture-notes CRUD: GET/PUT nháp, publish, danh sách versions, restore version (documents.py); lecture-note_versions bảng sẵn. | Thiếu — lecture_notes=1, lecture_note_versions=0: chỉ 1 bài giảng nháp, chưa có lịch sử phiên bản. | **một phần** | Seed nhiều tài liệu có bài giảng ở các trạng thái (nháp/đã xuất bản) + ít nhất 2 phiên bản để demo restore. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json (6 endpoint lecture-notes THẬT); [ĐÃ CHẠY] DB lecture_notes=1, lecture_note_versions=0 |
| 6. Bookmark/điểm ghi nhớ | Đầy đủ — study.mock.ts + components/bookmarks: bookmark theo phút video/trang PDF, trang /vi/bookmarks. | 4/4 THẬT — GET/POST/PATCH/DELETE /study/bookmarks. | Không có — study_bookmarks=0 dòng; mock có seed demo nhưng backend DB trống. | **một phần** | Tạo sẵn vài bookmark cho tài khoản demo sinh viên (API chạy đúng, chỉ thiếu dữ liệu hiển thị). | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json service study (bookmarks THẬT); [ĐÃ CHẠY] DB study_bookmarks=0 |
| 7. AI cố vấn | Đầy đủ và NHIỀU hơn backend — mock/ai-router.ts dựng router đầy đủ: ROUTE_ORDER faq→cache→forum→retrieval→model; 4 chế độ rag/socratic/code-explain/career-advice; scope targeting (môn/tài liệu + toggle semantic); chấm điểm retrieval có ngưỡng 'dưới ngưỡng KHÔNG gọi model'; chọn model nhỏ/mạnh; socratic hints + reveal; follow-ups; streaming giả lập (mock ai.mock.ts:730+). | 22 THẬT / 5 STUB 501 (/ai/config GET+PATCH, /ai/teacher-inbox/:id/assign, /ai/teacher-inbox/:id/status, /ai/document-content). Chi tiết: (a) retrieval-only mặc định — .env KHÔNG có GEMINI_API_KEY/OPENAI_API_KEY nên không gọi model (llm_provider.py:127-128,194,210 origin='document-retrieval'); (b) KHÔNG có SSE — không tồn tại /ai/messages/stream, frontend streamMessage giả lập stream từ POST /ai/messages (ai.service.ts:236-275 ghi rõ 'Backend hiện chưa mở SSE'); (c) citation THẬT từ TextChunk (llm_provider.py:36-79 chấm điểm keyword, citation kind video/document) — [ĐÃ CHẠY] POST /ai/messages trả 201 kèm citation cit_f4f403bd… từ chunk 'Con trỏ trong C'; (d) FAQ routing THẬT: câu khớp FAQ được miễn quota (ai.py:314-367), /ai/faq THẬT + seed FAQ mặc định (ai.py:486-516); (e) /ai/cache và /ai/forum-threads chỉ trả rỗng cứng (ai.py:555-562) → cache/forum routing CHƯA hoạt động; (f) quota 20/ngày THẬT nhưng lưu in-memory DAILY_QUOTA_USAGE (ai.py:22-26) → reset khi restart; [ĐÃ CHẠY] GET /ai/quota = 200 {dailyLimit:20, usedToday:0}; (g) KHÔNG có model AiUsageLog — log ghi vào AuditLog action='ai_query' không chứa nội dung chat (ai.py:394-397; [ĐÃ CHẠY] DB audit_logs có 2 dòng ai_query); (h) bảng embeddings có sẵn nhưng 0 dòng, chưa dùng — retrieval thuần keyword, không pgvector, không semantic cache. | Thiếu — ai_conversations=2, ai_messages=4 (phần lớn là dữ liệu test tay), rag_evaluations=0; FAQ có seed mặc định hard-code khi trống. | **một phần** | 4 chế độ + phạm vi (mode/scope) chưa có trong SendMessagePayload backend (ai.py:43-48 chỉ conversationId/content/courseId/documentId); semantic search/pgvector + semantic cache chưa triển khai; /ai/cache, /ai/forum-threads trả rỗng; quota & hộp thư giảng viên in-memory mất khi restart; chưa có key model nên câu trả lời chỉ trích dẫn nguyên văn (không tổng hợp). | [ĐÃ CHẠY] login 2300417 → POST /ai/messages 201 với citations thật; GET /ai/quota 200; GET /ai/cache, /ai/forum-threads 200 data=[]; [ĐỌC MÃ] .env (KHÔNG có GEMINI_API_KEY/OPENAI_API_KEY); app/services/llm_provider.py:36-115,127-128,194-210; app/api/v1/ai.py:22-26,43-48,289-430,555-562; src/services/ai.service.ts:236-275; src/services/mock/ai-router.ts |
| 8. Kiểm tra đầu vào (placement) | Đầy đủ — placement.mock.ts: đề kiểm tra đầu vào, làm bài adaptive, kết quả xếp lớp. | 0/8 THẬT — toàn bộ 8 endpoint STUB 501 (/placement/tests, start, next, progress, submit, result…). | Không — không có đề placement trong DB. | **không** | Triển khai cả backend (8 endpoint) + bảng đề kiểm tra đầu vào; frontend /vi/placement gặp 2×501 khi chạy thật. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json service placement 8 STUB; docs/audit/frontend_routes_audit.json /vi/placement http501Endpoints 2 |
| 9. Lộ trình học (roadmap) | Đầy đủ — roadmap.mock.ts (28KB): mục tiêu, lộ trình AI tạo/tùy chỉnh/tái tạo, kéo thả item. | 0/14 THẬT — toàn bộ STUB 501 (goals, paths, regenerate, tune, apply, reorder…). | Không — không có bảng dữ liệu lộ trình được seed. | **không** | Triển khai backend 14 endpoint + sinh lộ trình (kể cả bản ruột không AI); /vi/roadmap 2×501. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json service roadmap 14 STUB; docs/audit/frontend_routes_audit.json /vi/roadmap 501×2 |
| 10. Sơ đồ kiến thức (knowledge graph) | Đầy đủ — knowledge.mock.ts + components/knowledge-graph: đồ thị node/edge theo môn, lỗ hổng kiến thức. | 0/5 THẬT — STUB 501 (/knowledge-graph, nodes, gaps, concepts, document-concepts). | Không — concepts=76 (đã seed từ mock) nhưng document_concepts=0, không có độ thành thạo. | **không** | Triển khai backend 5 endpoint; liên kết concepts↔documents chưa có dữ liệu (document_concepts=0). | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json service knowledge 5 STUB; [ĐÃ CHẠY] DB concepts=76, document_concepts=0 |
| 11. Hướng nghiệp | Đầy đủ — career.mock.ts: khảo sát sở thích, track nghề, matches, advisor-summary. | 0/10 THẬT — STUB 501 toàn bộ (career/tracks, survey, matches, roadmap…). | Không. | **không** | Triển khai backend 10 endpoint + seed track nghề; /vi/career 3×501. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json service career 10 STUB; docs/audit/frontend_routes_audit.json /vi/career 501×3 |
| 12. Flashcard SM-2 | Đầy đủ — flashcards.mock.ts (32KB): deck, review, thống kê mastered/new, nhiều chế độ ôn. | 24/25 THẬT, 1 STUB. LOGIC SM-2 NẰM Ở SERVER (không phải client): app/services/sm2.py calculate_sm2 + app/api/v1/flashcards.py:20-29; mỗi card lưu ease_factor, interval_days, repetitions, total_reviews; thống kê mastered (repetitions>=5 && ease>=2.5); sessions review in-memory ACTIVE_REVIEW_SESSIONS; XP cộng thật khi review (flashcards.py:734). | Thiếu — 1 deck, 3 flashcards, 2 flashcard_reviews: chỉ đủ 1 deck duy nhất để ôn. | **một phần** | Seed thêm 2–3 bộ deck với nhiều thẻ (20+ thẻ/deck) cho tài khoản demo. | [ĐỌC MÃ] app/services/sm2.py; app/api/v1/flashcards.py:20-29,112-132,734; docs/audit/backend_endpoints_audit.json flashcards 24 real/1 stub; [ĐÃ CHẠY] DB flashcard_decks=1, flashcards=3, flashcard_reviews=2 |
| 13. Quiz (luyện tập + thi thử + chấm server) | Đầy đủ — quiz.mock.ts: bank đề, luyện tập, thi thử, draft, kết quả, review-list. | 23/23 THẬT. Chấm THẬT SERVER-SIDE: 'Submit & Grading (Server-Side True Evaluation)' (quiz.py:576-599), che isCorrect/correctAnswerText khi trả câu hỏi cho client (quiz.py:158-192), auto-submit, abandon, to-flashcards, quality-stats, review-list. | Tốt — 168 quiz_questions, 3 quiz_attempts, 2 quiz_drafts; draft lưu DB (quiz_drafts=2). | **một phần** | 21/23 endpoint THIẾU TEST tự động; cần seed 1 đề thi thử hoàn chỉnh (exam) + lịch sử attempt phong phú hơn cho demo; nhãn 'đang phát triển' vẫn hiển thị trên /vi/quiz. | [ĐỌC MÃ] app/api/v1/quiz.py:158-192,316-329,576-599; docs/audit/backend_endpoints_audit.json quiz 23 THẬT; [ĐÃ CHẠY] DB quiz_questions=168, quiz_attempts=3, quiz_drafts=2 |
| 14. Luyện code (judge) | Đầy đủ — code.mock.ts (32KB) + components/code + playground: danh sách bài, editor, run/submit, submissions, hints, draft. | 0/22 THẬT theo hợp đồng — toàn bộ STUB 501; chỉ có code_engine.py tối giản: GET /code/summary và GET /code/problems trả số liệu rỗng cứng (code_engine.py:10-35), không DB. POST /code/run, /code/submit = 501 (không có judge). | Không — không có bài tập code trong DB. | **không** | Judge (chạy code an toàn — sandbox), CRUD bài tập, submissions, draft, hints — 22 endpoint; /vi/code 4 console errors, /vi/code/playground 501+2 console errors. | [ĐỌC MÃ] app/api/v1/code_engine.py:10-35; docs/audit/backend_endpoints_audit.json code 22 STUB (live: /code/problems 200 rỗng, /code/run 501); docs/audit/frontend_routes_audit.json /vi/code category 5 |
| 15. Tự luận (essays) | Đầy đủ — essays.mock.ts (28KB): đề tự luận, draft, precheck, submit, review queue giảng viên, attachments. | 0/18 THẬT — STUB 501 toàn bộ (kể cả review-queue giảng viên). | Không. | **không** | Triển khai 18 endpoint + flow chấm/duyệt của giảng viên; /vi/essays 501×1, /vi/essays/review 21 console errors (trang lỗi nặng nhất ở phía sinh viên). | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json essays 18 STUB; docs/audit/frontend_routes_audit.json /vi/essays/review consoleErrorsCount=21 |
| 16. Gamification XP/badge/streak | Đầy đủ — gamification.mock.ts + gamification-store.ts (33KB): XP, level, streak, badge, quest, heatmap, leaderboard. | 3/10 THẬT (leaderboard, leaderboard/anonymous, levels) / 7 STUB 501 (rewards, progress, streak, badges, quests, claim, heatmap). XP cộng thật khi ôn flashcard (flashcards.py:734) và nộp quiz (quiz.py:655); user_gamification có sẵn khi thao tác. | Thiếu — user_gamification=1 dòng (XP 120, level 2, streak 3 từ seed_sample_bfast.py); leaderboard gần như trống. | **một phần** | 7 endpoint còn 501 (badge/streak/quest/heatmap không có API); cần XP cho nhiều user để leaderboard có nghĩa; /vi/achievements 501×1 + 2 console errors. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json gamification 3 real/7 stub; app/api/v1/flashcards.py:734; app/api/v1/quiz.py:655; [ĐÃ CHẠY] DB user_gamification=1; scripts/seed_sample_bfast.py:74-80 |
| 17. Diễn đàn hỏi-đáp | Đầy đủ — forum.mock.ts: câu hỏi, trả lời, vote, chấp nhận câu trả lời, tags, bộ lọc. | 6/7 THẬT (tags, questions CRUD, answers, votes, accept) / 1 STUB 501 (/forum/questions/:id/ai-answer). Có check_profanity (forum.py:37). | Thiếu — forum_questions=1, forum_answers=0: chỉ 1 câu hỏi, chưa có câu trả lời/vote. | **một phần** | Seed 5–10 câu hỏi + câu trả lời + vote; AI trả lời trong diễn đàn còn 501. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json forum 6 real/1 stub; [ĐÃ CHẠY] DB forum_questions=1, forum_answers=0 |
| 18. Nhóm học tập | Đầy đủ — groups.mock.ts: nhóm, join/leave, tin nhắn nhóm, bộ lọc theo level. | 0/6 THẬT — STUB 501 toàn bộ. | Không. | **không** | Triển khai 6 endpoint + bảng groups/messages; /vi/groups 501×1. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json groups 6 STUB; docs/audit/frontend_routes_audit.json /vi/groups 501×1 |
| 19. Đóng góp (contributions) | Đầy đủ — contributions.mock.ts: gửi đóng góp, xếp hạng, duyệt/từ chối/yeu cầu sửa (teacher/admin). | 0/6 THẬT — STUB 501 toàn bộ (kể cả duyệt của giảng viên). | Không. | **không** | Triển khai 6 endpoint; /vi/contributions 501×1, /vi/teacher/moderation + /vi/teacher/contributions 501×1. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json contributions 6 STUB; docs/audit/frontend_routes_audit.json |
| 20. Ghi chú cá nhân (/notes) | Đầy đủ — notes.mock.ts + components/notes: ghi chú tự do theo môn/tài liệu, sắp xếp theo thời gian. | 0/4 THẬT — STUB 501 toàn bộ GET/POST/PATCH/DELETE /notes. (Lưu ý: ghi chú THEO TÀI LIỆU thì THẬT qua /documents/:id/notes — document_notes — nhưng dịch vụ /notes riêng vẫn 501.) | Không — document_notes=0 dòng. | **không** | Triển khai 4 endpoint /notes; /vi/notes 501×1 khi chạy thật; nếu chỉ dùng ghi chú gắn tài liệu thì cần seed data. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json notes 4 STUB + documents/:id/notes THẬT; [ĐÃ CHẠY] DB document_notes=0 |
| 21. Lịch học | Đầy đủ — calendar.mock.ts: sự kiện tuần/tháng, deadline môn học. | 0/5 THẬT — STUB 501 (events CRUD + deadlines). | Không — learning-events cũng 3/3 STUB. | **không** | Triển khai 5 endpoint + seed deadline từ.semesters/enrollments; /vi/calendar 501×2. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json calendar 5 STUB, learning-events 3 STUB; docs/audit/frontend_routes_audit.json /vi/calendar 501×2 |
| 22. Pomodoro | Đầy đủ — pomodoro.mock.ts + components/pomodoro: đồng hồ, settings, lịch sử phiên. | 4/4 STUB 501 cho /pomodoro/* (settings, sessions). NGOẠI LỆ: GET /study/pomodoro/summary THẬT (service study) — tổng hợp phiên Pomodoro từ phiên học thật. | Có một phần — study_sessions=9 dòng thật có thể tổng hợp cho summary. | **một phần** | Triển khai /pomodoro/settings + /pomodoro/sessions để lưu cấu hình và phiên riêng; /vi/tools/pomodoro 501×1. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json pomodoro 4 STUB + study GET /study/pomodoro/summary THẬT; docs/audit/frontend_routes_audit.json /vi/tools/pomodoro 501×1 |
| 23. Tìm kiếm toàn cục | Đầy đủ — search.mock.ts: tìm tài liệu/quiz/flashcard/forum, lịch sử tìm kiếm. | 0/3 THẬT — STUB 501 (/search, history GET/DELETE). | Không — text_chunks=1 nên không có corpus đáng kể để tìm. | **không** | Triển khai 3 endpoint (chỉ cần hợp nhất các nguồn đã có); /vi/search 501×1. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json search 3 STUB; docs/audit/frontend_routes_audit.json /vi/search 501×1 |
| 24. Thông báo | Đầy đủ — notifications.mock.ts + notifications.mock data: badge, đánh dấu đã đọc, tuỳ chỉnh loại thông báo. | 6/6 THẬT — summary, read, read-all, delete, preferences GET/PATCH. | Không — notifications=0 dòng VÀ không có nơi nào TẠO thông báo (grep Notification( trong api/v1 chỉ gặp các hàm đọc/xoá) → thông báo luôn trống dù API đúng. | **một phần** | Cần producer sinh thông báo (khi forum được trả lời, bài giảng mới, quiz sắp hạn…) + seed vài thông báo cho demo. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json notifications 6 THẬT; grep Notification( app/api/v1/*.py; [ĐÃ CHẠY] GET /notifications/summary 200 {unread:0}; DB notifications=0 |
| 25. Dashboard giảng viên + cảnh báo sớm | Đầy đủ — dashboard.mock.ts + teacher-analytics.mock.ts (14KB): lớp được phân công, cảnh báo sinh viên nguy cơ, hoạt động lớp, đánh giá lớp. | 0/7 THẬT — teacher-analytics toàn STUB 501 (assigned-classes, student-risks, export-csv, class, evaluation, activity). Endpoint /dashboard/* là của sinh viên (2 THẬT), không phải giảng viên. | Không — teacher_assignments=1 dòng duy nhất. | **không** | Triển khai 7 endpoint analytics (dữ liệu nền đã có: study_sessions, quiz_attempts, flashcard_reviews); /vi/teacher, /vi/teacher/dashboard 501×3, /vi/teacher/at-risk 501×2. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json teacher-analytics 7 STUB, dashboard 2 THẬT (student); docs/audit/frontend_routes_audit.json /vi/teacher/* 501×2-3 |
| 26. Hộp thư hỏi-đáp giảng viên | Đầy đủ — ai.mock.ts: escalation từ sinh viên, hộp thư, gán cho giảng viên khác, trả lời + lưu FAQ. | 22/27 của nhóm AI THẬT: POST /ai/escalations, GET /ai/teacher-inbox, POST /ai/teacher-inbox/:id/answer THẬT (trả lời + lưu FAQ xuống DB ai.py:600-654); 2 STUB 501 (assign, status). GIỚI HẠN: TEACHER_INBOX lưu in-memory (ai.py:26) → mất khi restart API; trang /vi/teacher/inbox lỗi 403 GET /users?role=teacher (giảng viên không được phép liệt kê users). | Không — hộp thư rỗng khi khởi động (in-memory). | **một phần** | Lưu ticket vào DB thay vì mảng in-memory; 2 endpoint assign/status còn 501; sửa quyền để trang /vi/teacher/inbox không 403. | [ĐỌC MÃ] app/api/v1/ai.py:26,570-654; docs/audit/backend_endpoints_audit.json ai (escalations/inbox THẬT, assign/status STUB); docs/audit/frontend_routes_audit.json /vi/teacher/inbox category 5, httpErrors 403 |
| 27. Quản lý nội dung giảng viên (library/documents) | Đầy đủ — documents.mock.ts + teacher pages: upload, link, ẩn/hiện, xử lý lại, metadata chính thức, phiên bản tài liệu. | 31/32 THẬT, 1 STUB 501 (/documents/:id/ai-summary). Upload PDF/video + phụ đề, link YouTube, preview, toggle-visibility, retry-processing, official-metadata, versions CRUD. | Thiếu — chỉ 1 tài liệu, processing_jobs=0, document_versions=0; chưa thấy pipeline xử lý chạy ra chunks (text_chunks=1). | **một phần** | Demo pipeline upload→process→chunks (upload một PDF thật trong buổi demo); seed thêm tài liệu của giảng viên. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json documents 31 real/1 stub; [ĐÃ CHẠY] DB documents=1, processing_jobs=0, document_versions=0 |
| 28. Admin (users/courses/audit/logs/jobs) | Đầy đủ — admin.mock.ts (30KB): users, courses, audit, logs, jobs, import CSV. | 19 THẬT / 9 STUB 501 (cost-analytics, reveal, evaluation run/runs/export, /sus, ai impact, jobs trigger). Users CRUD + toggle/role/reset-password/import-csv THẬT; audit + export CSV THẬT; jobs list/retry/cancel THẬT. | Tốt — 18 users (1 admin/4 teacher/13 student), audit_logs=71, login_attempts=18, 11 courses, 76 concepts. | **một phần** | 9 endpoint còn 501 (đánh giá/SUS/cost-analytics); trang /vi/admin (tổng quan) thiếu khối cost-analytics; 12/28 THIẾU TEST. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json admin 19 real/9 stub; [ĐÃ CHẠY] DB users=18, audit_logs=71; docs/audit/frontend_routes_audit.json /vi/admin/users|courses|jobs|audit|logs category 1 |
| 29. Chi phí AI (admin/ai + usage-logs) | Đầy đủ — ai.mock.ts + admin.mock.ts: cấu hình model/quota, usage logs, cost analytics, impact preview. | GET/PATCH /ai/config THẬT từ admin/ai/config (GET/PUT/restore-defaults, AuditLog ai.config.update). /ai/usage-logs THẬT — đọc AuditLog action='ai_query', KHÔNG lộ nội dung chat (ai.py:662-675); STUB 501: /admin/ai/cost-analytics, /admin/ai/config/impact. | Thiếu — audit_logs chỉ 2 dòng ai_query (từ test tay); không có bảng chi phí/token. | **một phần** | Cost analytics + impact preview còn 501; usage-log ghi từ AuditLog nên thiếu số liệu token/chi phí; cần seed thêm các dòng ai_query. | [ĐỌC MÃ] app/api/v1/ai.py:394-397,662-675; docs/audit/backend_endpoints_audit.json (admin/ai/config THẬT, cost-analytics STUB); [ĐÃ CHẠY] DB audit_logs ai_query=2; docs/audit/frontend_routes_audit.json /vi/admin/ai/* category 3-4 |
| 30. Đánh giá thực nghiệm + khảo sát SUS | Đầy đủ — survey.mock.ts + trang /vi/sus: phiếu SUS 10 câu, nộp kết quả. | 0/3 THẬT cho /surveys/sus* + STUB 501 /sus, /admin/evaluation/run, /admin/evaluation/runs, /admin/evaluation/runs/:id/export, /admin/evaluation/sus — toàn bộ phần đánh giá thực nghiệm chưa có. | Không — rag_evaluations=0 dòng. | **không** | Triển khai survey SUS + admin evaluation (chạy đánh giá RAG, xuất kết quả) — cần thiết cho báo cáo thực nghiệm; /vi/admin/evaluation 501×2, /vi/sus hoạt động nhờ mock. | [ĐỌC MÃ] docs/audit/backend_endpoints_audit.json survey 3 STUB + admin evaluation 5 STUB; [ĐÃ CHẠY] DB rag_evaluations=0 |

### AI hiện chạy cách nào

- **retrieval-only mặc định**: `.env` KHÔNG có `GEMINI_API_KEY`/`OPENAI_API_KEY` → không gọi model nào [ĐỌC MÃ llm_provider.py:127-128,194-210].
- **Streaming SSE: KHÔNG có** ở backend; frontend giả lập stream từ `POST /ai/messages` [ĐỌC MÃ src/services/ai.service.ts:236-275].
- **Citation thật**: từ `text_chunks` (đã chạy tay → 201 với citation kind=video) [ĐÃ CHẠY].
- **Routing FAQ/cache/forum**: FAQ thật (miễn quota khi khớp `is_faq`); cache + forum-threads trả rỗng cứng [ĐỌC MÃ ai.py:555-562].
- **Quota 20/ngày**: thật nhưng lưu in-memory (`DAILY_QUOTA_USAGE`) — mất khi restart [ĐỌC MÃ ai.py:22-26].
- **AiUsageLog**: KHÔNG có model riêng; log ghi qua `AuditLog(action='ai_query')` (2 dòng) [ĐÃ CHẠY SQL].
- **embedding/pgvector**: bảng `embeddings` 0 dòng — chưa dùng; không semantic cache [ĐÃ CHẠY C1].
- **ai-router mock frontend CHƯA có ở backend**: 4 chế độ (rag/socratic/code-explain/career-advice), scope tìm kiếm, semantic search, suggestions — payload backend chỉ nhận `content/conversationId/courseId/documentId` [ĐỌC MÃ ai.py:43-48].

## E. Nợ kỹ thuật và rủi ro

Số item: deploy: 4 · docs: 3 · perf: 2 · security: 7 · tests: 4 · todo: 5 — tổng 25

| Nhóm | Mục | Mức | Bằng chứng |
|---|---|---|---|
| todo | 137 endpoint stub 501 sinh tự động — phần lớn tính năng chờ B4 chưa triển khai | **cao** | [ĐỌC MÃ] app/api/v1/stubs_contract.py (554 dòng khớp pattern stub/501/"chưa triển khai"; 137 khai báo @router; dòng 1: "AUTO-GENERATED — KHÔNG sửa tay", dòng 3-4: "Mount 501 cho mọi endpoint hợp đồng CHƯA triển khai ở B1... gọi thật đều nhận 501 enveloped (STUB_ENDPOINT)"). [ĐÃ CHẠY] so sánh docs/API_CONTRACT.md với openapi.json (GET http://localhost:8080/openapi.json): 348 endpoint OpenAPI, trong đó 141 gắn tag "stub"; chỉ 207 endpoint non-stub thực sự xử lý. Scripts sinh lại: scripts/gen_stubs.py (16 dòng khớp), scripts/contract_report.py (15). |
| todo | Admin AI cost-analytics / RAG eval là stub "chờ B4" viết tay trong admin.py | **trung bình** | [ĐỌC MÃ] app/api/v1/admin.py:530 "@router.post("/ai/config/impact", tags=["stub"])" — dòng 537 "501 chờ B4 như các endpoint stub khác", 543 "STUB_ENDPOINT"; dòng 549 comment "RAG EVAL (STUB — chờ B4)", dòng 554 "@router.post("/evaluation/run", tags=["stub"])". Cùng nhóm: app/api/v1/flashcards.py:915 "# Preferences & AI Stubs". |
| todo | Frontend giữ 78 file mock service (~1.45 MB) song song với service gọi backend thật | **trung bình** | [ĐỌC MÃ]/[ĐÃ CHẠY] Get-ChildItem src/services/mock -Recurse: 78 file .ts, tổng ~1.45 MB (ví dụ src/services/mock/data/career.ts:251, src/services/mock/data/community.ts:431); src/services/__tests__/service-contract.test.ts:10-11 ghi rõ "Xuất cài đặt mock (mockXxxService)" và "httpXxxService gọi backend thật" — 2 lớp service tồn tại song song, rủi ro lệch hợp đồng khi mock còn được dùng. |
| todo | Backend: TODO/FIXME/comment nợ rải rác ít (ngoài cụm stub 501) | **thấp** | [ĐỌC MÃ] git grep pattern TODO|FIXME|XXX|HACK|stub|placeholder|501 trên ai-learning-hub-api: 753 dòng khớp, trong đó 554 thuộc app/api/v1/stubs_contract.py (sinh tự động, xem item riêng); phần còn lại nổi bật: app/core/cache.py:36 ("redis-py asyncio chưa đầy đủ stub" — type: ignore), app/models/models.py (1 dòng), tests/integration/test_catch_all.py (25), tests/integration/test_b1_contract_sweep.py (17), docs/B2A_DOCUMENTS_ENDPOINTS.md (22). Tổng < 40 dòng mã thật. |
| todo | Frontend: 0 TODO/FIXME thật trong src/e2e/scripts (các dòng khớp đều là placeholder UI hoặc từ ngữ lọc nội dung) | **thấp** | [ĐỌC MÃ] git grep -i "TODO|FIXME|XXX|HACK" -- src e2e scripts: 0 kết quả cho TODO|FIXME thuần; các dòng khớp -i là placeholder attr hợp lệ (src/components/features/auth/forgot-password-form.tsx:86), icon "list-todo" (src/lib/constants.ts:759) và từ cấm "hack diem" trong bộ lọc (src/lib/constants.ts:834, src/lib/__tests__/moderation.test.ts:18). |
| security | Quên mật khẩu KHÔNG gửi mail thật — reset token chỉ ghi log, user phải tự nhập token ALH-XXXXXX | **cao** | [ĐỌC MÃ] app/api/v1/auth.py:510-560 (POST /auth/forgot-password): tạo token "ALH-..." lưu DB password_reset_tokens (auth.py:530-546), cuối hàm logger.info("Reset token cho %s đã tạo (email-gateway là scope B2+); token không trả qua HTTP.", ...) — không có SMTP nào (git grep -i smtp -- app: 0 kết quả). Frontend src/components/features/auth/forgot-password-form.tsx:86: ô nhập token "ALH-XXXXXX" do người dùng tự gõ. Flow reset có ở auth.py:565 (POST /reset-password) với token TTL settings.reset_token_expire_minutes. |
| security | npm audit: 25 lỗ hổng trong dependency frontend (3 critical, 6 high, 12 moderate, 4 low) | **cao** | [ĐÃ CHẠY] "npm audit --json" trong tuhoc-opencode: metadata.vulnerabilities = {total: 25, critical: 3, high: 6, moderate: 12, low: 4} (không in chi tiết tên gói tại đây). |
| security | pip-audit backend: sạch — không có lỗ hổng đã biết trong .venv | **thấp** | [ĐÃ CHẠY] ".\.venv\Scripts\python.exe -m pip_audit" (pip-audit cài sẵn trong venv, mạng hoạt động): "No known vulnerabilities found". |
| security | Upload tệp: có kiểm magic bytes/mime, giới hạn kích thước, SHA-256 — không quét virus | **trung bình** | [ĐỌC MÃ] app/services/upload_security.py:60 detect_mime_and_validate (kiểm signature bytes, ví dụ dòng 13 "\xca\xfe\xba\be Mach-O / Java class"), dòng 63-64 chặn khi file_size > settings.max_upload_size_bytes; app/api/v1/documents.py:154 gọi detect_mime_and_validate trước khi lưu; storage.save lưu theo STORAGE_DIR (app/core/config.py:72-74). Không có ClamAV/virus-scan nào trong app (grep virus|clamav: 0 trừ định nghĩa signature). |
| security | Rate-limit chỉ bọc login; forgot-password/reset và toàn bộ endpoint AI không có rate limit | **trung bình** | [ĐỌC MÃ] app/api/v1/auth.py:147-172 rate_limit_login (limiter Redis INCR+TTL, per-IP + per-code, code RATE_LIMITED 429), chỉ được gọi tại auth.py:306 (login); grep "limiter" trong app: chỉ auth.py, app/core/cache.py, app/main.py — không có endpoint AI/documents nào gọi limiter. app/core/cache.py:86 có fallback dev-only (MemoryRateLimiter) — nhớ lưu bộ nhớ khi không có Redis. |
| security | Cookie/session: httpOnly + samesite, session 15 phút, refresh 7 ngày, revoke — CÓ test | **thấp** | [ĐỌC MÃ] app/api/v1/auth.py:98-115 set_cookie httponly=True, samesite=settings.cookie_samesite, max_age = access 15 phút / refresh 7 ngày; token chỉ ở cookie (app/services/serde.py:75). [ĐỌC MÃ] tests/integration/test_auth_flow.py:32,67 (assert cookie alh_session+alh_refresh), :120 "test_refresh_rotation_and_reuse_revokes_session" (dùng lại refresh cũ → thu hồi toàn bộ phiên), :153 "test_logout_revokes_session" (logout → /auth/me 401), :167 CSRF thiếu header → 403. |
| security | Bí mật cấu hình: .env.example chỉ placeholder, .env không được git theo dõi, history 200 commit sạch | **thấp** | [ĐÃ CHẠY]/[ĐỌC MÃ] Backend: git ls-files chỉ chứa .env.example (29 biến, quét regex sk-[A-Za-z0-9]{20}|AIza...|BEGIN PRIVATE KEY|StrongPassword123: 0 khớp → placeholder); .env tồn tại trên đĩa nhưng KHÔNG trong git. Frontend: tương tự, chỉ .env.example (8 biến, 0 khớp); .env.local không track. git log -200 -p quét mẫu bí mật: backend 0 khớp; frontend 2 khớp nhưng cả 2 là data URI ảnh base64 (data:image/webp;base64,...) — false positive, không phải bí mật thật. |
| perf | Đo nhanh latency HTTP (3 lần, trung bình): /ready 43 ms, dashboard prod 141 ms, API công khai bị 401 | **trung bình** | [ĐÃ CHẠY] Invoke-WebRequest: GET http://localhost:8080/ready → 200, trung bình 43.3 ms (106/11/13); GET http://localhost:3000/vi/dashboard (Next production) → 200, trung bình 141.3 ms (141/141/142); GET http://localhost:8080/api/v1/courses → 401 (endpoint yêu cầu đăng nhập) phản hồi ~4.7 ms nên không đo được p95 dữ liệu thật qua cổng public. |
| perf | Lighthouse lưu sẵn: mobile dashboard perf 46/100, desktop 61/100 — mobile còn yếu | **trung bình** | [ĐỌC MÃ]/[ĐÃ CHẠY] docs/perf/lighthouse-mobile-dashboard.json → categories.performance.score = 0.46; lighthouse-desktop-dashboard.json → 0.61. Tổng hợp tại tuhoc-opencode/docs/PERFORMANCE.md (dòng 9-11, 72 "Tổng JS thực tế trước/sau 8c (Lighthouse mobile)") + 12 file JSON lighthouse-* trong docs/perf. |
| tests | pytest KHÔNG chạy được ngay trên nhánh audit-1: conftest thiếu import async_sessionmaker (regression 2026-11-14) | **cao** | [ĐÃ CHẠY] ".\.venv\Scripts\python.exe -m pytest --collect-only -q" → ImportError khi load tests/integration/conftest.py, lỗi tại conftest.py:86 "core_db.SessionLocal = async_sessionmaker(...)": NameError: name 'async_sessionmaker' is not defined (file chỉ import create_async_engine ở dòng ~81, không import async_sessionmaker — git log -1 -- tests/integration/conftest.py = 2026-11-14 21:05, commit a2e598d "fix(perf)..."). Lần chạy đầu còn gặp ImportError DLL asyncpg bị Application Control policy chặn (môi trường máy audit, chập chờn). .venv-py312 cũng dính cùng NameError. |
| tests | Backend 147 hàm test (đếm tĩnh vì collect bị lỗi): 110 integration, 33 unit, 4 contract | **trung bình** | [ĐÃ CHẠY]/[ĐỌC MÃ] Đếm regex "def test_|async def test_" trên tests/**: integration = 110 (test_b1_flow 16, test_b2a_documents 16, test_b2b_study 13, test_bfast_slice_a 10, test_auth_flow 9, test_bfast_slices_b_c_d 9, test_admin_flow 6, test_users_and_rbac 6, test_b1_rbac_matrix 5, test_courses_flow 5, test_catch_all 5, test_notifications_flow 4, test_b1_contract_sweep 3, test_fix2_auth_cors_regression 2, test_z_migration_cycle 1); unit = 33 (test_bfast_security_and_logic 6, test_security 5, test_health 4, test_school 4, test_seed_school_info 4, test_study_time 4, test_sm2 3, còn lại 4 file × 1); tests/test_contract.py = 4. KHÔNG chạy pytest đầy đủ theo yêu cầu. |
| tests | Frontend unit: 102 file test / ~1024 test vitest (đếm tĩnh), chưa chạy vitest full | **thấp** | [ĐÃ CHẠY] Đếm regex "it(|test(" trên src/**/*.test.*: 102 file, 1024 khớp (vitest.config.ts + vitest.setup.ts cấu hình sẵn). Thay vì "npx vitest run --reporter=json" (nặng), dùng đếm tĩnh theo yêu cầu. |
| tests | E2E Playwright: 95 test mock-project chromium; real-backend mỏng (3+5 test) nhưng có journey 11 test | **trung bình** | [ĐÃ CHẠY] "npx playwright test --list --project=chromium" → 95 tests / 14 files; "--project=real-backend" → 3 tests / 1 file (real-backend.spec.ts); "--project=real-backend-admin" → 5 tests / 2 files. playwright.config.ts:45-73 định nghĩa 6 project: real-backend-auth, real-backend, real-backend-admin, real-backend-journey, real-backend-page-health, chromium (testDir ./e2e). [ĐỌC MÃ] đếm "test(" trong e2e: real-backend.journey.spec.ts 11, milestone6 9, security-csp 8, milestone5 4, real-backend.admin 4, real-backend.page-health 3 (21 lần "page-health" liên quan stub/health), smoke 5, tổng 89 test() toàn e2e — journey spec thật nằm ở real-backend.journey.spec.ts (project real-backend-journey). |
| docs | docs/API_CONTRACT.md lệch OpenAPI: 362 endpoint hợp đồng vs 207 non-stub — 182 chưa có code thật, 27 code thật không nằm trong hợp đồng | **trung bình** | [ĐÃ CHẠY] Script so sánh (GET http://localhost:8080/openapi.json + parse docs/API_CONTRACT.md, chuẩn hóa :param ↔ {param}): bảng "0. Bảng endpoint tổng hợp" 534 dòng = 362 cặp (method,path) duy nhất; OpenAPI 348 endpoint (141 tag stub) = 207 non-stub = 172 path. 182 cặp chỉ trong hợp đồng (ví dụ /admin/courses/:id, /admin/ai/cost-analytics, /career/survey, /notes/:id DELETE) — chính là nhóm stub 501; 27 cặp chỉ trong OpenAPI non-stub (ví dụ /api/v1/documents, /documents/:id/file, /forum/questions, /notifications, /dev/force-500, GET /) — tài liệu chưa cập nhật các endpoint mới. |
| docs | KNOWN_LIMITATIONS.md cả 2 repo cùng cập nhật 2026-11-12 (còn khá mới, 3 ngày trước audit) | **thấp** | [ĐÃ CHẠY] git log -1 --format=%ci -- docs/KNOWN_LIMITATIONS.md: backend = "2026-11-12 22:23:02 +0700", frontend = "2026-11-12 22:23:19 +0700" (cả hai file tồn tại). |
| docs | Không có file Word (.docx) tổng hợp trong cả 2 repo — chỉ template mặc định của python-docx trong .venv | **thấp** | [ĐÃ CHẠY] Get-ChildItem -Recurse -Include *.docx trên WEB-TU-HOC: chỉ .\.venv\Lib\site-packages\docx\templates\default.docx (và bản trong .venv-py312) — phụ thuộc gói python-docx, không phải tài liệu dự án. |
| deploy | docker-compose không có HTTPS/TLS — toàn bộ dịch vụ chỉ nghe HTTP/thẻ nội bộ | **trung bình** | [ĐỌC MÃ] docker-compose.yml: ports 8080 (api), 5433 (postgres_db), 6380 (redis_cache); grep 443|ssl|TLS|https trong file: 0 kết quả. Frontend chạy `next start` trên cổng 3000 (README.md:81-86) không có reverse proxy TLS nào trong compose. |
| deploy | Sao lưu DB: không có script pg_dump tự động, chỉ backup thủ công trong quá khứ | **trung bình** | [ĐỌC MÃ]/[ĐÃ CHẠY] git grep pg_dump|backup: chỉ .gitignore:26-28 (loại backup-*.sql); tại gốc repo tồn tại 3 file backup SQL thủ công (backup-before-reset.sql, backup-before-reset-20261102-201942.sql, ...201954.sql) — chưa track git, không lịch tự động, không script khôi phục. |
| deploy | Giám sát: healthcheck có sẵn cho pg/redis/api (worker tự báo via app.worker.healthcheck) | **thấp** | [ĐỌC MÃ] docker-compose.yml:17,31,75 healthcheck cho postgres_db, redis_cache, api; dòng 106-107 test: ["CMD", "python", "-m", "app.worker.healthcheck"] — healthcheck worker riêng. Không có metrics/alerting (Prometheus/Grafana) nào trong repo. |
| deploy | Chạy 1 lần: đủ — README 2 repo có quick start, docker compose up + seed script có sẵn | **thấp** | [ĐỌC MÃ] ai-learning-hub-api/README.md:19 "Tự động `docker compose up -d` backend (alh_api, alh_pg, alh_redis, alh_worker)", :41-42 lệnh compose, :81 chạy uvicorn cục bộ; scripts/seed.py + seed_sample_bfast.py + seed_sample_documents.py + unlock_demo_accounts.py. tuhoc-opencode/README.md:53 quick start compose, :81-91 `npm run serve:prod` (mặc định) hoặc `npm run dev`. |

### E3 Hiệu năng [ĐÃ CHẠY]

- `/ready` trung bình 43.3 ms; `/vi/dashboard` (prod) trung bình 141.3 ms; `/api/v1/courses` 401 sau ~4.7 ms.
- Lighthouse lưu sẵn: mobile dashboard 46/100, desktop 61/100 (đã lazy-load recharts, giảm 40 chunk ban đầu).

### E4 Số kiểm thử [ĐÃ CHẠY]

- Backend: **pytest KHÔNG chạy được** trên audit-1 — `tests/integration/conftest.py:86` thiếu import `async_sessionmaker` (NameError khi collect; regression commit 2026-11-14). Đếm tĩnh: 147 hàm test (110 integration + 33 unit + 4 contract). Lần chạy đầy đủ gần nhất đạt 178 passed (2026-11-08, b-fast-2).
- Frontend: ~1024 test vitest (đếm tĩnh 102 file, chưa chạy full); Playwright: 95 test mock (chromium), real-backend 3 + admin 5 + journey 11.

## F. Phụ thuộc người dùng / bên ngoài

| Việc | Ai cần làm | Chặn chức năng gì | Bằng chứng |
|---|---|---|---|
| Khóa API LLM (GEMINI_API_KEY/OPENAI_API_KEY) | chủ dự án/user | AI trả lời sinh động ngoài retrieval; embedding/semantic search. Hiện retrieval-only vẫn demo được. | [ĐỌC MÃ] .env không có biến khóa; llm_provider.py:127-128,194-210 |
| Tài liệu/giáo trình + video bài giảng thật của khoa | giảng viên/khoa | demo nội dung học liệu phong phú; transcript AI; ngân hàng câu hỏi chính thức | [ĐỌC MÃ] documents 1 dòng; KNOWN_LIMITATIONS mục dữ liệu mẫu |
| Xác nhận khái niệm thứ 76 (cpt_ai_llm) | giảng viên | sơ đồ kiến thức/roadmap hiển thị 'chính thức' | [ĐỌC MÃ] docs/OPEN_QUESTIONS.md |
| Xác nhận hiển thị tên cán bộ | giảng viên/khoa | trang Giới thiệu/school công bố | [ĐỌC MÃ] KNOWN_LIMITATIONS backend |
| Khảo sát SUS + thực nghiệm với sinh viên thật | nhóm nghiên cứu | chương đánh giá đồ án | [SUY RA] survey STUB; không tự sinh dữ liệu người thật |
| Quyền Docker/máy chủ (cổng 3000/5433/6380/8080) | user máy | chạy compose demo | [ĐÃ CHẠY] compose đang sống |
| Kho GitHub + đăng nhập push (Git Credential Manager) | user | đẩy mã; không --force nếu kho có commit khởi tạo | [SUY RA] history frontend có merge 'commit khởi tạo GitHub (LICENSE)' |
| SMTP server (quên mật khẩu thật) | user/IT khoa | forgot-password end-to-end; hiện token chỉ log server | [ĐỌC MÃ] auth.py:510-560, _debts.json |
| Hosting HTTPS/domain nếu triển khai công khai | user/khoa | triển khai ngoài localhost | [ĐỌC MÃ] compose không có TLS |
| Duyệt dữ liệu mẫu (gỡ nhãn 'dữ liệu mẫu') | giảng viên | chuyển nội dung demo thành chính thức | [ĐỌC MÃ] docs/KNOWN_LIMITATIONS.md mục 14 |

## G. Kế hoạch hoàn thiện

### G1. Các đợt đề xuất (trước: cơ bản chạy được → sau: nâng cao)

| Đợt | Phạm vi | Endpoint cần làm | Dữ liệu mẫu | UI cần nối/sửa | Phụ thuộc | Công sức | Giá trị demo | Rủi ro |
|---|---|---|---|---|---|---|---|---|
| 1. Xương sống dữ liệu demo | Seed mở rộng: 20-30 SV nhiều tiến độ, 10-15 học liệu, 40-60 flashcard, attempts phân bố, 200 phiên học 30 ngày, gamification, thông báo, diễn đàn | 0 (không code mới) | converter mock→seed cho documents/flashcards/community | 0 (trang đã render khi có dữ liệu) | — | S (giả định: converter JSON định dạng phẳng ~2-3h/module) | **cao** | thấp |
| 2. AI củng cố + chi phí | AiUsageLog model thật; /ai/usage-logs trả dữ liệu thật; quota lưu DB (bỏ in-memory); /ai/cache + /ai/forum-threads dữ liệu thật; seed 10 FAQ | 5 làm thật (hiện stub/rỗng) | FAQ từ mock ai-corpus.ts | admin/ai + advisor đã sẵn UI | 1 | M | **cao** | thấp |
| 3. Dashboard giảng viên + cảnh báo sớm | 7 endpoint teacher-analytics thật từ study_sessions/quiz_attempts/flashcard_reviews có sẵn | 7 | cần đợt 1 (nhiều SV có tiến độ) | /teacher + /teacher/at-risk đã có | 1 | M | **cao** | thấp |
| 4. Kiến thức: sơ đồ + lộ trình | knowledge (5) thật từ bảng concepts + edges mới; roadmap (14 → thu gọn 6 endpoint đọc seed) | 11 | edges từ concepts.ts | đã có sẵn | — | L | **vừa** | trung bình (cần xác nhận khái niệm) |
| 5. Kiểm tra đầu vào (placement) | 8 endpoint: đề (tái dùng quiz_questions), làm bài, lưu kết quả, gợi ý lộ trình | 8 | bộ đề phân loại | đã có | 1 | M | **vừa** | thấp |
| 6. Ghi chú + lịch + nhóm | notes (4), calendar (5), groups (6) CRUD đơn giản + bảng mới | 15 | mock calendar/community | đã có | — | M | **vừa** | thấp |
| 7. Luyện code (judge) | 22 endpoint: chọn sandbox Python trong container (giới hạn tài nguyên) hoặc engine đơn giản; bài từ code-seeds*.ts | 22 | bài + test case từ mock | đã có; đang 4 console error ở /vi/code | — | L | **cao** | cao (bảo mật sandbox) |
| 8. Tự luận | 18 endpoint: CRUD đề, nộp bài, chấm tay GV + rubric | 18 | mock essays.ts | đã có; /essays/review 21 console error cần sửa | — | M | **vừa** | thấp |
| 9. Nhóm nhỏ còn lại | career (10), contributions (6), pomodoro (3), search (3), survey (3), learning-events (3) | 28 | mock tương ứng | đã có | 1 | M | **thấp-vừa** | thấp |
| 10. Test debt + regression | sửa conftest (NameError async_sessionmaker); bổ sung test cho 121 endpoint THẬT thiếu test (ưu tiên write-endpoint); pytest ổn định lại | 0 (test) | — | — | — | L | **cao (chất lượng)** | trung bình |
| 11. Bảo mật/ops | HTTPS, script sao lưu DB, fix 3 critical npm audit, rate-limit cho endpoint viết mới, quét virus upload (tùy chọn) | 0 | — | — | — | M | **vừa** | thấp |

### G2. Quick wins (< 1 giờ)

- Sửa conftest.py:86 thiếu import async_sessionmaker → pytest chạy lại được (~10 phút, chặn toàn bộ kiểm thử backend)
- Seed đợt 1 cho users/study_sessions/gamification → /stats, /dashboard, leaderboard có số liệu ngay
- Seed thông báo (notifications) → chuông thông báo không trống
- Seed 10 FAQ → nhãn 'Từ FAQ' + kênh miễn phí demo được ngay
- Gắn badge 'Dữ liệu mẫu'/'Sắp ra mắt' cho các trang category (3)/(4) thay vì nội dung lỗi
- Sửa 21 console error ở /essays/review và 4 ở /vi/code (không cần backend: defensive render)
- README quickstart 2 kho + .env.example chỉ placeholder (kiểm tra lại sau các commit perf)
- Trang /school + /about: chèn nội dung TBU chính thức đã có từ mốc school-info

### G3. Nên bỏ / hoãn

- **Streaming SSE thật cho AI** — frontend đã giả lập stream ổn định từ POST /ai/messages; giá trị demo thấp so với công sức backend SSE
- **pgvector/semantic search + embeddings** — cần khóa API/model ngoài + toàn bộ pipeline embedding; retrieval từ khóa đang đủ cho demo tài liệu ít
- **Sandbox judge đa ngôn ngữ (C/Java…)** — rủi ro bảo mật cao; nên làm Python-only hoặc dùng engine mock backend trước
- **Đa ngôn ngữ en nâng cao (bổ sung bản dịch thiếu)** — mục tiêu đồ án là tiếng Việt; số khóa vi/en đã đối soát
- **Video đa nguồn (Vimeo/local CDN)** — YouTube + file hiện đủ
- **Đổi thư viện biểu đồ / micro-frontend hóa** — chỉ làm khi hiệu năng thực sự chặn demo (Lighthouse 46 mobile đã ghi nhận, ưu tiên lazy-load đã làm)

### G4. Quy tắc làm việc cho các đợt sau

- Mỗi đợt: 1 nhánh riêng, gate tối thiểu ruff + mypy --strict + pytest (số test không giảm) cho backend; lint + tsc + vitest cho frontend; đếm test trước/sau và ghi vào báo cáo đợt
- Dữ liệu mẫu đi kèm mỗi đợt: seed idempotent (chạy lại không nhân đôi), file trong scripts/seed_*.py, gắn nhãn 'dữ liệu mẫu' trên UI + KNOWN_LIMITATIONS
- API_CONTRACT.md cập nhật cùng commit với code (không để lệch 182 endpoint như hiện tại)
- Không push/merge khi chưa được lệnh; commit local; báo cáo kèm bằng chứng lệnh + số liệu
- Mọi endpoint stub mới phải trả 501 rõ (không trả rỗng giả 200) để audit script phát hiện được

---
*Báo cáo sinh tự động bởi `scripts/generate_gap_report.py`; artifacts gốc: `backend_endpoints_audit.json`, `frontend_routes_audit.json`, `_features.json`, `_debts.json`, `screenshots/`.*