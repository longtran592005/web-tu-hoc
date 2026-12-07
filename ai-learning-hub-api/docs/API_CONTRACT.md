# Hợp đồng API — AI Learning Hub

> **Trạng thái:** hợp nhất cho Mốc 8a · **Cập nhật:** 2026-10-27  
> **Phạm vi:** toàn bộ `src/services/*.service.ts` (28 service), chế độ mock và HTTP thật.  
> **Nguồn chuẩn:** `src/services/http-client.ts`, `src/services/*.service.ts`, `src/types/*`, `docs/DATA_MODEL.md`.

Tài liệu này là **một hợp đồng duy nhất** cho frontend, mock và backend thật. Frontend không
truy cập dữ liệu trực tiếp: mọi lời gọi đi qua service, và mỗi service tự chọn bản **mock** hoặc
bản **HTTP thật** theo `NEXT_PUBLIC_USE_MOCK`.

```text
NEXT_PUBLIC_USE_MOCK=true   →  src/services/mock/*        (không cần backend)
NEXT_PUBLIC_USE_MOCK=false  →  fetch tới NEXT_PUBLIC_API_URL (backend thật)
```

Mục tiêu: khi backend được viết (Node/Spring/NestJS…), chỉ cần hiện thực đúng các endpoint
dưới đây để frontend chạy không cần sửa code.

---

## Mục lục

- [0. Bảng endpoint tổng hợp](#0-bảng-endpoint-tổng-hợp)
- [0.1. Quy ước request / response / lỗi](#01-quy-ước-request--response--lỗi)
- [0.2. Phân trang và thời gian UTC+7](#02-phân-trang-và-thời-gian-utc7)
- [0.3. Quy tắc server BẮT BUỘC tự thực hiện](#03-quy-tắc-server-bắt-buộc-tự-thực-hiện)
- [0.4. Endpoint tốn lượt AI (bắt buộc đánh dấu)](#04-endpoint-tốn-lượt-ai-bắt-buộc-đánh-dấu)
- [0.5. Hành vi client khi lỗi, 401, timeout và lưu dữ liệu](#05-hành-vi-client-khi-lỗi-401-timeout-và-lưu-dữ-liệu)
- [1. Quy ước chung](#1-quy-ước-chung)
- [2. Module xác thực — `authService`](#2-module-xác-thực--authservice)
- [3. Module người dùng — `usersService`](#3-module-người-dùng--usersservice)
- [4. Module môn học — `coursesService`](#4-module-môn-học--coursesservice)
- [5. Module theo dõi học tập — `studyService`](#5-module-theo-dõi-học-tập--studyservice)
- [6. Module trò chơi hoá — `gamificationService`](#6-module-trò-chơi-hoá--gamificationservice)
- [7. Module thông báo — `notificationsService`](#7-module-thông-báo--notificationsservice)
- [8. Module AI cố vấn — `aiService`](#8-module-ai-cố-vấn--aiservice)
- [9. Module tổng quan — `dashboardService`](#9-module-tổng-quan--dashboardservice)
- [10. Bảng đối chiếu dịch vụ ở quyền](#10-bảng-đối-chiếu-dịch-vụ-ở-quyền)
- [11. Mốc 2 — thư viện học liệu, trình xem/trình phát & nội dung bài giảng](#11-mốc-2--thư-viện-học-liệu-trình-xemtrình-phát--nội-dung-bài-giảng)
- [12. Mốc 3 — AI cố vấn: phân luồng tiết kiệm, trích dẫn, quota & streaming](#12-mốc-3--ai-cố-vấn-phân-luồng-tiết-kiệm-trích-dẫn-quota--streaming)
- [13. Mốc 4 — Học tập thích ứng và luyện tập](#13-mốc-4--học-tập-thích-ứng-và-luyện-tập)
- [14. Mốc 5 — Luyện code, chấm tự động, AI giải thích lỗi & tự luận](#14-mốc-5--luyện-code-chấm-tự-động-ai-giải-thích-lỗi--tự-luận)
- [15. Checklist chuyển từ mock sang backend thật](#15-checklist-chuyển-từ-mock-sang-backend-thật)
- [16. Mốc 6 — Cộng đồng & công cụ bổ trợ](#16-mốc-6--cộng-đồng--công-cụ-bổ-trợ)
- [17. Mốc 7c — Quản trị, chi phí AI và quyền riêng tư](#17-mốc-7c--quản-trị-chi-phí-ai-và-quyền-riêng-tư)

---

## 0. Bảng endpoint tổng hợp

Đồng bộ với OpenAPI thật (354 endpoint — sinh bởi `scripts/sync_contract.py`; backend là gốc).

| Service | Method | Path | Quyền | Tốn lượt AI | Trạng thái |
|---|---|---|---|---|---|
| `admin` | `GET` | `/admin/ai/config` | Admin | — | THẬT |
| `admin` | `PUT` | `/admin/ai/config` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/ai/config/impact` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/ai/config/restore-defaults` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/ai/cost-analytics` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/ai/usage-logs` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/ai/users/:id/reveal` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/audit` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/audit/export.csv` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/courses` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/data-health` | Admin | — | THẬT |
| `fields` | `GET` | `/admin/fields` | Admin/Teacher | — | THẬT |
| `fields` | `GET` | `/admin/fields/:code` | Admin/Teacher | — | THẬT |
| `fields` | `PUT` | `/admin/fields/:code` | Admin | — | THẬT |
| `fields` | `POST` | `/admin/fields/:code/modules` | Admin | — | THẬT |
| `fields` | `DELETE` | `/admin/fields/:code/modules/:moduleCode` | Admin | — | THẬT |
| `fields` | `POST` | `/admin/fields/:code/reorder` | Admin/Teacher | — | THẬT |
| `fields` | `PUT` | `/admin/fields/:code/prerequisites` | Admin | — | THẬT |
| `fields` | `PUT` | `/admin/onboarding-settings` | Admin | — | THẬT |
| `fields` | `GET` | `/admin/fields/:code/students` | Admin/Teacher | — | THẬT |
| `fields` | `GET` | `/admin/fields/:code/analytics` | Admin/Teacher | — | THẬT |
| `fields` | `POST` | `/admin/students/:id/path-overrides` | Admin/Teacher | — | THẬT |
| `fields` | `POST` | `/admin/fields/:code/publish` | Admin | — | THẬT |
| `fields` | `POST` | `/admin/fields/:code/revert/:version` | Admin | — | THẬT |
| `admin` | `DELETE` | `/admin/courses/:id` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/courses/:id/concepts` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/evaluation/run` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/evaluation/runs` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/evaluation/runs/:id/export` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/evaluation/sus` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/jobs` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/jobs/:id/cancel` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/jobs/:id/retry` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/jobs/:id/trigger` | Admin | — | STUB 501 |
| `admin` | `DELETE` | `/admin/jobs/:job_id` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/logs/export.csv` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/search/students` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/users` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/users/:id/assign` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/users/:id/reset-password` | Admin | — | THẬT |
| `admin` | `PATCH` | `/admin/users/:id/role` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/users/:id/toggle-status` | Admin | — | THẬT |
| `admin` | `GET` | `/admin/users/:user_id` | Admin | — | THẬT |
| `admin` | `POST` | `/admin/users/import-csv` | Admin | — | THẬT |
| `admin` | `POST` | `/sus` | Admin | — | THẬT |
| `ai` | `GET` | `/ai/cache` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT-TỐI-THIỂU |
| `ai` | `GET` | `/ai/config` | Đăng nhập; một số endpoint Teacher/Admin | — | STUB 501 |
| `ai` | `PATCH` | `/ai/config` | Đăng nhập; một số endpoint Teacher/Admin | — | STUB 501 |
| `ai` | `GET` | `/ai/conversations` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/conversations` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `DELETE` | `/ai/conversations/:id` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/conversations/:id` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `PATCH` | `/ai/conversations/:id` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/conversations/:id/pin` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/document-content` | Đăng nhập; một số endpoint Teacher/Admin | ⚡ (trừ khi đã có sẵn) | THẬT |
| `ai` | `POST` | `/ai/escalations` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/faq` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/forum-threads` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT-TỐI-THIỂU |
| `ai` | `POST` | `/ai/messages` | Đăng nhập; một số endpoint Teacher/Admin | ⚡ (trừ khi FAQ/cache) | THẬT |
| `ai` | `POST` | `/ai/messages/:id/feedback` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/messages/:id/report` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/messages/:message_id/faq` | Student | ⚡ | THẬT |
| `ai` | `POST` | `/ai/quick-suggestions` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/quota` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/quota/state` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/saving-tip` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/similar-questions` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/suggestions` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/teacher-inbox` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/teacher-inbox/:id/answer` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `POST` | `/ai/teacher-inbox/:id/assign` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `PATCH` | `/ai/teacher-inbox/:id/status` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/usage-logs` | Đăng nhập; một số endpoint Teacher/Admin | — | THẬT |
| `ai` | `GET` | `/ai/usage/my` | Student | ⚡ | THẬT |
| `auth` | `POST` | `/auth/change-password` | Public hoặc Self | — | THẬT |
| `auth` | `POST` | `/auth/dev/unlock-all` | Public | — | THẬT |
| `auth` | `GET` | `/auth/devices` | Public hoặc Self | — | THẬT |
| `auth` | `DELETE` | `/auth/devices/:id` | Public hoặc Self | — | THẬT |
| `auth` | `POST` | `/auth/forgot-password` | Public hoặc Self | — | THẬT |
| `auth` | `POST` | `/auth/login` | Public hoặc Self | — | THẬT |
| `auth` | `POST` | `/auth/logout` | Public hoặc Self | — | THẬT |
| `auth` | `GET` | `/auth/me` | Public hoặc Self | — | THẬT |
| `auth` | `POST` | `/auth/refresh` | Public | — | THẬT |
| `auth` | `POST` | `/auth/register` | Public hoặc Self | — | THẬT |
| `auth` | `POST` | `/auth/reset-password` | Public hoặc Self | — | THẬT |
| `auth` | `PATCH` | `/users/me` | Public hoặc Self | — | THẬT |
| `calendar` | `GET` | `/calendar/deadlines` | Self | — | THẬT |
| `calendar` | `GET` | `/calendar/events` | Self | — | THẬT |
| `calendar` | `POST` | `/calendar/events` | Self | — | THẬT |
| `calendar` | `DELETE` | `/calendar/events/:id` | Self | — | THẬT |
| `calendar` | `PATCH` | `/calendar/events/:id` | Self | — | THẬT |
| `calendar` | `GET` | `/calendar/export.ics` | Student | — | THẬT |
| `career` | `GET` | `/career/advisor-summary` | Student | — | THẬT |
| `career` | `GET` | `/career/matches` | Student | — | THẬT |
| `career` | `DELETE` | `/career/survey` | Student | — | THẬT |
| `career` | `GET` | `/career/survey` | Student | — | THẬT |
| `career` | `PUT` | `/career/survey` | Student | — | THẬT |
| `career` | `GET` | `/career/survey/questions` | Student | — | THẬT |
| `career` | `POST` | `/career/survey/submit` | Student | — | THẬT |
| `career` | `GET` | `/career/tracks` | Student | — | THẬT |
| `career` | `GET` | `/career/tracks/:id` | Student | — | THẬT |
| `career` | `POST` | `/career/tracks/:id/roadmap` | Student | — | THẬT |
| `code` | `POST` | `/code/explain-error` | Student; Teacher/Admin cho quản trị bài | ⚡ | THẬT |
| `code` | `GET` | `/code/playground/draft` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `PUT` | `/code/playground/draft` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/problems` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `POST` | `/code/problems` | Teacher/Admin | — | THẬT |
| `code` | `DELETE` | `/code/problems/:id` | Teacher/Admin | — | THẬT |
| `code` | `GET` | `/code/problems/:id` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `PATCH` | `/code/problems/:id` | Teacher/Admin | — | THẬT |
| `code` | `DELETE` | `/code/problems/:id/draft` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/problems/:id/draft` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `PUT` | `/code/problems/:id/draft` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `POST` | `/code/problems/:id/hints` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/problems/:id/solution` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/problems/:id/submissions` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/problems/:id/teacher` | Teacher/Admin — kèm test ẩn + lời giải | — | THẬT |
| `code` | `GET` | `/code/problems/slug/:id` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `POST` | `/code/run` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/submissions` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/submissions/:id` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `POST` | `/code/submit` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/suggested-problem` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `code` | `GET` | `/code/summary` | Student; Teacher/Admin cho quản trị bài | — | THẬT |
| `contributions` | `GET` | `/contributions` | Student; Teacher/Admin cho duyệt | — | THẬT |
| `contributions` | `POST` | `/contributions` | Student; Teacher/Admin cho duyệt | — | THẬT |
| `contributions` | `POST` | `/contributions/:id/approve` | Student; Teacher/Admin cho duyệt | — | THẬT |
| `contributions` | `POST` | `/contributions/:id/rate` | Student; Teacher/Admin cho duyệt | — | THẬT |
| `contributions` | `POST` | `/contributions/:id/reject` | Student; Teacher/Admin cho duyệt | — | THẬT |
| `contributions` | `POST` | `/contributions/:id/revision` | Student; Teacher/Admin cho duyệt | — | THẬT |
| `courses` | `GET` | `/courses` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/courses/:id` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/courses/:id/chapters` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/courses/:id/progress` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/courses/enrolled/me` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/courses/progress/me` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/majors` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/semesters` | Đăng nhập | — | THẬT |
| `courses` | `GET` | `/semesters/current` | Đăng nhập | — | THẬT |
| `dashboard` | `GET` | `/dashboard/study-comparison` | Student | — | THẬT |
| `dashboard` | `GET` | `/dashboard/summary` | Student | — | THẬT |
| `documents` | `GET` | `/documents` | Student | — | THẬT |
| `documents` | `POST` | `/documents/:document_id/ai-summary` | Student | — | THẬT |
| `documents` | `GET` | `/documents/:document_id/file` | Student | — | THẬT |
| `documents` | `POST` | `/documents/:document_id/retry` | Student | — | THẬT |
| `documents` | `POST` | `/documents/:document_id/versions` | Student | — | THẬT |
| `documents` | `DELETE` | `/documents/:id` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/ai-summary` | Đăng nhập; Teacher/Admin cho upload/quản trị | ⚡ | THẬT |
| `documents` | `POST` | `/documents/:id/favorite` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/lecture-notes` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `PUT` | `/documents/:id/lecture-notes` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/:id/lecture-notes/publish` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/lecture-notes/versions` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/:id/lecture-notes/versions/:id/restore` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/notes` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/:id/notes` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/outline` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/player` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/processing` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/:id/retry-processing` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/:id/search` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/:id/toggle-visibility` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/:id/video-notes` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/link` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `DELETE` | `/documents/notes/:id` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `PATCH` | `/documents/notes/:id` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/official-metadata` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/preview/link` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/preview/youtube` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/tags` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/upload` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/versions` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `POST` | `/documents/versions` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `DELETE` | `/documents/video-notes/:id` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `PATCH` | `/documents/video-notes/:id` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/videos` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `documents` | `GET` | `/documents/without-lecture-notes` | Đăng nhập; Teacher/Admin cho upload/quản trị | — | THẬT |
| `essays` | `GET` | `/essays` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `GET` | `/essays/:id` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/:id/attachments` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `DELETE` | `/essays/:id/draft` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `GET` | `/essays/:id/draft` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `PUT` | `/essays/:id/draft` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `GET` | `/essays/:id/my-submission` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/:id/precheck` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `GET` | `/essays/:id/submissions` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/:id/submit` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/assignments` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `PUT` | `/essays/assignments/:id/rubric` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/attachments/lookup` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `GET` | `/essays/review-queue` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `GET` | `/essays/submissions/:id` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/submissions/:id/ai-feedback` | Student; Teacher/Admin cho chấm | ⚡ | THẬT |
| `essays` | `POST` | `/essays/submissions/:id/grade` | Student; Teacher/Admin cho chấm | — | THẬT |
| `essays` | `POST` | `/essays/submissions/:id/reopen` | Student; Teacher/Admin cho chấm | — | THẬT |
| `flashcards` | `GET` | `/flashcards/ai-batches` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/ai-batches/accept` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/ai-batches/generate` | Student | ⚡ | THẬT |
| `flashcards` | `GET` | `/flashcards/cards` | Student | — | THẬT |
| `flashcards` | `DELETE` | `/flashcards/cards/:id` | Student | — | THẬT |
| `flashcards` | `PATCH` | `/flashcards/cards/:id` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/decks` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/decks` | Student | — | THẬT |
| `flashcards` | `DELETE` | `/flashcards/decks/:id` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/decks/:id` | Student | — | THẬT |
| `flashcards` | `PATCH` | `/flashcards/decks/:id` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/decks/:id/cards` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/decks/:id/cards` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/decks/:id/export` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/decks/:id/import` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/decks/:id/stats` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/due-summary` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/overview` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/preferences` | Student | — | THẬT |
| `flashcards` | `PATCH` | `/flashcards/preferences` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/reviews` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/sessions` | Student | — | THẬT |
| `flashcards` | `GET` | `/flashcards/sessions/:id` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/sessions/:id/finish` | Student | — | THẬT |
| `flashcards` | `POST` | `/flashcards/sessions/:id/undo` | Student | — | THẬT |
| `forum` | `POST` | `/forum/answers` | Đăng nhập | — | THẬT |
| `forum` | `GET` | `/forum/questions` | Student | — | THẬT |
| `forum` | `POST` | `/forum/questions` | Đăng nhập | — | THẬT |
| `forum` | `GET` | `/forum/questions/:id` | Đăng nhập | — | THẬT |
| `forum` | `POST` | `/forum/questions/:id/accept/:id` | Đăng nhập | — | THẬT |
| `forum` | `POST` | `/forum/questions/:id/ai-answer` | Đăng nhập | ⚡ | THẬT |
| `forum` | `DELETE` | `/forum/questions/:question_id` | Student | — | THẬT |
| `forum` | `PUT` | `/forum/questions/:question_id` | Student | — | THẬT |
| `forum` | `POST` | `/forum/questions/:question_id/answers` | Student | — | THẬT |
| `forum` | `GET` | `/forum/tags` | Đăng nhập | — | THẬT |
| `forum` | `POST` | `/forum/vote` | Student | — | THẬT |
| `forum` | `POST` | `/forum/votes` | Đăng nhập | — | THẬT |
| `gamification` | `GET` | `/gamification/badges/me` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/heatmap/me` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/leaderboard` | Student | — | THẬT |
| `gamification` | `PUT` | `/gamification/leaderboard/anonymous` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/levels` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/ledger` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/progress/me` | Student | — | THẬT |
| `gamification` | `POST` | `/gamification/quests/:id/claim` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/quests/me` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/rewards/me` | Student | — | THẬT |
| `gamification` | `GET` | `/gamification/streak/me` | Student | — | THẬT |
| `groups` | `GET` | `/groups` | Đăng nhập | — | THẬT |
| `groups` | `POST` | `/groups` | Đăng nhập | — | THẬT |
| `groups` | `GET` | `/groups/:id` | Đăng nhập | — | THẬT |
| `groups` | `POST` | `/groups/:id/join` | Đăng nhập | — | THẬT |
| `groups` | `POST` | `/groups/:id/leave` | Đăng nhập | — | THẬT |
| `groups` | `POST` | `/groups/:id/messages` | Đăng nhập | — | THẬT |
| `groups` | `GET` | `/groups/buddy-match` | Student | — | THẬT |
| `knowledge` | `GET` | `/knowledge-graph` | Student | — | THẬT |
| `knowledge` | `GET` | `/knowledge-graph/concepts` | Student | — | THẬT |
| `knowledge` | `POST` | `/knowledge-graph/document-concepts` | Student | — | THẬT |
| `knowledge` | `GET` | `/knowledge-graph/gaps` | Student | — | THẬT-TỐI-THIỂU |
| `knowledge` | `GET` | `/knowledge-graph/nodes/:id` | Student | — | THẬT |
| `learning-events` | `DELETE` | `/learning-events` | Student | — | THẬT |
| `learning-events` | `GET` | `/learning-events` | Student | — | THẬT |
| `learning-events` | `POST` | `/learning-events` | Student | — | THẬT |
| `misc` | `DELETE` | `/:full_path` | Student | — | THẬT |
| `misc` | `GET` | `/:full_path` | Student | — | THẬT |
| `misc` | `PATCH` | `/:full_path` | Student | — | THẬT |
| `misc` | `POST` | `/:full_path` | Student | — | THẬT |
| `misc` | `PUT` | `/:full_path` | Student | — | THẬT |
| `misc` | `GET` | `/dev/force-500` | Student | — | THẬT |
| `notes` | `GET` | `/notes` | Self | — | THẬT |
| `notes` | `POST` | `/notes` | Self | — | THẬT |
| `notes` | `DELETE` | `/notes/:id` | Self | — | THẬT |
| `notes` | `PATCH` | `/notes/:id` | Self | — | THẬT |
| `notifications` | `GET` | `/notifications` | Student | — | THẬT |
| `notifications` | `DELETE` | `/notifications/:id` | Self | — | THẬT |
| `notifications` | `PATCH` | `/notifications/:id/read` | Self | — | THẬT |
| `notifications` | `GET` | `/notifications/preferences` | Self | — | THẬT |
| `notifications` | `PATCH` | `/notifications/preferences` | Self | — | THẬT |
| `notifications` | `POST` | `/notifications/read-all` | Self | — | THẬT |
| `notifications` | `GET` | `/notifications/summary` | Self | — | THẬT |
| `placement` | `POST` | `/placement/attempts/:id/next` | Student | — | THẬT |
| `placement` | `PUT` | `/placement/attempts/:id/progress` | Student | — | THẬT |
| `placement` | `POST` | `/placement/attempts/:id/submit` | Student | — | THẬT |
| `placement` | `GET` | `/placement/results` | Student | — | THẬT |
| `placement` | `GET` | `/placement/tests` | Student | — | THẬT |
| `placement` | `GET` | `/placement/tests/:id` | Student | — | THẬT |
| `placement` | `GET` | `/placement/tests/:id/result` | Student | — | THẬT |
| `placement` | `POST` | `/placement/tests/:id/start` | Student | — | THẬT |
| `pomodoro` | `GET` | `/pomodoro/sessions` | Self | — | THẬT |
| `pomodoro` | `POST` | `/pomodoro/sessions` | Self | — | THẬT |
| `pomodoro` | `GET` | `/pomodoro/settings` | Self | — | THẬT |
| `pomodoro` | `PATCH` | `/pomodoro/settings` | Self | — | THẬT |
| `pomodoro` | `PUT` | `/pomodoro/settings` | Student | — | THẬT |
| `pomodoro` | `GET` | `/pomodoro/stats` | Student | — | THẬT |
| `pomodoro` | `GET` | `/pomodoro/summary` | Student | — | THẬT |
| `programs` | `GET` | `/programs` | Đăng nhập | — | THẬT |
| `programs` | `GET` | `/programs/:code` | Đăng nhập | — | THẬT |
| `programs` | `GET` | `/programs/:code/graph` | Đăng nhập | — | THẬT |
| `programs` | `GET` | `/me/program` | Đăng nhập | — | THẬT |
| `programs` | `POST` | `/me/program` | Đăng nhập | — | THẬT |
| `programs` | `GET` | `/me/program/electives` | Đăng nhập | — | THẬT |
| `programs` | `PUT` | `/me/program/electives` | Đăng nhập | — | THẬT |
| `programs` | `GET` | `/me/program/progress` | Đăng nhập | — | THẬT |
| `programs` | `GET` | `/admin/programs/:code` | Admin | — | THẬT |
| `programs` | `PUT` | `/admin/programs/:code/courses/:courseId` | Admin | — | THẬT |
| `programs` | `PUT` | `/admin/programs/:code/elective-groups/:groupId` | Admin | — | THẬT |
| `programs` | `POST` | `/admin/programs/:code/publish` | Admin | — | THẬT |
| `programs` | `POST` | `/admin/programs/:code/revert/:version` | Admin | — | THẬT |
| `programs` | `POST` | `/admin/programs/:code/import/preview` | Admin | — | THẬT |
| `programs` | `POST` | `/admin/programs/:code/import/apply` | Admin | — | THẬT |
| `programs` | `GET` | `/teacher/programs/:code` | Teacher/Admin | — | THẬT |
| `programs` | `PUT` | `/teacher/programs/:code/courses/:courseId` | Teacher (assigned)/Admin | — | THẬT |
| `quiz` | `POST` | `/quiz/attempts/:id/abandon` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/attempts/:id/result` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/attempts/:id/submit` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/attempts/:id/to-flashcards` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/banks` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `DELETE` | `/quiz/banks/:id` | Teacher/Admin | — | THẬT |
| `quiz` | `GET` | `/quiz/banks/:id` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `DELETE` | `/quiz/drafts/:id` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/drafts/:id` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `PUT` | `/quiz/drafts/:id` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/exams` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/exams/:id` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/history` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/practice` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/quality-stats` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/questions` | Teacher/Admin | — | THẬT |
| `quiz` | `POST` | `/quiz/questions/:id/review` | Teacher/Admin | — | THẬT |
| `quiz` | `GET` | `/quiz/questions/ai-generated` | Teacher/Admin | — | THẬT |
| `quiz` | `GET` | `/quiz/review-list` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/review-list` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/review-list/remove` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `POST` | `/quiz/sessions` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `quiz` | `GET` | `/quiz/sessions/:id` | Student; Teacher/Admin cho ngân hàng câu hỏi | — | THẬT |
| `roadmap` | `GET` | `/roadmap/goals` | Student | — | THẬT |
| `roadmap` | `GET` | `/roadmap/paths` | Student | — | THẬT |
| `roadmap` | `POST` | `/roadmap/paths` | Student | — | THẬT |
| `roadmap` | `DELETE` | `/roadmap/paths/:id` | Student | — | THẬT |
| `roadmap` | `GET` | `/roadmap/paths/:id` | Student | — | THẬT |
| `roadmap` | `PATCH` | `/roadmap/paths/:id` | Student | — | THẬT |
| `roadmap` | `POST` | `/roadmap/paths/:id/apply` | Student | — | THẬT |
| `roadmap` | `PATCH` | `/roadmap/paths/:id/items/:id` | Student | — | THẬT |
| `roadmap` | `POST` | `/roadmap/paths/:id/regenerate` | Student | — | THẬT |
| `roadmap` | `POST` | `/roadmap/paths/:id/reorder` | Student | — | THẬT |
| `roadmap` | `POST` | `/roadmap/paths/:id/tune` | Student | — | THẬT |
| `roadmap` | `GET` | `/roadmap/paths/active` | Student | — | THẬT |
| `roadmap` | `POST` | `/roadmap/paths/from-placement` | Student | — | THẬT |
| `roadmap` | `GET` | `/roadmap/progress` | Student | — | THẬT |
| `search` | `GET` | `/search` | Đăng nhập | — | THẬT |
| `search` | `DELETE` | `/search/history` | Đăng nhập | — | THẬT |
| `search` | `GET` | `/search/history` | Đăng nhập | — | THẬT |
| `study` | `GET` | `/study/bookmarks` | Student | — | THẬT |
| `study` | `POST` | `/study/bookmarks` | Student | — | THẬT |
| `study` | `DELETE` | `/study/bookmarks/:id` | Student | — | THẬT |
| `study` | `PATCH` | `/study/bookmarks/:id` | Student | — | THẬT |
| `study` | `POST` | `/study/complete/:id` | Student | — | THẬT |
| `study` | `POST` | `/study/heartbeat` | Student | — | THẬT |
| `study` | `POST` | `/study/heartbeat/batch` | Student | — | THẬT |
| `study` | `GET` | `/study/pomodoro/settings` | Student | — | THẬT |
| `study` | `PATCH` | `/study/pomodoro/settings` | Student | — | THẬT |
| `study` | `GET` | `/study/pomodoro/summary` | Student | — | THẬT |
| `study` | `POST` | `/study/progress/:id` | Student | — | THẬT |
| `study` | `POST` | `/study/reading/:id` | Student | — | THẬT |
| `study` | `GET` | `/study/resume-points` | Student | — | THẬT |
| `study` | `GET` | `/study/sessions` | Student | — | THẬT |
| `study` | `POST` | `/study/sessions` | Student | — | THẬT |
| `study` | `POST` | `/study/sessions/:id/end` | Student | — | THẬT |
| `study` | `GET` | `/study/sessions/export.csv` | Student | — | THẬT |
| `study` | `GET` | `/study/stats` | Student | — | THẬT |
| `study` | `GET` | `/study/summary` | Student | — | THẬT |
| `survey` | `POST` | `/surveys/sus` | Self; Admin cho tổng hợp | — | THẬT |
| `survey` | `GET` | `/surveys/sus/me` | Self; Admin cho tổng hợp | — | THẬT |
| `survey` | `GET` | `/surveys/sus/summary` | Self; Admin cho tổng hợp | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/assigned-classes` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/class` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/class/activity` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/evaluation` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/student-risks` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/student-risks/:id` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/analytics/student-risks/export-csv` | Teacher/Admin | — | THẬT |
| `teacher-analytics` | `GET` | `/teachers/colleagues` | Teacher/Admin | — | THẬT |
| `users` | `GET` | `/teachers/:id/profile` | Self; Admin cho quản trị | — | THẬT |
| `users` | `GET` | `/users` | Student | — | THẬT |
| `users` | `POST` | `/users` | Self; Admin cho quản trị | — | THẬT |
| `users` | `DELETE` | `/users/:id` | Self; Admin cho quản trị | — | THẬT |
| `users` | `GET` | `/users/:id` | Self; Admin cho quản trị | — | THẬT |
| `users` | `PATCH` | `/users/:id` | Self; Admin cho quản trị | — | THẬT |
| `users` | `POST` | `/users/bulk-status` | Self; Admin cho quản trị | — | THẬT |
| `users` | `GET` | `/users/export.csv` | Self; Admin cho quản trị | — | THẬT |

---

## 0.1. Quy ước request / response / lỗi

### Response

Client chấp nhận **cả hai** dạng sau (xem `httpRequest` trong `src/services/http-client.ts`):

```jsonc
// Dạng có envelope (khuyến nghị)
{ "success": true, "data": { /* ... */ } }

// Dạng thô
{ /* ... */ }
```

Lỗi nên trả về kèm `error` để client hiển thị thông báo chính xác:

```jsonc
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Email đã tồn tại.",
    "status": 422,
    "details": { "field": "email" }
  }
}
```

Mã lỗi hợp lệ (`AppErrorCode`, xem `src/lib/errors.ts`):
`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT`,
`RATE_LIMITED`, `QUOTA_EXCEEDED`, `NETWORK_ERROR`, `TIMEOUT`, `SERVER_ERROR`, `UNKNOWN`.

Client cũng suy ra mã lỗi từ HTTP status khi backend không trả `error.code`:

| HTTP | Mã |
| --- | --- |
| 400 / 422 | `VALIDATION_ERROR` |
| 401 | `UNAUTHORIZED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 429 | `RATE_LIMITED` (hoặc `QUOTA_EXCEEDED` nếu hết lượt AI) |
| ≥ 500 | `SERVER_ERROR` |

### Request

- `Content-Type: application/json` cho JSON; `multipart/form-data` cho upload.
- Query rỗng (`undefined`, `null`, `''`) bị client loại bỏ.
- Mọi thời điểm dùng ISO 8601 có múi giờ (`2026-10-27T08:30:00+07:00` hoặc `...Z`).
- Không gửi token trong body/header JavaScript; phiên thật dùng cookie `httpOnly`.

---

## 0.2. Phân trang và thời gian UTC+7

Mọi endpoint trả danh sách dùng cấu trúc `Paginated<T>`:

```ts
interface Paginated<T> {
  items: T[];
  page: number;       // bắt đầu từ 1
  pageSize: number;   // mặc định 20, tối đa 100
  total: number;
  totalPages: number;
}
```

Tham số truy vấn chung: `page`, `pageSize`. Danh sách không phân trang vẫn phải có thứ tự ổn định.

**Thời gian:**

- Server lưu UTC (`timestamptz`), client hiển thị theo **UTC+7**.
- Ngày quota AI, streak và bài tập về nhà được tính theo **ngày lịch Việt Nam (UTC+7)**.
- Không dùng giờ máy client để quyết định quota, XP, streak hay hạn nộp.
- Các trường `createdAt`, `updatedAt`, `lastAt`, `dueAt` phải là ISO 8601.

---

## 0.3. Quy tắc server BẮT BUỘC tự thực hiện

Các quy tắc dưới đây **không được tin tưởng client**. Backend phải kiểm tra lại và là nguồn
sự thật duy nhất.

1. **XP, level, streak, badge, quest**: chỉ server cộng từ sự kiện học tập đã xác thực.
   Bỏ qua mọi trường `xp`, `level`, `streak` do client gửi. Mỗi sự kiện có `eventId`/idempotency
   key; nộp lặp, tự vote, ôn lặp thẻ hoặc mở lại tab không được farm XP.
2. **Quota AI**: kiểm tra và trừ **nguyên tử** theo ngày UTC+7, theo role và cấu hình
   `AiConfig`. Hết lượt trả `429 QUOTA_EXCEEDED`; không trừ lượt cho FAQ/cache/diễn đàn/
   truy xuất tài liệu. Mọi lần gọi model thật phải ghi `AiUsageLog` (token vào/ra, model,
   origin, costUsd, userId, courseId, feature).
3. **Chống gian lận thời gian học**: chỉ nhận `activeSeconds` và `segments` đã kiểm chứng;
   không nhận “số phút” vô căn cứ. Bỏ qua tua/seek, tốc độ phát bất thường, tab ẩn, cửa sổ
   mất focus, nhiều tab cùng tài khoản. Giới hạn trần thời gian/ngày và gộp đoạn trùng.
   Chỉ đánh dấu hoàn thành khi độ bao phủ đạt ngưỡng server cấu hình (mặc định 80%).
4. **Chấm code**: chấm **phía server** bằng `JudgeProvider`; không dùng AI để quyết định
   đúng/sai. Test ẩn và lời giải chỉ được trả sau khi người học đủ điều kiện (hết lượt thử,
   mở gợi ý hoặc được giáo viên cho phép). Không để test ẩn/lời giải lọt vào response của
   endpoint dành cho sinh viên.
5. **AI chỉ là trợ lý**: điểm AI cho tự luận là **điểm tham khảo**, không ghi đè điểm giảng
   viên. AI giải thích lỗi code phải qua `explain-guard`, không tiết lộ lời giải/test ẩn.
6. **Chi phí AI**: server tính từ `AiUsageLog` và bảng giá server, không nhận số liệu chi phí
   từ client. `/admin/ai` chỉ hiển thị số liệu tổng hợp/ẩn danh; không trả prompt, nội dung
   hội thoại hay mã sinh viên trong bảng câu hỏi bị từ chối.
7. **Phạm vi giảng viên**: mọi endpoint `/teacher/*`, `/analytics/*`, chấm bài, duyệt đóng góp
   phải kiểm tra giảng viên chỉ thao tác trên **lớp/môn được phân công**. Không tin `courseId`
   hay `classId` do client gửi nếu không đối chiếu phân công.
8. **Quyền riêng tư AI**: admin không được đọc nội dung hội thoại/prompt của người học.
   Hành động mở danh tính (nếu có) phải có lý do, quyền riêng và ghi `AuditLog`.
9. **RBAC phía server**: ẩn nút trên UI không phải là bảo mật. Mọi endpoint phải kiểm tra
   role + quyền + ownership; trả `401`/`403` đúng.
10. **Idempotency & chống replay**: submit bài, nhận quest, vote, đóng góp, đặt lịch và ghi
    nhận XP phải chịu được request lặp. Dùng `Idempotency-Key` hoặc unique constraint.
11. **Validate & sanitize**: kiểm tra schema, giới hạn kích thước, loại file; sanitize mọi
    Markdown/HTML do người dùng nhập trước khi render. Không trả stack trace/secret.
12. **Rate limit**: giới hạn theo IP + user; trả `429 RATE_LIMITED` kèm `Retry-After`. AI quota
    là lớp riêng, không thay thế rate limit.
13. **Audit**: thao tác admin (đổi role, reset mật khẩu, xem danh tính, sửa cấu hình AI,
    export log) phải ghi `AuditLog` bất biến.
14. **Không lưu dữ liệu API trong localStorage**: token phiên thật nằm trong cookie httpOnly.
    localStorage chỉ được dùng cho mock/demo, hàng đợi heartbeat và khoá một-tab; không dùng
    làm cache dữ liệu nghiệp vụ.

---

## 0.4. Endpoint tốn lượt AI (bắt buộc đánh dấu)

Các endpoint sau **có thể** trừ lượt AI. Server quyết định theo router (FAQ/cache/diễn đàn/
truy xuất tài liệu) và trả `billed`, `origin` trong response. Frontend phải hiển thị cảnh báo
trước khi gọi các nút tương ứng.

| Endpoint | Khi nào tốn lượt | Ghi chú |
| --- | --- | --- |
| `POST /ai/messages` | Khi router không tìm được FAQ/cache/diễn đàn/tài liệu phù hợp | 1 lượt; response có `origin`, `billed` |
| `POST /ai/messages/stream` (SSE) | Như trên | 1 lượt; stream phải trả sự kiện `meta` trước token |
| `POST /ai/document-content` | Khi chưa có bản dùng chung/cache | 1 lượt; nếu có sẵn trả `billed: false` |
| `GET /documents/:id/ai-summary` | Khi phải sinh tóm tắt mới | 1 lượt; cache theo document + model |
| `POST /code/explain-error` | Mỗi lần bấm “AI giải thích lỗi” | 1 lượt; qua `explain-guard` |
| `POST /essays/submissions/:id/ai-feedback` | Mỗi lần yêu cầu phản hồi AI | 1 lượt; điểm tham khảo |
| `POST /flashcards/ai-batches/generate` | Mỗi lần sinh bộ thẻ từ tài liệu | 1 lượt; duyệt thẻ miễn phí |
| `POST /forum/questions/:id/ai-answer` | Khi giáo viên/người dùng yêu cầu AI trả lời | 1 lượt; lưu nhãn AI |
| `POST /admin/evaluation/run` | Job đánh giá RAG do admin chạy | Chi phí nội bộ, không trừ quota sinh viên |

Các endpoint **miễn phí** (không gọi model): `/ai/quota`, `/ai/quota/state`, `/ai/config`,
`/ai/suggestions`, `/ai/saving-tip`, `/ai/faq`, `/ai/cache`, `/ai/forum-threads`,
`/ai/similar-questions`, `/ai/quick-suggestions`, `/ai/conversations*`, `/ai/teacher-inbox*`,
`/career/*`, `/placement/*`, `/quiz/*`, `/roadmap/*`, `/knowledge-graph/*`, `/gamification/*`,
`/study/*`, `/dashboard/*`. Các endpoint này có thể dùng dữ liệu đã lưu hoặc luật thuần.

---

## 0.5. Hành vi client khi lỗi, 401, timeout và lưu dữ liệu

`http-client.ts` là nơi duy nhất gọi `fetch` cho service thật:

- Base URL lấy từ `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:8080/api/v1`).
- Luôn gửi `credentials: 'include'`; không đọc/ghi token bằng JavaScript.
- Timeout mặc định **20 giây**; quá hạn trả `AppError('TIMEOUT', ..., 499)`.
- Mất mạng/`TypeError` trả `AppError('NETWORK_ERROR', ..., 0)`.
- HTTP 401 trả `UNAUTHORIZED` để UI đưa người dùng về đăng nhập; HTTP 403 trả `FORBIDDEN`.
- Envelope `{ success: false, error }` được ưu tiên hơn status code để lấy `code`, `message`, `details`.
- Không dùng `localStorage` cho dữ liệu nghiệp vụ. Chỉ mock persistence, hàng đợi heartbeat
  (`alh:heartbeat-queue`) và khoá một-tab (`alh:study-lock`) được phép, như đã ghi rõ trong §1.5.


---

## 1. Quy ước chung

### 1.1 Base URL

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080/api/v1` | Tiền tố của mọi endpoint |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | URL công khai của frontend (metadata, Open Graph) |

Định dạng đường dẫn: `«BASE_URL»/«resource»/«id»?«query»`.

### 1.2 Xác thực

- **Chế độ thật**: backend đặt cookie phiên **httpOnly** tên `alh_session`.
  Client gọi kèm `credentials: 'include'` và **không** đọc/ghi token bằng JavaScript.
- **Chế độ mock**: phiên demo được lưu trong `sessionStorage` (khoá `alh:mock-session`).
  Đây là cách **không an toàn** và chỉ phục vụ mục đích demo đồ án — đã ghi chú rõ trong mã nguồn.
- Middleware (`src/middleware.ts`) chỉ kiểm tra cookie khi `NEXT_PUBLIC_USE_MOCK=false`.
  Ở chế độ mock, việc bảo vệ route do `<RequireAuth>` phía client đảm nhiệm.

### 1.3 Khuôn dạng phản hồi

Client chấp nhận **cả hai** dạng sau (xem `httpRequest` trong `src/services/http-client.ts`):

```jsonc
// Dạng có envelope (khuyến nghị)
{ "success": true, "data": { /* ... */ } }

// Dạng thô
{ /* ... */ }
```

Lỗi nên trả về kèm `error` để client hiển thị thông báo chính xác:

```jsonc
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Email đã tồn tại.",
    "status": 422,
    "details": { "field": "email" }
  }
}
```

Mã lỗi hợp lệ (`AppErrorCode`, xem `src/lib/errors.ts`):
`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT`,
`RATE_LIMITED`, `QUOTA_EXCEEDED`, `NETWORK_ERROR`, `TIMEOUT`, `SERVER_ERROR`, `UNKNOWN`.

Client cũng suy ra mã lỗi từ HTTP status khi backend không trả `error.code`:

| HTTP | Mã |
| --- | --- |
| 400 / 422 | `VALIDATION_ERROR` |
| 401 | `UNAUTHORIZED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 429 | `RATE_LIMITED` |
| ≥ 500 | `SERVER_ERROR` |

### 1.4 Phân trang

Mọi endpoint trả danh sách dùng cấu trúc `Paginated<T>`:

```ts
interface Paginated<T> {
  items: T[];
  page: number;       // bắt đầu từ 1
  pageSize: number;
  total: number;
  totalPages: number;
}
```

Tham số truy vấn chung: `page`, `pageSize`. Giá trị rỗng bị client tự động bỏ khỏi query string.

### 1.5 Ghi nhận thời gian học

- Nhịp tim (heartbeat) gửi mỗi **15 giây** (`NEXT_PUBLIC_HEARTBEAT_INTERVAL_SECONDS`).
- Khi rời trang, client dùng `navigator.sendBeacon` tới `POST /study/heartbeat` (không chờ phản hồi).
- Khi mất mạng, các heartbeat được xếp hàng ở `localStorage` (khoá `alh:heartbeat-queue`)
  và gửi lại theo lô qua `POST /study/heartbeat/batch`.
- Backend **không tin** số phút client gửi: chỉ ghi nhận theo `activeSeconds`, `segments`
  (các đoạn `[start, end]` đã gộp) và `position` (vị trí hiện tại của video/PDF).
- Client chỉ đếm thời gian khi **tab đang hiển thị và cửa sổ còn được chọn**, video đang thực
  sự phát (hoặc PDF có tương tác trong 60 giây gần nhất), và dừng đếm khi người dùng rảnh
  (mặc định 5 phút → hiện câu hỏi "Bạn còn đang học không?" trong 60 giây).
- Chống gian lận: thời gian phát tính theo đồng hồ thật, tua không được tính là đã xem,
  các đoạn xem được gộp lại (`src/lib/segments.ts`), chỉ cho đánh dấu hoàn thành khi đạt
  ngưỡng bao phủ (`NEXT_PUBLIC_COMPLETION_THRESHOLD`, mặc định 80).
- Chỉ một tab được ghi nhận cho mỗi tài khoản: khoá tạm trong `localStorage`
  (`alh:study-lock`, TTL 8 giây) + thông báo qua `BroadcastChannel`.

---

## 2. Module xác thực — `authService`

Nguồn: `src/services/auth.service.ts` · mock: `src/services/mock/auth.mock.ts`

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `login(payload)` | `POST` | `/auth/login` | Trả `AuthSession` |
| `register(payload)` | `POST` | `/auth/register` | Trả `AuthSession` |
| `requestPasswordReset(payload)` | `POST` | `/auth/forgot-password` | Trả `{ sent, message, maskedEmail }` |
| `resetPassword(payload)` | `POST` | `/auth/reset-password` | Trả `{ success }` |
| `logout()` | `POST` | `/auth/logout` | Xoá cookie phía server |
| `getCurrentUser()` | `GET` | `/auth/me` | Trả `AuthUser` |
| `updateProfile(payload)` | `PATCH` | `/users/me` | Trả `AuthUser` |
| `changePassword(payload)` | `POST` | `/auth/change-password` | Trả `{ success }` |
| `getLoginDevices()` | `GET` | `/auth/devices` | Trả `LoginDevice[]` |
| `revokeDevice(deviceId)` | `DELETE` | `/auth/devices/{deviceId}` | Thu hồi phiên của thiết bị |
| `switchRole(role)` | — | — | **Chỉ mock** (tuỳ chọn, `switchRole?`) |

### Payload

```ts
LoginPayload            { code: string; password: string; rememberMe?: boolean }
                        // `code` = mã sinh viên (7 chữ số) hoặc mã cán bộ (GV…, AD…)
RegisterPayload         { fullName; code; email?; role: 'student'|'teacher';
                          majorId?; className?; password; confirmPassword; agreeTerms }
                        // sinh viên: `code` bắt buộc khớp ^(23|24|25|26)\d{5}$
                        // `email` không bắt buộc; `className` do backend suy ra từ `code`, không tin client
ForgotPasswordPayload   { email: string }
ResetPasswordPayload    { token: string; password: string; confirmPassword: string }
UpdateProfilePayload    { fullName?; phone?; bio?; learningGoal?; careerInterest?;
                          dailyStudyTargetMinutes?; weeklyStudyTargetMinutes?;
                          preferredLearningStyle?: 'visual'|'reading'|'practice'|'mixed' }
ChangePasswordPayload   { currentPassword: string; newPassword: string; confirmPassword: string }
```

### Ngữ cảnh nhà trường (Bổ sung A)

Nguồn chuẩn: `src/lib/school.ts` (`SCHOOL`, `CLASS_CODES`, `COHORT_CODES`, `STUDENT_CODE_REGEX`).

- Trường: **Trường Đại học Thái Bình** — Khoa **Công nghệ và Kỹ thuật**, ngành **Công nghệ thông tin**.
- Lớp hợp lệ: `DH12-CNTT`, `DH13-CNTT`, `DH14-CNTT`, `DH15-CNTT`.
- Mã sinh viên hợp lệ: `^(23|24|25|26)\d{5}$` (7 chữ số). Hai số đầu = năm vào học:
  `23 → DH12`, `24 → DH13`, `25 → DH14`, `26 → DH15`.
- **Quy tắc bắt buộc cho backend**: `studentCode`, `className`, `cohort` phải được suy ra từ mã
  người dùng nhập ở phía server; không nhận `className`/`cohort` tuỳ ý từ client.
  `StudentProfile` trả về gồm `studentCode`, `className` (`ClassCode`), `cohort` (`CohortCode`).

### Phản hồi `AuthSession`

```ts
interface AuthSession {
  user: AuthUser;
  expiresAt: ISODateString;
  // chế độ thật: token do backend đặt trong cookie httpOnly, không nằm trong payload
}
```

### Hành vi ở chế độ mock

- Mật khẩu chung của mọi tài khoản demo: `123456` (`DEMO_PASSWORD`).
- Tài khoản demo (đăng nhập bằng **mã**): `2300273` (sinh viên, lớp DH12-CNTT),
  `GV0219` (giảng viên), `AD0001` (quản trị) — hoặc bằng email tương ứng
  `sinhvien@alh.edu.vn`, `giangvien@alh.edu.vn`, `admin@alh.edu.vn`. Xem `DEMO_ACCOUNTS`.
- Mã sinh viên mẫu trong dữ liệu mock: `2300273`, `2400158`, `2500342`, `2600091`… (khớp regex trên).
- `requestPasswordReset` trả mã đặt lại (`ALH-XXXXXX`) ngay trong `message` để tiện thử nghiệm.
- `switchRole` chỉ tồn tại ở mock, dùng cho tiện ích "chuyển vai trò demo" trên topbar.

---

## 3. Module người dùng — `usersService`

Nguồn: `src/services/users.service.ts` · mock: `src/services/mock/users.mock.ts`
Quyền: `admin:manage-users` (hầu hết endpoint).

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `list(filters)` | `GET` | `/users?role&status&search&majorId&className&cohort&page&pageSize` |
| `getById(userId)` | `GET` | `/users/{userId}` |
| `create(payload)` | `POST` | `/users` |
| `update(userId, payload)` | `PATCH` | `/users/{userId}` |
| `remove(userId)` | `DELETE` | `/users/{userId}` |
| `bulkUpdateStatus(userIds, status)` | `POST` | `/users/bulk-status` |
| `getTeacherProfile(userId)` | `GET` | `/teachers/{userId}/profile` |
| `exportCsv(filters)` | `GET` | `/users/export.csv` |

- `bulkUpdateStatus` trả `{ updated: number }`.
- `exportCsv` trả `text/csv` (client tải trực tiếp, không qua `httpRequest` bóc envelope nếu
  backend trả `Content-Type: text/csv`).

---

## 4. Module môn học — `coursesService`

Nguồn: `src/services/courses.service.ts` · mock: `src/services/mock/courses.mock.ts`

| Hàm | Method | Endpoint | Trả về |
| --- | --- | --- | --- |
| `list(params)` | `GET` | `/courses?semesterId&majorId&search` | `Course[]` |
| `getById(courseId)` | `GET` | `/courses/{courseId}` | `Course` |
| `getChapters(courseId)` | `GET` | `/courses/{courseId}/chapters` | `Chapter[]` |
| `getEnrolled()` | `GET` | `/courses/enrolled/me` | `EnrolledCourse[]` |
| `getProgressSummary(courseId?)` | `GET` | `/courses/{courseId}/progress` hoặc `/courses/progress/me` | `CourseProgressSummary[]` |
| `listMajors()` | `GET` | `/majors` | `Major[]` |
| `listSemesters()` | `GET` | `/semesters` | `Semester[]` |
| `getCurrentSemester()` | `GET` | `/semesters/current` | `Semester` |

Dữ liệu mock: 9+ môn CNTT (`crs_dsa`, `crs_db`, `crs_web`, `crs_java`, `crs_net`, `crs_os`,
`crs_py`, …), mỗi môn có chương, màu nhận diện (`colorHex`) và tiến độ của sinh viên demo.

---

## 5. Module theo dõi học tập — `studyService`

Nguồn: `src/services/study.service.ts` · mock: `src/services/mock/study.mock.ts`

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `getStats(range)` | `GET` | `/study/stats?range=day\|week\|month\|semester\|all` |
| `getSessions(filters)` | `GET` | `/study/sessions?from&to&courseId&resourceType&page&pageSize` |
| `getResumePoints(limit?)` | `GET` | `/study/resume-points?limit` |
| `sendHeartbeat(payload)` | `POST` | `/study/heartbeat` |
| `sendHeartbeatBeacon(payload)` | `POST` | `/study/heartbeat` (qua `sendBeacon`, không chờ phản hồi) |
| `startSession(payload)` | `POST` | `/study/sessions` |
| `endSession(payload)` | `POST` | `/study/sessions/{sessionId}/end` |
| `saveVideoProgress(input)` | `POST` | `/study/progress/{videoId}` |
| `saveReadingProgress(input)` | `POST` | `/study/reading/{documentId}` |
| `markCompleted(resourceId, type)` | `POST` | `/study/complete/{resourceId}` |
| `exportCsv(filters)` | `GET` | `/study/sessions/export.csv` |
| `getPomodoroSummary()` | `GET` | `/study/pomodoro/summary` |
| `syncOfflineHeartbeats(payloads)` | `POST` | `/study/heartbeat/batch` |

### `StudyHeartbeatPayload`

Nguồn chân lý: `src/types/study.ts` (`StudyHeartbeatPayload`). Tài liệu này chỉ mô tả ý nghĩa
từng trường — nếu có khác biệt thì **kiểu trong mã nguồn thắng**.

```ts
interface StudyHeartbeatPayload {
  sessionId: ID;                  // phiên học tạo bởi POST /study/sessions
  resourceId: ID;                 // tài liệu/video/quiz/...
  resourceType: 'document' | 'video' | 'quiz' | 'flashcard' | 'code' | 'essay' | 'other';
  activeSeconds: number;          // số giây học hiệu quả tích luỹ trong phiên
  position: number;               // vị trí hiện tại (giây với video, số trang với PDF)
  segments?: WatchSegment[];      // các đoạn [start, end] đã xem, đã gộp
  occurredAt: ISODateString;      // thời điểm client gửi, dùng phát hiện lệch đồng hồ
  courseId?: ID;
  device: 'desktop' | 'tablet' | 'mobile';
}
```

- `segments` là các đoạn **đã gộp** (khoảng hở ≤ 0,5 giây coi như liền nhau) nên backend
  có thể ghi đè thay vì cộng dồn.
- `saveVideoProgress` nhận thêm `coveragePercent`; `saveReadingProgress` nhận
  `{ documentId, page, pageCount, coveragePercent? }` và backend lấy giá trị lớn hơn giữa
  phần trăm do client tính và ước lượng theo trang hiện tại.

### `HeartbeatResult`

```ts
{ recorded: boolean; todayMinutes: number; xpEarned: number; warning?: string }
```

Backend nên:
1. Gộp các `segments` gửi lên với dữ liệu đã có (tránh cộng trùng khi tua lại).
2. Từ chối/nghi vấn khi tốc độ phát bất thường hoặc tần suất tua quá cao (`ANTI_CHEAT`).
3. Chỉ cho `markCompleted` khi `coveragePercent >= NEXT_PUBLIC_COMPLETION_THRESHOLD` (mặc định `80`).

### Kiểm thử lõi toán học

Hai mô-đun thuần (pure) chứa toàn bộ phép tính đo thời gian học, đều có kiểm thử đơn vị:

| Mô-đun | Vai trò | Kiểm thử |
| --- | --- | --- |
| `src/lib/segments.ts` | Gộp đoạn đã xem, tổng thời gian hiệu quả, % bao phủ, ngưỡng hoàn thành | `src/lib/__tests__/segments.test.ts` |
| `src/lib/study-clock.ts` | Bộ quyết định "có tính giây này không" mỗi nhịp 1 giây (ẩn tab, mất tiêu điểm, video tạm dừng, rảnh 5 phút, chờ tương tác với PDF, khoá tab khác) | `src/lib/__tests__/study-clock.test.ts` |

`src/lib/study-time.ts` chỉ còn là lớp re-export để giữ tương thích cho mã cũ.

---

## 6. Module trò chơi hoá — `gamificationService`

Nguồn: `src/services/gamification.service.ts` · mock: `src/services/mock/gamification.mock.ts`

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `getRewards()` | `GET` | `/gamification/rewards/me` → `RewardsSummary` |
| `getProgress()` | `GET` | `/gamification/progress/me` → `UserProgress` |
| `getStreak()` | `GET` | `/gamification/streak/me` → `StreakInfo` |
| `getBadges()` | `GET` | `/gamification/badges/me` → `BadgeCollection` |
| `getQuests()` | `GET` | `/gamification/quests/me` → `QuestBoard` |
| `claimQuest(questId)` | `POST` | `/gamification/quests/{questId}/claim` |
| `getLeaderboard(scope, period)` | `GET` | `/gamification/leaderboard?scope&period` |
| `getHeatmap()` | `GET` | `/gamification/heatmap/me` → `ActivityHeatmap` |
| `getLevels()` | `GET` | `/gamification/levels` → `LevelDefinition[]` |
| `getLedger(params)` | `GET` | `/gamification/ledger` → `XpLedgerPage` |

`claimQuest` trả `{ questId, xpEarned, quotaEarned, newLevel? }`.
`RewardsSummary` gộp sẵn `progress`, `streak`, `questBoard`, `badgeCollection`, `leaderboard`,
`recentXpEvents`, `antiAbuseRules` — trang tổng quan và topbar dùng chung một truy vấn.

---

## 7. Module thông báo — `notificationsService`

Nguồn: `src/services/notifications.service.ts` · mock: `src/services/mock/notifications.mock.ts`

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `getSummary()` | `GET` | `/notifications/summary` → `NotificationSummary` |
| `list(filters)` | `GET` | `/notifications?unreadOnly&types[]&page&pageSize` |
| `markRead(id)` | `PATCH` | `/notifications/{id}/read` |
| `markAllRead()` | `POST` | `/notifications/read-all` → `{ updated }` |
| `remove(id)` | `DELETE` | `/notifications/{id}` |
| `getPreferences()` | `GET` | `/notifications/preferences` |
| `updatePreferences(patch)` | `PATCH` | `/notifications/preferences` |

`NotificationPreferences` gồm `channels { inApp, email, browserPush }`,
`quietHours { enabled, from, to }` và `dailyDigest`.

---

## 8. Module AI cố vấn — `aiService`

Nguồn: `src/services/ai.service.ts` · mock: `src/services/mock/ai.mock.ts`

Mốc 1 chỉ cần phần dữ liệu phục vụ trang tổng quan và cài đặt AI.
Hội thoại/streaming thuộc **mốc 3**.

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `getQuota()` | `GET` | `/ai/quota` | `AiQuota` (đã dùng/còn lại, kênh miễn phí) |
| `getSuggestions(limit?)` | `GET` | `/ai/suggestions?limit` | Sinh theo luật, **không** gọi model |
| `getSavingTip()` | `GET` | `/ai/saving-tip` | Token/chi phí tiết kiệm tuần này |
| `getFaqEntries(query?)` | `GET` | `/ai/faq?courseId&search` | Kho FAQ dùng chung |
| `findSimilarQuestions(question)` | `POST` | `/ai/similar-questions` | Gợi ý **trước khi** gọi model |
| `generateDocumentContent(payload)` | `POST` | `/ai/document-content` | Mốc 2: "Tóm tắt chương" / "Flashcard từ trang" |

### Sinh nội dung từ học liệu (mốc 2)

```ts
interface AiGenerationRequest {
  documentId: ID;
  kind: 'chapter-summary' | 'page-flashcards';
  chapterId?: ID;   // với chapter-summary
  pageNumber?: number; // với page-flashcards
}

interface AiGenerationResult {
  billed: boolean;          // false khi dùng lại nội dung đã sinh (dùng chung)
  origin: AiAnswerOrigin;
  quotaRemaining: number;   // số lượt AI còn lại sau khi sinh
  cached: boolean;
  summary?: { chapterId?: ID; title: string; content: string; keyPoints: string[] };
  flashcards?: Array<{ id: ID; front: string; back: string }>;
}
```

Quy tắc ở UI (`/documents/[id]`): nếu tài liệu đã có sẵn tóm tắt/flashcard thì hiển thị luôn
(phản hồi `billed: false`) — không gọi AI; nếu chưa có, nút hành động hiển thị tia sét + chú
thích **"Tốn 1 lượt AI"** trước khi gọi, và chip "Lượt AI" trên thanh trên cùng cập nhật ngay
bằng `quotaRemaining`.

### `AiQuota`

```ts
interface AiQuota {
  dailyLimit: number;
  used: number;
  remaining: number;
  resetsAt: ISODateString;
  freeChannelsAvailable: { faq: number; cache: number; forum: number };
}
```

### Nhãn nguồn trả lời (`AiAnswerOrigin`)

`faq`, `cache`, `forum`, `document-small-model`, `strong-model`, `no-context`, `refused`,
`document-retrieval`. Mỗi nhãn có metadata hiển thị và cờ `billed` (có tốn lượt AI hay không) trong
`AI_ORIGIN_META` (`src/lib/constants.ts`). Chỉ hai nhãn `document-small-model` và
`strong-model` là `billed: true` (chi tiết đầy đủ ở **mục 12.6**).

### Tiết kiệm AI (yêu cầu xuyên suốt)

Thứ tự xử lý một câu hỏi ở mốc 3 (backend nên phản ánh đúng thứ tự này):

1. **FAQ** — khớp câu hỏi thường gặp ⇒ trả lời miễn phí.
2. **Cache** — câu hỏi tương tự đã trả lời gần đây ⇒ trả lời miễn phí.
3. **Diễn đàn** — câu hỏi trùng đã có người trả lời ⇒ dẫn nguồn, miễn phí.
4. **Gợi ý câu hỏi tương tự** cho người dùng trước khi gọi model.
5. **Model nhỏ** trên tài liệu môn học (1 lượt).
6. **Model mạnh** khi dữ liệu nội bộ không đủ (1 lượt).

Ghi chú kỹ thuật:
- Ô nhập của người dùng bị **cắt gọn** trước khi gửi (`AI_INPUT_MAX_CHARS = 1500`);
  ô dán code ở chế độ "Giải thích code" giới hạn `AI_CODE_MAX_LINES = 120` dòng.
- Chi phí ước tính: `TOKENS_PER_1000_CHARS = 250`.
- Header/tooltip "Tốn 1 lượt AI" hiển thị theo `billed`.
- Hợp đồng đầy đủ của mốc 3 (phân luồng, streaming, quota, trích dẫn) ở **mục 12**.

---

## 9. Module tổng quan — `dashboardService`

Nguồn: `src/services/dashboard.service.ts` · mock: `src/services/mock/dashboard.mock.ts`

| Hàm | Method | Endpoint | Trả về |
| --- | --- | --- | --- |
| `getSummary()` | `GET` | `/dashboard/summary` | `DashboardSummary` |
| `getWeeklyComparison()` | `GET` | `/dashboard/study-comparison` | `WeeklyStudyComparison` |

**Khuyến nghị mạnh cho backend**: tổng hợp sẵn một payload duy nhất cho trang tổng quan
(lời chào, mục tiêu hôm nay, tiếp tục học, thống kê tuần, heatmap, tiến độ lộ trình,
flashcard đến hạn, deadline, gợi ý AI, nhiệm vụ, tiến độ môn học) để trang chỉ cần **một**
request. Bản mock hiện tổng hợp song song từ các service con (xem `dashboard.mock.ts`).

`DashboardSummary` **không** chứa huy hiệu/bảng xếp hạng; phần này lấy riêng từ
`gamificationService.getRewards()` và dùng chung cache truy vấn `['gamification','rewards']`
với chip XP trên topbar.

---

## 10. Bảng đối chiếu dịch vụ ↔ quyền

| Service | Quyền tiêu biểu |
| --- | --- |
| `authService` | Công khai (login/register/forgot) + `auth/me`, `devices` |
| `usersService` | `admin:manage-users` |
| `coursesService` | `library:view-school`, `library:view-personal` |
| `documentsService` | `library:view-school`, `library:view-personal`, `library:manage-personal`, `library:manage-official`, `library:author-lecture-notes`, `library:share-to-community` |
| `studyService` | `study:track`, `study:view-stats`, `study:export-report` |
| `gamificationService` | `progress:view-gamification` |
| `notificationsService` | Mọi vai trò đã đăng nhập |
| `aiService` | `ai:chat`, `ai:view-cost`, `ai:configure` |
| `dashboardService` | Mọi vai trò đã đăng nhập |
| `flashcardsService` | `practice:flashcard` (dữ liệu cá nhân theo tài khoản) |
| `quizService` | `practice:quiz` (học sinh làm bài; giảng viên `practice:manage-question-bank` để soạn) |
| `placementService` | `practice:quiz` (kết quả dùng lại cho lộ trình & mức thành thạo) |
| `roadmapService` | `progress:view-roadmap` |
| `knowledgeService` | `progress:use-knowledge-graph` |
| `careerService` | `progress:view-roadmap` (cố vấn nghề nghiệp, gợi ý tham khảo) |
| `learningEventsService` | Mọi vai trò đã đăng nhập (phát sự kiện học tập; XP xử lý ở mốc 6) |

Ma trận đầy đủ nằm ở `src/lib/permissions.ts` (`ROLE_PERMISSIONS`, `can`, `canAny`, `canAll`).

### 10.1. Phương thức chỉ có ở mock (chưa có endpoint backend)

Test hợp đồng `src/services/__tests__/service-contract.test.ts` cho phép đúng các phương thức
sau vắng mặt ở bản HTTP. Đây là thao tác **demo/giảng viên chưa có endpoint thật**, không phải
endpoint bị bỏ sót:

| Service | Phương thức | Lý do |
| --- | --- | --- |
| `authService` | `switchRole` | Chuyển nhanh vai trò trong bản demo; backend thật dùng đăng nhập/phiên thật |
| `codeService` | `createProblem`, `updateProblem`, `removeProblem`, `getProblemForTeacher` | Soạn/quản lý bài code của giảng viên chưa mở API |
| `quizService` | `createQuestion`, `listAiGeneratedQuestions`, `reviewAiQuestion`, `removeBank` | Ngân hàng câu hỏi/AI duyệt câu hỏi chưa mở API |
| `essaysService` | `createAssignment`, `updateRubric` | Soạn đề/rubric tự luận chưa mở API |

Khi backend bổ sung các endpoint này, chỉ cần thêm phương thức vào `httpXxxService` tương ứng và
xoá dòng tương ứng khỏi `OPTIONAL_HTTP_METHODS`; test hợp đồng sẽ chặn mọi sai lệch chữ ký còn lại.

---

## 11. Mốc 2 — thư viện học liệu, trình xem/trình phát & nội dung bài giảng

### 11.1. Nội dung bài giảng dưới video/PDF (Bổ sung B)

Người soạn: **giảng viên / quản trị** (quyền `library:author-lecture-notes`). Sinh viên chỉ đọc.
Nội dung lưu dưới dạng **mảng block JSON có `version`** — **không** tốn lượt AI.

| Hàm | Method | Endpoint | Quyền |
| --- | --- | --- | --- |
| `getLectureNotes(documentId)` | `GET` | `/documents/{documentId}/lecture-notes` | mọi vai trò đã đăng nhập |
| `saveLectureNotes(documentId, payload)` | `PUT` | `/documents/{documentId}/lecture-notes` | `library:author-lecture-notes` |
| `publishLectureNotes(documentId, payload)` | `POST` | `/documents/{documentId}/lecture-notes/publish` | `library:author-lecture-notes` |
| `listLectureNoteVersions(documentId)` | `GET` | `/documents/{documentId}/lecture-notes/versions` | `library:author-lecture-notes` |
| `restoreLectureNoteVersion(documentId, versionId)` | `POST` | `/documents/{documentId}/lecture-notes/versions/{versionId}/restore` | `library:author-lecture-notes` |

```ts
type LectureNoteBlockType = 'markdown' | 'code' | 'image' | 'table' | 'callout';
type LectureNoteLanguage = 'c' | 'cpp' | 'java' | 'python' | 'sql' | 'javascript';

interface LectureNoteBlockBase {
  id: ID;
  type: LectureNoteBlockType;
  videoTimestamp?: number | null; // giây, bấm để seekTo
}
interface MarkdownBlock extends LectureNoteBlockBase { type: 'markdown'; markdown: string }
interface CodeBlock extends LectureNoteBlockBase {
  type: 'code'; language: LectureNoteLanguage; code: string; fileName?: string;
  highlightLines?: number[];   // dòng cần tô sáng (bắt đầu từ 1)
  runnable?: boolean;          // nút "Mở trong trình luyện code"
}
interface ImageBlock extends LectureNoteBlockBase { type: 'image'; url: string; caption?: string }
interface TableBlock extends LectureNoteBlockBase { type: 'table'; headers: string[]; rows: string[][]; caption?: string }
interface CalloutBlock extends LectureNoteBlockBase { type: 'callout'; tone: 'note'|'warning'|'tip'; title?: string; markdown: string }

type LectureNoteBlock = MarkdownBlock | CodeBlock | ImageBlock | TableBlock | CalloutBlock;

interface LectureNoteDocument {
  documentId: ID;
  version: number;                 // tăng mỗi lần xuất bản
  status: 'draft' | 'published';
  blocks: LectureNoteBlock[];
  updatedAt: ISODateString;
  updatedBy: DocumentAuthor;
  draft?: { blocks: LectureNoteBlock[]; savedAt: ISODateString; savedBy: DocumentAuthor }; // nháp chỉ người soạn thấy
  pendingChanges: number;          // số lượt sửa kể từ lần xuất bản gần nhất
}

interface LectureNoteVersion {
  id: ID; documentId: ID; version: number; blocks: LectureNoteBlock[];
  note: string; createdAt: ISODateString; createdBy: DocumentAuthor; isCurrent: boolean;
}

// saveLectureNotes: { blocks, note? }  — tự lưu nháp (PUT)
// publishLectureNotes: { blocks?, note? } — chốt phiên bản mới (POST .../publish)
```

Quy tắc hiển thị: nút "Sửa nội dung"/"Lịch sử phiên bản" chỉ hiện khi người dùng có quyền
`library:author-lecture-notes` **và** tài liệu đã có nội dung; sinh viên luôn chỉ đọc.
Nhãn "Không tốn lượt AI" nhắc rằng nội dung này không gọi mô hình.

### 11.2. Điểm ghi nhớ của sinh viên (Bổ sung C)

Lưu theo tài khoản, riêng tư, đồng bộ nhiều thiết bị. Loại dữ liệu: `VideoBookmark` (`src/types/study.ts`).

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `listBookmarks(filters?)` | `GET` | `/study/bookmarks?courseId&videoId&search&sortBy` → `VideoBookmarkListItem[]` |
| `createBookmark(payload)` | `POST` | `/study/bookmarks` → `VideoBookmark` |
| `updateBookmark(bookmarkId, payload)` | `PATCH` | `/study/bookmarks/{bookmarkId}` |
| `removeBookmark(bookmarkId)` | `DELETE` | `/study/bookmarks/{bookmarkId}` |

```ts
interface VideoBookmark {
  id: ID; videoId: ID; userId: ID;
  timeSeconds: number; label: string; note?: string;
  createdAt: ISODateString;
}
// Tạo:   NewVideoBookmarkPayload = { videoId; timeSeconds; label; note? }
// Sửa:   UpdateVideoBookmarkPayload = { label?; note?; timeSeconds? }
// Lọc:   VideoBookmarkFilters = { courseId?; videoId?; search?; sortBy?: 'recent'|'time'|'title' }
```

- Deep link mở video tại đúng thời điểm: `/video/{videoId}?t={timeSeconds}`.
- Phím tắt `B` tạo điểm ghi nhớ tại vị trí phát hiện tại; điểm ghi nhớ hiển thị dạng chip
  trên thanh tiến trình video và được lọc theo môn/video ở trang `/bookmarks`.
- Trang `/bookmarks` dùng `VideoBookmarkListItem` (đã kèm tên video, môn, chương, thời lượng,
  `timecode` định dạng sẵn) và nhóm theo môn; bộ lọc `{ courseId, videoId, search, sortBy }`
  với `sortBy: 'recent' | 'time' | 'title'`. Bấm điểm ghi nhớ điều hướng tới `/video/{id}?t=`.
- Hộp thoại tạo/sửa cho phép **sửa trực tiếp ô thời điểm** (giây) bên cạnh nút "Lấy mốc hiện tại".

### 11.3. Thư viện học liệu (nhóm tài liệu, lọc, thêm tài liệu, xử lý AI)

Nguồn: `src/services/documents.service.ts` · mock: `src/services/mock/documents.mock.ts`

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `list(filters)` | `GET` | `/documents?scope&q&courseId&semesterId&resourceType&difficulty&officialLevel&tagIds&sortBy&sortDir&semanticSearch&onlyFavorites&page&pageSize` |
| `getById(documentId)` | `GET` | `/documents/{documentId}` |
| `listVideos()` | `GET` | `/documents/videos` |
| `listTags()` | `GET` | `/documents/tags` |
| `toggleFavorite(documentId)` | `POST` | `/documents/{documentId}/favorite` |
| `previewYouTube(url)` | `POST` | `/documents/preview/youtube` → `YouTubePreview` |
| `previewLink(url)` | `POST` | `/documents/preview/link` → `LinkPreview` |
| `upload(payload, onProgress?)` | `POST` | `/documents/upload` (multipart: `file`, `subtitle`, `meta`) |
| `addLink(payload)` | `POST` | `/documents/link` |
| `remove(documentId)` | `DELETE` | `/documents/{documentId}` |
| `getProcessingState(documentId)` | `GET` | `/documents/{documentId}/processing` → `ProcessingState` |

- `scope`: `school` (tài liệu nhà trường — sinh viên chỉ đọc) | `personal` | `community`.
- Lọc theo trường (**Trường Đại học Thái Bình — Khoa Công nghệ và Kỹ thuật**) và lớp
  (`DH12-CNTT`…`DH15-CNTT`) do backend suy ra từ mã sinh viên, không nhận từ client.
- `ProcessingState.stage`: `queued → extracting → embedding → ready`; client hỏi lại mỗi
  1,5 giây trong hộp thoại thêm tài liệu (bản mock tiến triển theo `PROCESSING_TIMELINE`),
  chỉ hiện nút "Mở ngay" khi `stage === 'ready'`.
- `upload` trả về `Document` với `processing` ban đầu; backend thật nên trả `202` + `id`
  để client hỏi trạng thái, tránh giữ request dài.
- Video tải lên (`resourceType: 'video'`) dùng `fileUrl` + `subtitleUrl` (.srt/.vtt).
  Link YouTube dùng `externalUrl` + `youtubeId` và `durationSeconds` do server xác thực.

### 11.4. Trình xem tài liệu (PDF/slide/Word) và ghi chú neo theo đoạn

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `getOutline(documentId)` | `GET` | `/documents/{documentId}/outline` → `DocumentOutlineItem[]` |
| `getViewerSummary(documentId)` | `GET` | `/documents/{documentId}/ai-summary` → `DocumentViewerSummary` |
| `searchInDocument(documentId, q)` | `GET` | `/documents/{documentId}/search?q` → `DocumentSearchHit[]` |
| `listNotes(documentId)` | `GET` | `/documents/{documentId}/notes` |
| `createNote(documentId, payload)` | `POST` | `/documents/{documentId}/notes` |
| `updateNote(noteId, payload)` | `PATCH` | `/documents/notes/{noteId}` |
| `removeNote(noteId)` | `DELETE` | `/documents/notes/{noteId}` |

- Ghi chú neo theo đoạn: `CreateDocumentNotePayload { pageNumber, content, color,
  anchorText?, highlightedText? }` — `anchorText` là văn bản đã bôi đen (để hiển thị lại
  đúng vị trí khi mở lại tài liệu).
- Tìm trong tài liệu chạy ở **server** trên mục lục + các đoạn văn bản đã trích xuất
  (`fromOutline` cho biết kết quả đến từ mục lục); client không cần text-layer của PDF.
- `getViewerSummary` trả về nội dung **có sẵn** (`chapterSummaries`, `pageSummaries`,
  `generatedBy: 'shared' | 'mine'`). Khi chưa có, client gọi `aiService.generateDocumentContent`
  và **có tốn 1 lượt AI** (hiển thị tia sét + chú thích "Tốn 1 lượt AI" trước khi gọi).
- Tiến độ đọc lưu qua `POST /study/reading/{documentId}` (§5).

### 11.5. Trình phát video và ghi chú theo thời điểm

| Hàm | Method | Endpoint |
| --- | --- | --- |
| `getPlayerData(documentId)` | `GET` | `/documents/{documentId}/player` → `VideoPlayerData` |
| `createVideoNote(videoId, payload)` | `POST` | `/documents/{videoId}/video-notes` |
| `updateVideoNote(noteId, payload)` | `PATCH` | `/documents/video-notes/{noteId}` |
| `removeVideoNote(noteId)` | `DELETE` | `/documents/video-notes/{noteId}` |

`VideoPlayerData` gộp một lần gọi: `document`, `chapters`, `transcript`, `insights`, `faqs`,
`notes`, `bookmarks`, `progress` — trang `/video/[id]` chỉ cần **một** request.
`CreateVideoNotePayload { timeSeconds, content }`.

**Trục thời gian chuẩn của video**: `document.durationSeconds` là mốc duy nhất dùng chung cho
chương, transcript, điểm ghi nhớ và phần trăm bao phủ. Với video YouTube, giá trị này do
backend trả về (bản mock dùng `youtubeDuration()` sinh theo mã video, không phải thời lượng
thật của YouTube — xem ghi chú ở README).

---

## 12. Mốc 3 — AI cố vấn: phân luồng tiết kiệm, trích dẫn, quota & streaming

Nguồn: `src/services/ai.service.ts` · mock: `src/services/mock/ai.mock.ts` · đường ống:
`src/services/mock/ai-router.ts` · logic thuần: `src/lib/ai-{quota,questions,citations}.ts`.

### 12.1. Endpoint

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `getQuotaState()` | `GET` | `/ai/quota/state` | `QuotaState` đã chuẩn hoá theo **ngày giờ Việt Nam** |
| `getConfig()` | `GET` | `/ai/config` | `AiConfig`: ngưỡng khớp, model, giới hạn ký tự |
| `listCacheEntries(courseId?)` | `GET` | `/ai/cache?courseId` | Cache ngữ nghĩa dùng chung (chỉ đọc) |
| `listForumThreads(courseId?)` | `GET` | `/ai/forum?courseId` | Chủ đề diễn đàn làm kênh miễn phí |
| `findQuickSuggestions(question, options?)` | `POST` | `/ai/quick-suggestions` | Gợi ý tức thời khi đang gõ (**miễn phí**) |
| `listpairs(query?)` | `GET` | `/ai/pairs?search&courseId&mode&pinnedFirst` | Hội thoại của người dùng hiện tại |
| `getpair(id)` | `GET` | `/ai/pairs/:id` | `AipairDetail` (kèm tin nhắn) |
| `createpair(payload)` | `POST` | `/ai/pairs` | `mode`, `scope` (`AiScopeConfig`), ngữ cảnh tài liệu |
| `updatepair(id, payload)` | `PATCH` | `/ai/pairs/:id` | Đổi chế độ/phạm vi/ghim |
| `renamepair(id, title)` | `POST` | `/ai/pairs/:id/rename` | Đổi tiêu đề |
| `togglePinpair(id)` | `POST` | `/ai/pairs/:id/pin` | Ghim/bỏ ghim |
| `deletepair(id)` | `DELETE` | `/ai/pairs/:id` | Xoá kèm toàn bộ tin nhắn |
| `sendMessage(payload)` | `POST` | `/ai/messages` | Trả về trọn vẹn (không streaming) |
| `streamMessage(payload, callbacks)` | `POST` | `/ai/messages` (fallback) | Khi backend mở SSE: `/ai/messages/stream`, xem 12.2 |
| `sendFeedback(payload)` | `POST` | `/ai/messages/:id/feedback` | `like`/`dislike` (huỷ bằng `null`) |
| `reportAnswer(payload)` | `POST` | `/ai/messages/:id/report` | Báo câu trả lời sai (lý do + ghi chú) |
| `escalateToTeacher(payload)` | `POST` | `/ai/escalations` | Phiếu chuyển giảng viên (hộp thư GV ở mốc 7) |
| `listUsageLogs(query?)` | `GET` | `/ai/usage-logs?userId&role&origin&courseId&limit` | `AiUsageLog` cho dashboard chi phí (mốc 7) |

`SendAiMessagePayload` (mốc 3):

```ts
interface SendAiMessagePayload {
  pairId?: ID;
  content: string;
  mode: 'rag' | 'socratic' | 'code-explain' | 'career-advice';
  scope: AiScopeConfig;
  contextDocumentId?: ID;      // tài liệu/video đang xem
  contextPage?: number;        // trang PDF đang xem
  contextTimeSeconds?: number; // giây đang xem ở video
  contextSelectedText?: string;// đoạn người dùng bôi đen
  codeBlock?: { language: string; code: string };
  clientCacheKey?: string;     // hash(câu hỏi + phạm vi + chế độ)
  stream?: boolean;            // false khi bật "giảm chuyển động"
  allowGeneralKnowledge?: boolean; // người dùng đồng ý tốn 1 lượt cho kiến thức chung
}
```

### 12.2. Streaming (SSE)

`POST /ai/messages/stream` trả `text/event-stream`, mỗi sự kiện là một `AiStreamEvent`:

| `type` | Trường | Ý nghĩa |
| --- | --- | --- |
| `meta` | `messageId`, `origin`, `billed`, `cached`, `pairId` | Gửi **trước tiên** để UI hiện nhãn nguồn + biết có tốn lượt |
| `token` | `token` | Một phần nội dung (Markdown, có thể chứa `[n]`) |
| `citation` | `citation` | Một `AiCitation` đã resolve (kèm trang/giây) |
| `follow-up` | `questions[]` | Câu hỏi gợi ý tiếp theo |
| `done` | `message` | `AiMessage` hoàn chỉnh (đã lưu) |
| `error` | `message`, `code` | Lỗi; UI hiện toast và giữ lại câu hỏi trong ô nhập |

- Backend phải **huỷ được** giữa dòng: client gọi `handle.abort()` (nút "Dừng") ⇒ dừng đọc stream,
  giữ phần nội dung đã nhận và **không** tính thêm gì.
- Chỉ số `billed` trong `meta` là nguồn sự thật để UI hiện "Tốn 1 lượt AI".
- Ở chế độ mock, `stream: false` ⇒ trả cả câu trả lời trong **một** gói `token`;
  UI tự tắt streaming khi người dùng bật "giảm chuyển động" (`prefers-reduced-motion`).
- **Hiện trạng HTTP client:** `httpAiService.streamMessage` chưa mở SSE. Để không treo UI khi
  `NEXT_PUBLIC_USE_MOCK=false`, nó gọi `POST /ai/messages` với `stream: false`, rồi phát lần lượt
  `meta` → `token` → `citation` → `follow-up` → `done`. Khi backend mở endpoint SSE, thay phần thân
  hàm bằng `fetch` + `ReadableStream`; contract callback và kiểu `AiStreamEvent` giữ nguyên.

### 12.3. Quota theo ngày giờ Việt Nam (UTC+7)

```ts
interface QuotaState {
  userId: ID; role: UserRole;
  quotaDate: string;     // yyyy-MM-dd theo UTC+7
  dailyLimit: number;    // theo vai trò, lấy từ AiConfig
  usedToday: number; bonusFromBadges: number; savedToday: number;
  remaining: number; resetsAt: ISODateString;  // 00:00 giờ VN ngày kế tiếp
  exhausted: boolean;
}
```

- Ngày quota đổi tại **00:00 giờ Việt Nam** (= 17:00 UTC hôm trước) và bộ đếm tự đặt lại 0.
- **Chỉ** câu trả lời do model sinh (`document-small-model`, `strong-model`, hoặc câu kiến thức
  chung khi người dùng đồng ý) mới trừ 1 lượt. `FAQ`, `cache`, `forum`, `no-context`,
  `document-retrieval` luôn miễn phí.
- Hết lượt: nút gửi chuyển thành **"Tìm trong tài liệu và câu hỏi đã có (miễn phí)"**; nếu câu hỏi
  vẫn cần model thì backend trả về danh sách đoạn tài liệu liên quan kèm trích dẫn
  (`origin = 'document-retrieval'`, `billed: false`).
- `savedToday` đếm số lượt tiết kiệm nhờ dùng kênh miễn phí (hiển thị trong tooltip chip quota).

### 12.4. Đường ống phân luồng (backend phải phản ánh đúng thứ tự này)

Dừng ở **bước đầu tiên đủ tin cậy**; toàn bộ ngưỡng đọc từ `AiConfig` (mốc 7 cho admin chỉnh):

| Bước | Nguồn | Điều kiện dừng | Tốn lượt | `origin` |
| --- | --- | --- | --- | --- |
| 1 | FAQ giảng viên xác nhận | `similarity ≥ faqSimilarityThreshold` | Không | `faq` |
| 2 | Cache ngữ nghĩa dùng chung | `similarity ≥ cacheSimilarityThreshold` | Không | `cache` |
| 3 | Câu hỏi đã có trên diễn đàn | `similarity ≥ forumSimilarityThreshold` | Không | `forum` |
| 4 | Truy xuất tài liệu (top 3–5 đoạn) | `maxScore ≥ documentRetrievalThreshold` | Không (chưa gọi model) | — |
| 5a | Model nhỏ (tra cứu/định nghĩa) | — | **Có (1)** | `document-small-model` |
| 5b | Model mạnh (suy luận/gỡ lỗi/câu dài) | — | **Có (1)** | `strong-model` |
| 4' | Không đủ ngữ cảnh | `maxScore < documentRetrievalThreshold` | Không | `no-context` |

Ghi chú cho backend:

1. Chuẩn hoá câu hỏi **giống client** (bỏ dấu tiếng Việt, viết thường, bỏ từ dừng) rồi mới so khớp
   để cache/FAQ không lệch nhau giữa hai phía. Khoá cache: `hash(câu hỏi + phạm vi + chế độ)`.
2. Điểm truy xuất = `max(similarity(câu hỏi, đoạn văn), 0.95 × keywordScore)`;
   `keywordScore = min(1, số từ khoá khớp / max(3, min(số từ khoá, 6)))`.
3. Chỉ bước 5 sinh kết quả mới ⇒ **ghi lại vào cache dùng chung kèm trích dẫn** để lần hỏi sau miễn phí.
4. Mỗi lượt xử lý (kể cả miễn phí) ghi một `AiUsageLog` để dựng dashboard chi phí ở mốc 7.
5. Bộ lọc phạm vi: `all` = mọi nguồn trong trường/khoá + tài liệu cá nhân; `school-only` = chỉ học liệu
   nhà trường; `personal-only` = chỉ tài liệu/ghi chú của sinh viên (không dùng FAQ/diễn đàn);
   `course` = theo môn; `document` = đúng một tài liệu/video.
6. Chế độ **gia sư gợi mở**: khi chưa đủ số lượt gợi ý (`SOCRATIC_HINTS_BEFORE_ANSWER = 2`), câu trả lời
   chỉ gồm các câu hỏi gợi mở (`socraticHints`) và **không** tiết lộ đáp án; chỉ khi người dùng xin
   xem đáp án mới trả lời trực tiếp.
7. Chế độ **giải thích code**: nhận `codeBlock`, giới hạn số dòng, chỉ ra lỗi và hướng sửa —
   không đưa lời giải hoàn chỉnh.
8. Trường hợp thiếu ngữ cảnh: trả `origin: 'no-context'` để UI hiện 3 lựa chọn
   (gửi giảng viên / đăng diễn đàn / cho phép trả lời kiến thức chung).
9. Câu trả lời kiến thức chung (`allowGeneralKnowledge = true`) **phải** mở đầu bằng cảnh báo
   rõ ràng rằng nội dung **không** dựa trên tài liệu môn học.

### 12.5. Trích dẫn & deep link

```ts
interface AiCitation {
  id: ID;
  kind: 'document' | 'video' | 'forum' | 'faq' | 'web';
  title: string; subtitle?: string;
  documentId?: ID;
  pageNumber?: number;    // tài liệu PDF/slide
  timeSeconds?: number;   // video
  timeLabel?: string;     // "12:30"
  snippet: string;
  relevance: number;      // 0-1
  fromSharedCache: boolean;
}
```

- Trong nội dung, trích dẫn được viết `[1]`, `[2]`… khớp **thứ tự** trong mảng `citations`.
  UI chuyển `[n]` thành chip bấm được (`#cite-n` nội bộ) — không phụ thuộc riêng vào màu sắc.
- Deep link: tài liệu ⇒ `/documents/{id}?page=45`; video ⇒ `/video/{id}?t=750`.
  Trang tài liệu **đã** nhận `?page=`; trình phát video **đã** nhận `?t=`.
- Video đang mở sẵn: bấm trích dẫn chỉ phát sự kiện nội bộ `alh:seek-to` để tua **tại chỗ**
  (không tải lại trang).
- Nguồn đã bị xoá/không còn `documentId` ⇒ card ở trạng thái vô hiệu hoá và hiện
  **"Nguồn không còn khả dụng"**; câu trả lời dựa trên tài liệu mà **thiếu** trích dẫn hợp lệ bị coi
  là lỗi và UI hiện cảnh báo cho người học.

### 12.6. Nhãn nguồn minh bạch (mục 5)

| `origin` | Nhãn tiếng Việt | Tốn lượt | Khoá i18n |
| --- | --- | --- | --- |
| `faq` | Từ FAQ | Không | `ai.origin.faq` |
| `cache` | Từ cache | Không | `ai.origin.cache` |
| `forum` | Từ diễn đàn | Không | `ai.origin.forum` |
| `document-small-model` | Từ tài liệu (model nhỏ) | **Có** | `ai.origin.documentSmallModel` |
| `strong-model` | Model mạnh | **Có** | `ai.origin.strongModel` |
| `no-context` | Không tìm thấy trong tài liệu | Không | `ai.origin.noContext` |
| `document-retrieval` | Từ tài liệu (miễn phí) | Không | `ai.origin.documentRetrieval` |
| `refused` | Từ chối trả lời | Không | `ai.origin.refused` |

Mỗi nhãn có icon + màu riêng và tooltip giải thích (`ai.originHint.*`) nói rõ câu trả lời đến từ đâu.
Metadata nằm ở `AI_ORIGIN_META` (`src/lib/constants.ts`) với cờ `billed`.

### 12.7. Chuyển giảng viên, báo lỗi & nhật ký

```ts
interface EscalationTicket {
  id: ID; studentId: ID; studentName: string;
  question: string; aiAttempt?: string;
  courseId: ID; pairId?: ID;
  documentId?: ID; pageNumber?: number; timeSeconds?: number;
  status: 'open' | 'answered' | 'closed';   // mock: hiện trong hộp thư GV ở mốc 7
  createdAt: ISODateString;
}

interface AiUsageLog {
  id: ID; userId: ID; role: UserRole;
  origin: AiAnswerOrigin; model: string;
  promptTokens: number; completionTokens: number; totalTokens: number;
  costUsd: number; latencyMs: number; cacheHit: boolean;
  pairId?: ID; courseId?: ID; feature: 'chat' | ...;
  createdAt: ISODateString;
}
```

`POST /ai/messages/:id/report` nhận `{ reason: 'wrong-answer'|'unsafe'|'irrelevant'|'outdated'|'other', comment? }`.
Backend nên gom báo cáo + phiếu chuyển giảng viên vào **cùng một hộp thư** để giảng viên xử lý và
chuyển câu trả lời tốt thành FAQ (mốc 7).

### 12.8. Lưu trữ ở chế độ mock (khác biệt có chủ đích)

- Hội thoại/tin nhắn/cache/quota/phiếu chuyển/nhật ký được lưu trong **localStorage theo từng tài khoản**
  (`alh:ai-state:{userId}`) để dữ liệu sống qua lần tải lại trang; nút **"Đặt lại dữ liệu demo"** trong
  Cài đặt xoá sạch các bản ghi này.
- Chế độ API thật **không** dùng localStorage cho dữ liệu trên — server là nguồn sự thật duy nhất.
  Token phiên vẫn nằm trong cookie `httpOnly` (xem mục 1.2), không lưu token trong localStorage.

---

## 13. Mốc 4 — Học tập thích ứng và luyện tập

Nguồn: `src/services/{flashcards,quiz,placement,roadmap,knowledge,career}.service.ts`,
`src/services/learning-events.service.ts` · mock: `src/services/mock/*.mock.ts` ·
trạng thái dùng chung: `src/services/mock/learning-store.ts` ·
dữ liệu chuẩn: `src/services/mock/data/{concepts,questions,learning,career}.ts` ·
logic thuần (có unit test): `src/lib/{sm2,quiz-scoring,placement,roadmap,mastery,knowledge-gaps,career,graph-layout,vn-date}.ts`.

### 13.1. Nguyên tắc chung (đọc trước khi hiện thực)

- **Không có AI trong mốc 4.** SM-2, trộn câu hỏi, chọn câu thích ứng, xếp lộ trình, mức
  thành thạo, lỗ hổng kiến thức và điểm phù hợp nghề đều là **hàm thuần** trong `src/lib/*`
  và đã có unit test. Backend nên dùng lại đúng công thức đó; nếu backend tự tính, kết quả
  phải khớp test (đặc biệt **ranh giới ngày giờ Việt Nam UTC+7** khi tính "tới hạn").
- Chỉ **hai** nút tốn lượt AI trong mốc 4, và chúng dùng **cùng** bộ đếm quota của mốc 3:
  1. `POST /flashcards/ai-batches/generate` — "Sinh mới" (flashcard do AI sinh cho tài liệu **chưa**
     có sẵn bộ thẻ); tài liệu **đã có** thẻ AI thì trả `origin: 'cache'` và **không** trừ lượt.
  2. `POST /roadmap/paths/:id/tune` — "Tinh chỉnh bằng AI" (`confirmCost: true`).
  Mọi hành động khác (ôn thẻ, làm bài, kiểm tra đầu vào, tạo/tạo lại lộ trình, áp dụng gợi ý,
  sắp xếp lại, khảo sát nghề, tạo lộ trình theo hướng nghề, sơ đồ kiến thức) đều **miễn phí**.
- **XP không được tính ở mốc 4.** Mọi sự kiện học tập được **phát** qua `learningEventsService`
  với `processed: false`; mốc 6 sẽ tiêu thụ để cộng XP/streak.
- Từ vựng dùng chung: câu hỏi, flashcard (qua `concept.deckIds`), tài liệu, video và bài luyện
  code (mốc 5) đều gắn `conceptId`. Nguồn chuẩn là `src/services/mock/data/concepts.ts`
  (~76 khái niệm cho Lập trình C, CTDL&GT, CSDL, Mạng, HĐH, OOP Java, Web, Python, AI).
- **Backend tính vs client tính**: các bảng dưới ghi rõ. Tóm tắt: backend nên tính *danh sách
  tới hạn*, *chấm điểm*, *chọn câu thích ứng*, *xếp lộ trình*, *mức thành thạo* và *lỗ hổng*
  (để nhiều thiết bị thấy cùng dữ liệu); client vẫn có bản thuần tương đương cho chế độ mock
  và để **xem trước** tức thời (ví dụ khoảng cách ôn dưới 4 nút).

### 13.2. Flashcard + ôn tập ngắt quãng (SM-2)

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `getOverview(filters?)` | `GET` | `/flashcards/overview?courseId&documentId` | `FlashcardOverview`: bộ thẻ, `dueToday`, `newAvailable`, lịch 14 ngày, tuỳ chọn, kho AI |
| `listDecks(filters?)` | `GET` | `/flashcards/decks?courseId&documentId` | Danh sách bộ thẻ |
| `getDeck(deckId)` | `GET` | `/flashcards/decks/:deckId` | `FlashcardDeckDetail` (kèm thẻ) |
| `createDeck(payload)` | `POST` | `/flashcards/decks` | Tạo bộ thẻ (Markdown/ngôn ngữ code) |
| `updateDeck(deckId, payload)` | `PATCH` | `/flashcards/decks/:deckId` | Đổi tên/mô tả/màu |
| `deleteDeck(deckId)` | `DELETE` | `/flashcards/decks/:deckId` | Xoá bộ thẻ + thẻ con |
| `listCards(deckId, search?)` | `GET` | `/flashcards/decks/:deckId/cards?search` | Lọc tại chỗ |
| `searchCards(query, limit?)` | `GET` | `/flashcards/cards?q&limit` | **Mới (mốc 4 §7)** cho Ctrl+K; bỏ qua thẻ AI chưa thuộc bộ thẻ người dùng |
| `createCard(payload)` | `POST` | `/flashcards/decks/:deckId/cards` | `CreateFlashcardPayload` |
| `updateCard(cardId, payload)` | `PATCH` | `/flashcards/cards/:cardId` | |
| `deleteCard(cardId)` | `DELETE` | `/flashcards/cards/:cardId` | |
| `getDeckStats(deckId)` | `GET` | `/flashcards/decks/:deckId/stats` | `DeckStats` (mới/đang học/đã vững) |
| `getDueSummary()` | `GET` | `/flashcards/due-summary` | `DueFlashcardSummary` cho Dashboard + chip Topbar |
| `startSession(payload)` | `POST` | `/flashcards/sessions` | `StartReviewSessionPayload`; **ưu tiên thẻ tới hạn trước, thẻ mới sau** |
| `getSession(sessionId)` | `GET` | `/flashcards/sessions/:sessionId` | Khôi phục phiên |
| `reviewCard(payload)` | `POST` | `/flashcards/reviews` | `ReviewCardPayload`; trả `ReviewCardResult` + hàng đợi còn lại |
| `undoLastReview(sessionId)` | `POST` | `/flashcards/sessions/:sessionId/undo` | Hoàn tác lần chấm gần nhất |
| `finishSession(payload)` | `POST` | `/flashcards/sessions/:sessionId/finish` | Trả tóm tắt (số thẻ, tỉ lệ nhớ đúng, thời lượng) |
| `importCsv(payload)` | `POST` | `/flashcards/decks/:deckId/import` | `ImportFlashcardsPayload` (`front;back;hint;tags`), tối đa 500 dòng |
| `exportCsv(deckId)` | `GET` | `/flashcards/decks/:deckId/export` | Trả CSV thô |
| `listAiBatches(documentId?)` | `GET` | `/flashcards/ai-batches?documentId` | Kho thẻ AI **dùng chung**, xem/duyệt **miễn phí** |
| `acceptAiCards(payload)` | `POST` | `/flashcards/ai-batches/accept` | Thêm thẻ AI vào bộ thẻ của mình (**miễn phí**) |
| `generateFromDocument(payload)` | `POST` | `/flashcards/ai-batches/generate` | ⚡ **TỐN 1 LƯỢT AI** khi tài liệu chưa có thẻ; `confirmCost: true` |
| `getPreferences()` / `updatePreferences(patch)` | `GET`/`PATCH` | `/flashcards/preferences` | `FlashcardPreferences` (`newCardsPerDay`, `maxCardsPerSession`, …) |

`ReviewCardPayload`:

```ts
interface ReviewCardPayload {
  cardId: ID;
  deckId: ID;
  rating: ReviewRating;      // 0 Quên | 1 Khó | 2 Được | 3 Dễ
  responseSeconds: number;
}
```

Quy ước SM-2 bắt buộc (khớp `src/lib/sm2.ts` + unit test):

```text
q: Quên→1, Khó→3, Được→4, Dễ→5
q < 3  ⇒ repetitions = 0, intervalDays = 1, lapses += 1, dueDate = ngày mai (UTC+7)
q ≥ 3  ⇒ repetitions 0→1 ngày, 1→6 ngày, từ 2→round(intervalDays × EF); nút "Dễ" ×1.3
EF' = EF + (0.1 − (5−q)(0.08 + (5−q)·0.02)), sàn 1.3, khởi tạo 2.5
dueDate luôn ở ranh giới ngày giờ Việt Nam (UTC+7)
```

`ReviewQueueItem.preview` trả sẵn **khoảng cách cho cả 4 nút** để UI hiển thị ngay dưới nút;
client tính lại bằng hàm thuần khi cần. Nhãn nút "Quên" luôn là `"< 1 ngày"` dù
`intervalDays = 1`, để tránh gây hiểu nhầm.

### 13.3. Trắc nghiệm & thi thử

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `listBanks(filters?)` | `GET` | `/quiz/banks?courseId&chapterId&conceptId&difficulty` | `QuestionBank[]` |
| `getBank(bankId)` | `GET` | `/quiz/banks/:bankId` | `QuestionBankDetail` (kèm tiến độ theo khái niệm) |
| `listExams(filters?)` | `GET` | `/quiz/exams?courseId` | Đề thi thử của giảng viên |
| `getExam(examId)` | `GET` | `/quiz/exams/:examId` | `MockExam` (`id = exam_<courseId>`) |
| `startSession(payload)` | `POST` | `/quiz/sessions` | `StartQuizSessionPayload` (`quizId` hoặc `bankId` + `ExamConfig`) |
| `startPractice(input)` | `POST` | `/quiz/practice` | `QuizStartPracticeInput` (môn/chương/số câu/độ khó) |
| `getSession(attemptId)` | `GET` | `/quiz/sessions/:attemptId` | Khôi phục lượt làm |
| `saveDraft(draft)` / `getDraft(attemptId)` / `clearDraft(attemptId)` | `PUT`/`GET`/`DELETE` | `/quiz/drafts/:attemptId` | Bản nháp **sống qua F5** |
| `submitAttempt(payload)` | `POST` | `/quiz/attempts/:attemptId/submit` | `SubmitQuizPayload`; chấm bằng `lib/quiz-scoring.ts` |
| `getResult(attemptId)` | `GET` | `/quiz/attempts/:attemptId/result` | `QuizResult` (không có trường `percentage`; UI tự chia `score / maxScore`) |
| `listHistory(limit?)` | `GET` | `/quiz/history?limit` | `QuizHistoryItem[]` |
| `abandonAttempt(attemptId)` | `POST` | `/quiz/attempts/:attemptId/abandon` | Bỏ lượt làm |
| `addWrongToFlashcards(attemptId, questionIds)` | `POST` | `/quiz/attempts/:attemptId/to-flashcards` | Tạo/ghi vào bộ thẻ `deck_wrong_<courseId>` (**miễn phí**) |
| `addToReviewList(questionIds)` / `removeFromReviewList(questionIds)` | `POST` | `/quiz/review-list` · `/quiz/review-list/remove` | Danh sách ôn lại cá nhân (**miễn phí**) |
| `getReviewList()` | `GET` | `/quiz/review-list` | `QuizQuestion[]` đã lưu |

- **Trộn câu hỏi/đáp án theo `seed` cố định** ⇒ mỗi lượt làm tái lập được (cùng seed ra cùng thứ tự).
- Giải thích (`explanation`) **lưu sẵn trong ngân hàng câu hỏi** — hiển thị **không** gọi AI.
- `QuizQuestion` không có `courseId`; lọc theo môn qua `quizId = bank_<courseId>`.
- Nộp bài ⇒ ghi **bằng chứng** cho mức thành thạo (13.6): `QuizTopicScore[]` theo chủ đề + `conceptId`.

### 13.4. Kiểm tra đầu vào (thích ứng, miễn phí)

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `listTests()` | `GET` | `/placement/tests` | Mỗi môn một bài; `plt_<courseId>` |
| `getTest(testId)` | `GET` | `/placement/tests/:testId` | `PlacementTest` |
| `startTest({ testId })` | `POST` | `/placement/tests/:testId/start` | **Bắt đầu hoặc làm tiếp** (bản nháp tự lưu) |
| `nextQuestion({ attemptId, answers })` | `POST` | `/placement/attempts/:attemptId/next` | `null` khi đã phủ hết chủ đề hoặc đạt số câu tối đa |
| `saveProgress({ attemptId, answers, remainingSeconds })` | `PUT` | `/placement/attempts/:attemptId/progress` | Lưu mỗi 15 giây ⇒ F5 vẫn làm tiếp được |
| `submit({ attemptId, answers, durationSeconds })` | `POST` | `/placement/attempts/:attemptId/submit` | Trả `PlacementResult` (13.4.1) |
| `getResult(testId)` / `listResults()` | `GET` | `/placement/tests/:testId/result` · `/placement/results` | Kết quả đã lưu |

**Chọn câu kế tiếp là luật thuần** (`src/lib/placement.ts`, unit test): bắt đầu ở mức
**trung bình**, đúng ⇒ **khó hơn**, sai ⇒ **dễ hơn**, luôn **bảo đảm phủ hết mọi chủ đề** của môn.
Backend nên chạy đúng thuật toán này; `remainingSeconds` do server quyết định.

#### 13.4.1. `PlacementResult`

Mức: `basic` (Cơ bản) · `intermediate` (Trung bình) · `good` (Khá) · `advanced` (Giỏi).
Trường chính: `score`, `maxScore`, `percentage`, `level`, `topicScores` (dữ liệu cho **biểu đồ
radar**), `weakTopics`/`strongTopics`, `weaknesses[].conceptIds`, `conceptScores`
(0–100 theo từng khái niệm — đầu vào cho mức thành thạo), `estimatedTotalMinutes`,
`recommendedWeeklyMinutes`.

Kết quả này được dùng lại cho **lộ trình** (`/roadmap/paths/from-placement`), **sơ đồ kiến thức**
(mức thành thạo) và **cố vấn nghề** — nên backend phải lưu nó như dữ liệu chuẩn, không chỉ trả cho UI.

### 13.5. Lộ trình cá nhân hoá (luật thuần, miễn phí)

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `listGoals()` | `GET` | `/roadmap/goals` | `RoadmapGoalDefinition[]` (Qua môn, Thực tập Web, AI/Dữ liệu, DevOps, Bảo mật, Lập trình di động, Củng cố nền tảng) |
| `listPaths()` / `getActivePath()` | `GET` | `/roadmap/paths` · `/roadmap/paths/active` | |
| `getPath(pathId)` | `GET` | `/roadmap/paths/:pathId` | `LearningPath` |
| `generate(payload)` | `POST` | `/roadmap/paths` | `GenerateRoadmapPayload` — **luật**, miễn phí |
| `regenerate(pathId)` | `POST` | `/roadmap/paths/:pathId/regenerate` | Tạo lại theo dữ liệu mới nhất (**luật**) |
| `tune(payload)` | `POST` | `/roadmap/paths/:pathId/tune` | ⚡ **TỐN 1 LƯỢT AI** (`confirmCost: true`), chỉ trả **gợi ý** |
| `applySuggestions(payload)` | `POST` | `/roadmap/paths/:pathId/apply` | Áp dụng gợi ý đã chọn (**luật**, miễn phí) |
| `reorder(payload)` | `POST` | `/roadmap/paths/:pathId/reorder` | `ReorderRoadmapPayload`; **giữ đúng thứ tự người học chọn**, trả `violations` nếu vi phạm tiên quyết |
| `toggleItem(payload)` | `PATCH` | `/roadmap/paths/:pathId/items/:itemId` | Đánh dấu hoàn thành/bỏ |
| `updateStatus(payload)` | `PATCH` | `/roadmap/paths/:pathId` | `active`/`paused`/`completed`/`archived` |
| `deletePath(pathId)` | `DELETE` | `/roadmap/paths/:pathId` | |
| `getProgress(pathId?)` | `GET` | `/roadmap/progress?pathId` | `RoadmapProgressSummary` (Dashboard + lịch mốc 6) |
| `createFromPlacement({ testId, weeklyMinutes? })` | `POST` | `/roadmap/paths/from-placement` | Nút "Tạo lộ trình từ kết quả này" |

Quy ước xếp lộ trình (`src/lib/roadmap.ts`, unit test): chọn khái niệm theo mục tiêu → **sắp theo
thứ tự tô-pô** của quan hệ tiên quyết → **bỏ/giảm** khái niệm đã vững → ước lượng giờ từng mục →
**chia theo tuần** sao cho **không vượt số giờ rảnh/tuần** → **ưu tiên điểm yếu** từ kiểm tra đầu vào.
`TuneRoadmapPayload` chỉ gửi **bản tóm tắt gọn** (không gửi toàn bộ nội dung học liệu).

### 13.6. Mức thành thạo & sơ đồ kiến thức

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `getGraph(filters?)` | `GET` | `/knowledge-graph?courseId&mastery&search&onlyGaps` | `KnowledgeGraph` **đã kèm toạ độ** (React Flow) |
| `getNodeDetail(conceptId)` | `GET` | `/knowledge-graph/nodes/:conceptId` | Mức thành thạo + bằng chứng, tài liệu/video, bộ thẻ, bài tập |
| `getGaps(targetConceptId?)` | `GET` | `/knowledge-graph/gaps?targetConceptId` | `KnowledgeGapSummary` (lỗ hổng + thứ tự vá) |
| `searchConcepts(query, limit?)` / `listConcepts(courseId?)` | `GET` | `/knowledge-graph/concepts?search&courseId&limit` | Cho Ctrl+K và bộ lọc |

- **Mức thành thạo** (`src/lib/mastery.ts`, unit test): `not-started` (Chưa học) · `learning`
  (Đang học) · `strong` (Vững) · `weak` (Yếu), suy ra từ **độ chính xác trắc nghiệm có trọng số
  thời gian gần đây**, **kết quả kiểm tra đầu vào**, **tỉ lệ nhớ đúng của flashcard** và **% tài
  liệu/video đã bao phủ**. Ngưỡng nằm trong `src/lib/constants.ts`; thiếu dữ liệu ⇒ `not-started`.
- **Lỗ hổng** (`src/lib/knowledge-gaps.ts`, unit test): duyệt ngược đồ thị tiên quyết để tìm các
  khái niệm *yếu/chưa học* đang **chặn** khái niệm đích, xếp thứ tự nên vá trước.
  **Chu trình trong dữ liệu tiên quyết là lỗi** — `assertAcyclic` phải từ chối ngay khi nạp dữ liệu.
- Bố cục đồ thị: `src/lib/graph-layout.ts` (tự viết, phân tầng theo Kahn + longest-path, thứ tự
  barycenter, tie-break xác định). Backend có thể trả `position`, hoặc client tự tính — cả hai
  đều cho cùng kết quả với cùng dữ liệu.

### 13.7. Cố vấn nghề nghiệp

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `listTracks()` | `GET` | `/career/tracks` | 9 hướng: frontend, backend, fullstack, mobile, ai-ml, data-engineer, devops, testing, security |
| `getSurveyQuestions()` | `GET` | `/career/survey/questions` | 12 câu (một lựa chọn / nhiều lựa chọn / thang điểm) |
| `getSurvey()` | `GET` | `/career/survey` | Bài khảo sát đang làm **hoặc `null`** |
| `saveSurvey(payload)` | `PUT` | `/career/survey` | Lưu tạm (`SaveCareerSurveyAnswersPayload`) — sống qua F5 |
| `submitSurvey(payload)` | `POST` | `/career/survey/submit` | Chấm bằng luật (`src/lib/career.ts`) ⇒ `{ survey, bundle }` |
| `getMatches()` | `GET` | `/career/matches` | `CareerMatchBundle` (điểm phù hợp, lí do, kỹ năng còn thiếu) |
| `getTrackDetail(trackId)` | `GET` | `/career/tracks/:trackId` | Chi tiết hướng nghề |
| `createRoadmapForTrack({ trackId, weeklyMinutes? })` | `POST` | `/career/tracks/:trackId/roadmap` | "Tạo lộ trình cho hướng này" (**luật**, miễn phí) |
| `resetSurvey()` | `DELETE` | `/career/survey` | Làm lại khảo sát |
| `getAdvisorSummary()` | `GET` | `/career/advisor-summary` | **Tóm tắt gọn** dữ liệu thật (mức thành thạo, lộ trình) để AI cố vấn chế độ nghề nghiệp đọc thay vì dữ liệu giả |

`CareerMatch.fitScore` = kết hợp điểm sở thích (khảo sát) với mức thành thạo các khái niệm **yêu cầu**
của hướng nghề. Kết quả phải hiển thị rõ là **gợi ý tham khảo**.

### 13.8. Sự kiện học tập (đầu vào cho XP ở mốc 6)

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `emit(input)` | `POST` | `/learning-events` | `EmitLearningEventInput`; **không** cộng XP ở mốc 4 |
| `list(limit?, type?)` | `GET` | `/learning-events?limit&type` | Nhật ký gần đây |
| `clear()` | `DELETE` | `/learning-events` | Dùng cho "Đặt lại dữ liệu demo" |

`LearningEventType`: `flashcard-review`, `flashcard-session-complete`, `quiz-submit`,
`placement-complete`, `roadmap-item-complete`, `roadmap-generated`, `career-survey-complete`.
Mỗi sự kiện có `processed: false` cho tới khi mốc 6 xử lý.

### 13.9. Ai tính gì (backend vs client)

| Dữ liệu | Nguồn sự thật | Client cũng tính? |
| --- | --- | --- |
| Danh sách thẻ tới hạn, khoảng cách ôn SM-2 | **Backend** (theo ngày giờ UTC+7) | Có — `lib/sm2.ts` để **xem trước** dưới 4 nút và cho chế độ mock |
| Chấm điểm & trộn câu hỏi theo `seed` | **Backend** | Có — `lib/quiz-scoring.ts` (mock + test) |
| Chọn câu kế tiếp của bài kiểm tra đầu vào | **Backend** | Có — `lib/placement.ts` |
| Xếp lộ trình / giờ mỗi tuần / thứ tự tiên quyết | **Backend** | Có — `lib/roadmap.ts` |
| Mức thành thạo & lỗ hổng kiến thức | **Backend** (đa thiết bị) | Có — `lib/mastery.ts`, `lib/knowledge-gaps.ts` |
| Điểm phù hợp nghề + lí do + kỹ năng thiếu | **Backend** | Có — `lib/career.ts` |
| Bố cục đồ thị (toạ độ nút) | Backend hoặc client | Có — `lib/graph-layout.ts` |
| Thời gian học (heartbeat) | **Backend** | Không (chỉ gửi heartbeat, xem mục 1.5) |
| XP / streak | **Mốc 6** (không tính ở mốc 4) | Không |

### 13.10. Lưu trữ ở chế độ mock (khác biệt có chủ đích)

- Bộ thẻ, thẻ, lần ôn, lượt làm bài, nháp làm bài/kiểm tra, kết quả kiểm tra đầu vào, lộ trình,
  khảo sát nghề, sự kiện học tập và tuỳ chọn ôn thẻ được lưu theo **từng tài khoản** trong
  `localStorage` khoá `alh:learning-state:{userId}` (`PersistedLearningSnapshot`).
- **Không** gộp với `alh:ai-state:{userId}` (mốc 3) để dễ đặt lại độc lập, nhưng nút
  **"Đặt lại dữ liệu demo"** trong Cài đặt xoá **cả hai** (gọi `resetLearningDemoData()` +
  `clearAllAiSnapshots()`).
- Chế độ API thật **không** dùng localStorage cho dữ liệu trên — server là nguồn sự thật duy nhất.

---

## 14. Mốc 5 — Luyện code, chấm tự động, AI giải thích lỗi & tự luận

Nguồn: `src/services/{code,essays}.service.ts`, `src/services/judge/*` ·
mock: `src/services/mock/{code,essays}.mock.ts` ·
trạng thái dùng chung: `src/services/mock/learning-store.ts` (+ `persistence.ts`) ·
dữ liệu chuẩn: `src/services/mock/data/{code-seeds-algorithms,code-seeds-dsa,code-seeds-oop-web,code-seeds-sql,essays}.ts` ·
logic thuần (có unit test): `src/lib/{judge,judge-sim,hints,explain-guard,essay-precheck}.ts` ·
types: `src/types/code.ts`, `src/types/essay.ts`.

### 14.1. Nguyên tắc bất di bất dịch (đọc trước khi hiện thực)

- **ĐÚNG/SAI của bài code do test case quyết định, KHÔNG bao giờ do AI.** AI tuyệt đối không
  tham gia vào việc chấm mã nguồn. Nếu backend muốn dùng AI để chấm thì đó là **lỗi thiết kế**.
- **AI chỉ xuất hiện ở đúng hai chỗ** trong mốc 5, và cả hai đều **trừ lượt AI thật** qua đúng
  bộ đếm quota theo ngày giờ Việt Nam (UTC+7) của mốc 2/3/4 (§12.3):
  1. `POST /code/explain-error` — "AI giải thích lỗi" (1 lượt, có `confirmCost: true`).
  2. `POST /essays/:assignmentId/ai-feedback` — "Nhận phản hồi AI theo rubric" (1 lượt, có `confirmCost: true`).
  Mọi hành động khác của mốc 5 **miễn phí**: chạy thử, nộp bài, xem lại kết quả, mở gợi ý,
  xem lời giải, tự kiểm tra tự luận (`precheck`), lưu nháp, tải tệp đính kèm.
- **Mã người học KHÔNG bao giờ chạy trên luồng chính.** JavaScript chỉ chạy trong một Web Worker
  bị giới hạn (không DOM, không mạng) và bị luồng chính `terminate()` khi quá thời gian.
- **Test ẩn và lời giải không bao giờ được trả về trước khi đủ điều kiện** (§14.6).
- **Bản build thật không dùng localStorage** cho bất kỳ dữ liệu mốc 5 nào; server là nguồn sự thật.

### 14.2. `JudgeProvider` — hai endpoint duy nhất

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `run(request)` | `POST` | `/judge/run` | Chạy thử: **không chấm điểm**, cho phép `customInput`, trả `stdout`/`stderr` |
| `submit(request)` | `POST` | `/judge/submit` | Chấm **toàn bộ** test case (công khai + ẩn), trả điểm |

```ts
interface JudgeRequest {
  problemId: ID;
  language: CodeLanguage;      // 'c' | 'cpp' | 'java' | 'python' | 'sql' | 'javascript'
  code: string;
  customInput?: string;        // chỉ dùng ở chế độ chạy thử
  mode: 'run' | 'submit';
  useSamples?: boolean;        // chạy thử bằng các test mẫu công khai
}
```

`JudgeResult` (dùng chung cho cả hai lời gọi): `status`, `passedCount/totalCount`, `score/maxScore`,
`totalMs`, `maxMemoryKb`, `compileError?`, `stdout?`/`stderr?` (chỉ ở chế độ chạy thử), `results[]`.
Tầng gọi chấm trong ứng dụng chỉ biết interface `JudgeProvider` (`kind: 'mock' | 'http'`), nên có
thể thay bằng sandbox thật mà không phải sửa giao diện.

### 14.3. Ba kiểu chấm (`judgeKind`)

| `judgeKind` | Ngôn ngữ trong bản demo | Cách chạy | Nhãn hiển thị |
| --- | --- | --- | --- |
| `worker` | JavaScript | **THẬT** trong Web Worker bị giới hạn | "Chạy thật (Worker)" |
| `sql` | SQL (SQLite) | **THẬT** bằng `sql.js` (WASM) trong trình duyệt | "Chạy thật (SQLite)" |
| `simulated` | C, C++, Java, Python | **Mô phỏng xác định** (`src/lib/judge-sim.ts`) | "Chấm mô phỏng (demo)" |

- Bản thật **phải** thay `simulated` bằng sandbox thật (Judge0/Docker hoặc tương đương). Nhãn
  "Chấm mô phỏng (demo)" + câu ghi chú ở `code.judgeKind.simulatedHint` là **bắt buộc** trong bản
  demo để tránh gây hiểu nhầm về kết quả chấm.
- **Hợp đồng viết code JavaScript**: người học viết hàm `solve(input)` trả về kết quả (chuỗi/số);
  nếu không có `solve`, mọi `console.log(...)` được coi là kết quả. Chỉ hỗ trợ code **đồng bộ**
  (trả về `Promise` ⇒ `runtime_error`). Trong Worker, `console` là bản giả có giới hạn ký tự, còn
  `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts`, `postMessage`, `self`, `window`,
  `document` đều bị che (shadow) ⇒ truy cập bị chặn.
- **SQL**: mỗi test chạy trên một `Database` **mới** từ `sqlSetup`, mỗi dòng được so dưới dạng
  `cells.join(' | ')`; `compareSqlResult()` so **đúng thứ tự dòng** (mặc định) hoặc so **đa tập**
  khi test bật `ignoreOrder`. Gom nhóm bằng `GROUP BY` mà thiếu `ORDER BY` rất dễ sai ⇒ cần nhắc
  người học thêm `ORDER BY`.

### 14.4. Kết quả chấm — trạng thái, điểm và giới hạn

Thứ tự ưu tiên trạng thái (khớp `STATUS_PRIORITY` trong `src/lib/judge.ts`, có unit test):

```text
compile_error > runtime_error > time_limit > wrong_answer > accepted
```

- `accepted` = **tất cả** test đạt (kể cả test ẩn). Trạng thái tổng của bài do `aggregateStatus()`
  lấy test **xấu nhất** ⇒ một test sai là cả bài không được "Đã đạt".
- Điểm dùng **trọng số** (`CodeTestCase.weight`, mặc định 1) qua `scoreFromResults()`:
  `maxScore = Σ(weight của tất cả test)`, `score = Σ(earnedWeight)` (test đạt = trọng số của nó,
  test sai = 0), làm tròn 2 chữ số. Test ẩn được tính điểm bình thường dù không hiển thị dữ liệu.
- **Chuẩn hoá đầu ra** (`normalizeOutput`): cắt khoảng trắng cuối dòng/cuối chuỗi, gộp `\r\n` → `\n`,
  bỏ dòng trống ở cuối ⇒ "15\n" khớp "15".
- **Ánh xạ Judge0** (`JUDGE0_STATUS_MAP`) để backend thật dùng đúng mã:
  `accepted=3`, `wrong_answer=4`, `time_limit=5`, `compile_error=6`, `runtime_error=11`,
  `memory_limit=…` (xem `src/lib/judge.ts`).
- Giới hạn dùng chung (`CODE_JUDGE`): tối đa `20 000` ký tự / `500` dòng mã nguồn,
  `4 000` ký tự đầu ra, `2 000 ms`/test và `64 MB`/test mặc định, tối đa `40` test case.

### 14.5. Bảo vệ và hàng đợi

- **Giới hạn kích thước mã**: vượt `maxCodeChars`/`maxCodeLines` ⇒ chặn ngay trên UI và ở tầng
  service (lỗi `/quá dài/`), không gửi tới tầng chấm.
- **Cooldown nộp bài**: `submitCooldownSeconds: 10` giữa hai lần **nộp** của cùng một bài;
  nút hiển thị "Chờ {seconds}s". Chạy thử (`run`) **không** bị cooldown.
- **Hàng đợi mô phỏng**: `mock` cố ý trả về thời gian/độ trễ tăng dần để UI hiển thị đúng trạng
  thái "đang chờ chấm"; backend thật sẽ trả hàng đợi thật (không cần giả lập).
- Web Worker JavaScript bị `terminate()` sau `workerTimeoutMs: 4 000` ⇒ trạng thái `time_limit`
  (đã có E2E: vòng lặp vô hạn không treo giao diện).

### 14.6. Test ẩn và lời giải (chính sách không rò rỉ)

| Dữ liệu | Trả về UI | Điều kiện |
| --- | --- | --- |
| Test công khai | `input`, `expectedOutput`, kết quả thật/sai | luôn |
| Test ẩn | **chỉ `*`** (không input, không expected, không actual) | luôn — kể cả khi đã đạt |
| Gợi ý cấp 1, 2 | nội dung Markdown | theo tầng, có xác nhận |
| Lời giải (`solutionCode`) | mã lời giải | phải mở **Gợi ý 2** **và** có ≥ `minSubmissionsForSolution` (mặc định 2) lần nộp |
| `submission.results[]` của lần chấm lại | test ẩn vẫn `*` | luôn |

`getProblem()` (chi tiết bài) **chỉ** chứa test công khai; gợi ý cấp 3 và `solutionCode` bị **loại bỏ
tại tầng mock** (`withUserState()` trong `learning-store.ts` lọc `hints` về cấp 1–2 và đặt
`solutionCode = []`). Nếu đã xem lời giải trước khi đạt, bài được đánh dấu `solutionViewed: true`
⇒ mốc 6 **không** cộng điểm thưởng (và trừ `MASTERY.weights.codeSolutionViewedPenalty = 0.5` khi
tính mức thành thạo).

### 14.7. Gợi ý theo tầng

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `unlockHint(problemId, level)` | `POST` | `/code/problems/:id/hints/:level` | Xác nhận trước khi mở; ghi `HintUsage` |
| `getSolution(problemId, language)` | `POST` | `/code/problems/:id/solution` | Kiểm tra điều kiện ở §14.6 |

Cổng mở gợi ý là **hàm thuần** `hintGateReason()` (`src/lib/hints.ts`) trả về
`'ok' | 'already-opened' | 'out-of-order' | 'needs-hint-2' | 'needs-attempts'`; kiểm tra điều kiện
riêng của lời giải **trước** điều kiện thứ tự. Mỗi lần mở gợi ý đều phải qua hộp thoại xác nhận.

### 14.8. AI giải thích lỗi (⚡ tốn 1 lượt AI)

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `explainError(payload)` | `POST` | `/code/explain-error` | `confirmCost: true`; **chỉ** dùng được khi trạng thái là `compile_error`/`runtime_error`/`wrong_answer` |

```ts
interface ExplainCodeErrorPayload {
  problemId: ID;
  language: CodeLanguage;
  code: string;
  errorOutput: string;     // thông báo lỗi (đã cắt gọn)
  testCaseIndex?: number;
  confirmCost: boolean;    // bắt buộc true, nếu thiếu ⇒ service từ chối
}
```

- **Dữ liệu gửi đi**: **chỉ** thông báo lỗi đã cắt gọn + tối đa `explainContextLines: 40` dòng mã
  quanh vị trí lỗi + ngôn ngữ + tiêu đề bài. UI hiển thị **bản xem trước chính xác** nội dung sẽ
  gửi trước khi người học bấm "Gửi và giải thích". Không gửi test ẩn, không gửi toàn bộ mã.
- **Chính sách đầu ra** (`src/lib/explain-guard.ts`, có unit test): chỉ được **chỉ ra lỗi**,
  **giải thích nguyên nhân**, **gợi ý hướng sửa** — **không** viết lại bài hoàn chỉnh. Câu trả lời
  bị cắt tối đa `explainMaxAnswerLines: 12` dòng và bị chặn nếu chứa lời giải đầy đủ.
- **Kho chung**: khoá cache = `hash(language + lỗi đã chuẩn hoá + problemId)`; lần gọi lại **đúng
  lỗi cũ** trả nhãn "Giải thích có sẵn" và **KHÔNG trừ lượt**. Hết lượt ⇒ trả `outOfQuota: true`,
  UI hiển thị đường miễn phí (gợi ý/tài liệu) thay vì lời giải thích.
- **Nhật ký**: mọi lần gọi ghi `AiUsageLog` với `route: 'code-explain'`, kèm `billed` để mốc 7
  đối soát.

### 14.9. Tự luận (⚡ 1 trong 2 chặng mới tốn lượt AI)

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `listAssignments(filters?)` | `GET` | `/essays?courseId&status` | `EssayListItem[]` |
| `getAssignment(assignmentId)` | `GET` | `/essays/:id` | `Essay` (đề bài, rubric, hạn nộp) |
| `getMySubmission(assignmentId)` | `GET` | `/essays/:id/my-submission` | `EssaySubmission \| null` |
| `listMySubmissions(assignmentId)` | `GET` | `/essays/:id/submissions` | Lịch sử nộp (tối đa `maxSubmissions`) |
| `getDraft` / `saveDraft` / `clearDraft` | `GET`/`PUT`/`DELETE` | `/essays/:id/draft` | Tự lưu (Markdown) |
| `uploadAttachment(assignmentId, file)` | `POST` | `/essays/:id/attachments` | **PDF/DOCX**, tối đa `20 MB` |
| `precheck(assignmentId, content)` | `POST` | `/essays/:id/precheck` | **MIỄN PHÍ** — tự kiểm tra bằng luật |
| `submit(payload)` | `POST` | `/essays/:id/submit` | Nộp bài — **MIỄN PHÍ** |
| `requestAiFeedback(payload)` | `POST` | `/essays/submissions/:id/ai-feedback` | ⚡ **TỐN 1 LƯỢT AI** (`confirmCost: true`) |
| `listReviewQueue()` | `GET` | `/essays/review-queue` | Giảng viên/admin |
| `grade(payload)` | `POST` | `/essays/submissions/:id/grade` | Chốt điểm chính thức |

- **Hai tầng chấm**: (1) **tự kiểm tra miễn phí** bằng `src/lib/essay-precheck.ts` (độ dài, từ khoá
  bắt buộc, số nguồn tham chiếu, các phần bắt buộc, lỗi chính tả cơ bản) — gọi được **không giới hạn**
  và **không** trừ lượt; (2) **phản hồi AI theo rubric** — mỗi tiêu chí có điểm + nhận xét + gợi ý,
  luôn gắn nhãn **"Điểm tham khảo do AI"**.
- **Điểm AI không bao giờ là điểm chính thức.** Điểm chính thức do giảng viên chốt (`grade`);
  giảng viên sửa được từng tiêu chí và **điểm chính thức được giữ nguyên** trừ khi giảng viên
  **mở lại** để chấm lại (ghi thêm bản sửa vào lịch sử, không ghi đè âm thầm). Sinh viên thấy cả
  điểm chính thức, điểm AI tham khảo và lịch sử sửa.
- Nội dung gửi cho AI bị cắt tối đa `aiContentMaxChars: 6 000` ký tự. Hết lượt ⇒ `outOfQuota: true`
  và bài vẫn được coi là đã nộp (không chặn nộp bài vì lý do quota).

### 14.9.1. Quản trị nội dung của giảng viên/admin (10 phương thức)

Mười phương thức dưới đây trước đây chỉ có trong mock; từ Mốc 8b mỗi phương thức đều có
`httpXxxService` thật. **Mọi endpoint phải kiểm tra vai trò ở server** (không tin cờ từ client).
Sinh viên gọi trực tiếp các endpoint này phải nhận `403 FORBIDDEN`.

#### A. Bài luyện code — `codeService`

| Hàm | Method | Path | Quyền | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- | --- |
| `createProblem(payload)` | `POST` | `/code/problems` | Teacher/Admin | `Partial<CodeProblemDetail>`; bắt buộc có ≥ 1 test `isHidden: true` | `CodeProblemDetail` (không kèm test ẩn/lời giải) | `400 VALIDATION`, `403 FORBIDDEN` |
| `updateProblem(problemId, payload)` | `PATCH` | `/code/problems/:id` | Teacher/Admin | `Partial<CodeProblemDetail>`; nếu gửi `testCases` phải còn ≥ 1 test ẩn | `CodeProblemDetail` | `400`, `403`, `404 NOT_FOUND` |
| `removeProblem(problemId)` | `DELETE` | `/code/problems/:id` | Teacher/Admin | — | `204 No Content` | `403`, `404` |
| `getProblemForTeacher(problemId)` | `GET` | `/code/problems/:id/teacher` | Teacher/Admin | — | `CodeProblemDetail` **kèm toàn bộ test ẩn + `solutionCode` + `solutionApproach`** | `403`, `404` |

**Quy tắc bắt buộc:** `GET /code/problems/:id` và mọi response dành cho sinh viên **chỉ** trả test
công khai, không trả `solutionCode`/`solutionApproach`/gợi ý cấp 3. Test ẩn và lời giải **CHỈ**
được trả bởi `GET /code/problems/:id/teacher` sau khi server xác nhận Teacher/Admin. Bài mới/sửa
phải giữ bất biến “có ít nhất 1 test ẩn”.

#### B. Ngân hàng câu hỏi — `quizService`

| Hàm | Method | Path | Quyền | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- | --- |
| `createQuestion(payload)` | `POST` | `/quiz/questions` | Teacher/Admin | `Partial<QuizQuestion>` (nội dung, options, đáp án đúng, giải thích, độ khó, chủ đề) | `QuizQuestion` | `400`, `403` |
| `listAiGeneratedQuestions()` | `GET` | `/quiz/questions/ai-generated` | Teacher/Admin | — | `QuizQuestion[]` đang chờ duyệt (`createdBy: 'ai'`, `approved: false`) | `403` |
| `reviewAiQuestion(questionId, approved)` | `POST` | `/quiz/questions/:id/review` | Teacher/Admin | `{ approved: boolean }` | `204 No Content`; `approved: false` nghĩa là từ chối và xoá khỏi hàng đợi | `400`, `403`, `404` |
| `removeBank(bankId)` | `DELETE` | `/quiz/banks/:id` | Teacher/Admin | — | `204 No Content` | `403`, `404`, `409 CONFLICT` nếu ngân hàng đang có lượt thi hoạt động |

**Quy tắc bắt buộc:** đáp án đúng (`isCorrect`) và `explanation` chỉ được trả cho Teacher/Admin
hoặc sau khi sinh viên nộp bài; không được đưa vào payload khởi tạo lượt làm bài của sinh viên.

#### C. Đề bài tự luận — `essaysService`

| Hàm | Method | Path | Quyền | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- | --- |
| `createAssignment(payload)` | `POST` | `/essays/assignments` | Teacher/Admin | `CreateEssayAssignmentPayload` (title, description, courseId/chapterId, `maxScore`, `maxSubmissions`, `dueDate`, giới hạn từ, rubric) | `Essay` vừa tạo (kèm rubric và hạn nộp) | `400 VALIDATION`, `403`, `404` nếu môn/chương không tồn tại |
| `updateRubric(payload)` | `PUT` | `/essays/assignments/:id/rubric` | Teacher/Admin | `{ assignmentId, criteria: RubricCriterion[] }`; tổng `weight` **bắt buộc = 100** | `Essay` với rubric mới | `400` nếu tổng trọng số ≠ 100/điểm không hợp lệ, `403`, `404` |

**Quy tắc bắt buộc:** đề bài, rubric, hạn nộp do server lưu; sinh viên chỉ thấy rubric công bố,
không thấy đáp án mẫu hay ghi chú chấm nội bộ. Mọi thay đổi rubric ghi `AuditLog`.

> **Test ẩn và lời giải:** chỉ `GET /code/problems/:id/teacher` được phép trả chúng. Các endpoint
> `POST/PATCH/DELETE /code/problems…` dành cho Teacher/Admin cũng không được echo lại test ẩn hoặc
> lời giải trong response cho client thường.

### 14.10. Tích hợp với mốc 4 và chuẩn bị cho mốc 6

- **Mức thành thạo** (`src/lib/mastery.ts`, có unit test) nhận thêm nguồn bằng chứng `code`:
  `codeSolvedRatio`, `codeAttempts`, `codeSolutionViewed`; trọng số `MASTERY.weights.codeSolved = 0.2`,
  phạt `codeSolutionViewedPenalty = 0.5` khi đã xem lời giải.
- **Lộ trình** (`roadmap.mock.ts`): khái niệm có bài luyện code thì mục luyện tập trỏ tới
  `/code/{problemId}`; khi bài được **accepted**, `completeRoadmapItemsForConcept()` tự đánh dấu
  mục lộ trình hoàn thành (hàm thuần, **miễn phí**, **không** AI).
- **Tìm kiếm Ctrl+K** trả thêm nhóm **bài luyện code** và **bài tự luận**.
- **AI cố vấn** (mốc 3) trả thêm `practiceLinks[]` (tối đa 3) trỏ tới bài luyện code liên quan;
  câu trả lời ở chế độ `code-explain` bắt buộc đi qua `guardExplanation()` của §14.8.
- **Thời gian học**: phiên luyện code và viết tự luận đi qua đúng cơ chế heartbeat (mục 1.5) với
  `activityType` `code`/`essay` để `/stats` khớp; `ROADMAP.minutesByType.code = 50`.
- **Sự kiện học tập**: vẫn phát qua `/learning-events` với `processed: false` và **không** tính XP
  ở mốc 5 — mốc 6 tiêu thụ (kể cả việc "đã xem lời giải ⇒ không cộng thưởng").

### 14.11. Lưu trữ ở chế độ mock (khác biệt có chủ đích)

- Trạng thái mốc 5 nằm trong `db` của `learning-store.ts` (bài đã làm, lịch sử nộp, nháp, gợi ý đã
  mở, trạng thái tự luận) và được lưu theo tài khoản vào `alh:learning-state:{userId}`.
- **Bài nộp tự luận là dữ liệu DÙNG CHUNG** giữa các vai trò (giảng viên phải thấy bài của sinh
  viên), nên chúng nằm ở khoá riêng `alh:learning-state:__shared`
  (`SHARED_LEARNING_STATE_KEY`). Khi chuyển vai trò, `ensureLearningHydrated()` gọi
  `applySharedSnapshot()` **sau** `applySnapshot()`. Backend thật **không** cần khái niệm này.
- Nút **"Đặt lại dữ liệu demo"** xoá cả `alh:learning-state:{userId}` lẫn bản dùng chung, kèm
  `alh:code-filters` (bộ lọc đã lưu của `/code`).

---

## 15. Checklist chuyển từ mock sang backend thật

1. Đặt `NEXT_PUBLIC_USE_MOCK=false` và `NEXT_PUBLIC_API_URL` trỏ tới backend.
2. Backend đặt cookie phiên **httpOnly** tên `alh_session` khi đăng nhập; xoá khi đăng xuất.
3. Hiện thực đúng các endpoint ở trên, trả envelope `{ success, data }` (hoặc dữ liệu thô).
4. Trả lỗi kèm `error.code` theo bảng mã lỗi để UI hiển thị đúng thông báo.
5. Bật CORS có `credentials: true` cho origin của frontend.
6. Kiểm tra lại các luồng: đăng nhập, phân quyền theo vai trò, heartbeat thời gian học,
   ghi nhận video/PDF, và chuyển đổi ngôn ngữ.
7. Kiểm tra các luồng mốc 2: thêm tài liệu (tệp/YouTube/bài viết) → trạng thái xử lý → mở
   trình xem/trình phát → ghi chú neo theo đoạn, ghi chú theo thời điểm, điểm ghi nhớ
   (`/video/{id}?t=`) → thống kê & xuất CSV → giảng viên soạn nội dung bài giảng.
8. `durationSeconds` của video phải do backend cung cấp (đúng bằng thời lượng thật của
   YouTube/tệp) vì đây là trục thời gian dùng chung cho chương, transcript, điểm ghi nhớ
   và phần trăm bao phủ.
9. Kiểm tra các luồng mốc 3 (AI cố vấn): hỏi câu có trong FAQ ⇒ nhãn `Từ FAQ`, **không** trừ lượt →
   hỏi câu dựa trên tài liệu ⇒ có trích dẫn, **trừ đúng 1 lượt** → bấm thẻ nguồn mở đúng
   `/documents/{id}?page=` hoặc `/video/{id}?t=` → hỏi câu ngoài phạm vi ⇒ `Không tìm thấy trong
   tài liệu` + 3 lựa chọn → tải lại trang vẫn thấy hội thoại.
10. Backend phải tự quyết định `billed` (không tin client): chỉ model mới trừ lượt, và lượt phải
    được trừ theo **ngày giờ Việt Nam**. Kiểm tra cả trường hợp **hết lượt** (trả về đường miễn phí
    `document-retrieval` + vẫn dùng được FAQ/cache/diễn đàn) và trường hợp câu trả lời dựa trên tài
    liệu nhưng **thiếu trích dẫn** (coi là lỗi, UI cảnh báo).
11. Các thao tác tốn lượt khác (mốc 2: "Tóm tắt chương", "Flashcard từ trang") phải dùng **cùng**
    bộ đếm quota và cùng nhãn "Tốn 1 lượt AI".
12. Cấu hình `AiConfig` (ngưỡng khớp FAQ/cache/diễn đàn, ngưỡng truy xuất tài liệu, model nhỏ/mạnh,
    giới hạn ký tự) nên do **backend** trả về để quản trị chỉnh được ở mốc 7 mà không cần phát hành lại
    giao diện.
13. Kiểm tra các luồng mốc 4:
    - Ôn flashcard: thẻ tới hạn trước → thẻ mới sau → 4 nút đánh giá có **xem trước khoảng ôn** → sau khi
      chấm, **số thẻ tới hạn giảm**; hoàn tác được; nhập/xuất CSV; F5 vẫn còn phiên.
    - Trắc nghiệm: luyện tập hiện đáp án ngay; thi thử có đồng hồ, đánh dấu, bảng câu hỏi, **tự nộp khi
      hết giờ**; nháp sống qua F5; thứ tự câu/đáp án **tái lập được** theo `seed`.
    - Kiểm tra đầu vào: chọn câu **thích ứng** (không AI), **phủ hết chủ đề**, thoát ra vẫn làm tiếp được,
      kết quả có **radar theo chủ đề** và nút tạo lộ trình.
    - Lộ trình: **không bao giờ vượt** số giờ rảnh/tuần, **không vi phạm** thứ tự tiên quyết, mục tiêu khác
      nhau cho lộ trình khác nhau; sắp xếp lại bằng tay thì cảnh báo khi vi phạm; "Tinh chỉnh bằng AI" tốn
      1 lượt và chỉ trả gợi ý.
    - Sơ đồ kiến thức: mức thành thạo suy ra từ **dữ liệu thật** (trắc nghiệm + kiểm tra đầu vào +
      flashcard + độ bao phủ); chế độ "lỗ hổng" chỉ ra khái niệm cần vá trước; **chu trình tiên quyết bị
      từ chối ngay khi nạp dữ liệu**.
    - Cố vấn nghề: chấm bằng luật, hiển thị rõ là **gợi ý tham khảo**; chế độ nghề của AI cố vấn đọc
      **`getAdvisorSummary()`** (dữ liệu thật), không dùng dữ liệu giả riêng.
14. Đảm bảo **chỉ** hai nút tốn lượt AI ở mốc 4 (`/flashcards/ai-batches/generate` khi tài liệu chưa có
    thẻ, và `/roadmap/paths/:id/tune`) và chúng dùng **cùng** bộ đếm quota theo ngày giờ Việt Nam với mốc 2/3.
    Mọi hành động khác phải miễn phí (kiểm tra `billed: false`).
15. Mọi sự kiện học tập phải được ghi qua `/learning-events` với `processed: false`; **không** tính XP ở
    mốc 4 — mốc 6 sẽ tiêu thụ để cộng XP/streak và dựng lịch.
16. Thời gian học của phiên flashcard và lượt trắc nghiệm/kiểm tra đầu vào phải đi qua **cùng** cơ chế
    heartbeat (mục 1.5) để `/stats` khớp với thời gian hiển thị trong phiên.
17. Kiểm tra các luồng mốc 5 (luyện code): mở `/code` lọc theo môn/chương/khái niệm/độ khó/ngôn ngữ/
    trạng thái → mở bài SQL ⇒ chạy **SQLite thật** → nộp sai ⇒ bảng kết quả từng test hiện trạng thái,
    **test ẩn chỉ hiện `*`** → sửa rồi nộp lại ⇒ "Đã đạt" + lịch sử **2 lần nộp** → mở Gợi ý 1 rồi
    Gợi ý 2 (mỗi lần đều có hộp thoại xác nhận) → mở lời giải chỉ khi đã đủ điều kiện →
    bài C chỉ hiện nhãn "Chấm mô phỏng (demo)".
18. Backend chấm bài **phải** là sandbox thật (Judge0/Docker hoặc tương đương) cho C/C++/Java/Python;
    **không** được dùng AI để quyết định đúng/sai. Giữ nguyên `JudgeRequest`/`JudgeResult` và ánh xạ
    trạng thái `JUDGE0_STATUS_MAP` (§14.4) để UI không phải sửa.
19. Kiểm tra "AI giải thích lỗi": chỉ bật cho `compile_error`/`runtime_error`/`wrong_answer`; hiển thị
    **bản xem trước** đúng nội dung gửi đi (lỗi đã cắt + tối đa 40 dòng mã); trừ **đúng 1 lượt**; lặp lại
    **đúng lỗi cũ** ⇒ nhãn "Giải thích có sẵn" và **không** trừ lượt; hết lượt ⇒ đường miễn phí
    (`outOfQuota: true`). Backend phải tự chặn nếu câu trả lời viết lại cả bài (chính sách §14.8).
20. Kiểm tra tự luận: nộp bài **miễn phí**, `precheck` **miễn phí** (không đổi số lượt), "Nhận phản hồi
    AI theo rubric" **tốn 1 lượt** và luôn gắn nhãn "Điểm tham khảo do AI"; giảng viên sửa điểm từng
    tiêu chí rồi **chốt điểm**; sinh viên thấy điểm chính thức; **F5 dữ liệu vẫn còn**;
    tệp đính kèm chỉ nhận `.pdf`/`.docx` và ≤ 20 MB.
21. Trạng thái mốc 5 **không** được lưu ở localStorage khi `NEXT_PUBLIC_USE_MOCK=false`; bài nộp tự luận
    là dữ liệu **dùng chung** (giảng viên thấy bài của sinh viên) nên phải do server trả về, không phụ
    thuộc tài khoản đang đăng nhập ở client. Đổi vai trò **phải** làm mới dữ liệu đã đệm
    (`queryClient.removeQueries()`) để không hiển thị dữ liệu cũ của tài khoản trước.

---

## 16. Mốc 6 — Cộng đồng & công cụ bổ trợ (forum, nhóm, đóng góp, ghi chú, lịch, tìm kiếm)

UI thuộc `/forum`, `/forum/[id]`, `/groups`, `/groups/[id]`, `/contributions`, `/notes`,
`/calendar`, `/search` và bảng lệnh **Ctrl+K** (`global-search`). Khi chuyển sang backend
thật giữ nguyên tên hàm trong `forumService`, `groupsService`, `contributionsService`,
`notesService`, `calendarService`, `searchService`. Trạng thái mốc 6 (bài hỏi, nhóm, đóng
góp, tin nhắn nhóm, ghi chú, lịch cá nhân, lịch sử tìm kiếm) **đều thuộc về người dùng**,
phải do server trả về per-user (mock lưu snapshot của từng tài khoản này).

### 16.1. Forum — `forumService`

| Hàm | Method | Endpoint | Ghi chú |
| --- | --- | --- | --- |
| `listTags()` | `GET` | `/forum/tags` | |
| `listQuestions(filters)` | `GET` | `/forum/questions?tab&courseId&tag&search&sortBy&page&pageSize` | Lọc `all/mine/unanswered` + phân trang chuẩn: `{ items, total, page, pageSize, totalPages }` |
| `similarQuestions(title, courseId?)` | `GET` | `/forum/questions/similar?title&courseId` | **Gọi TRƯỚC khi đăng** (miễn phí) để khuyến khích tìm trước |
| `getQuestion(id)` | `GET` | `/forum/questions/:id` | + `viewCount++`, `answers`, `relatedQuestions`; tuỳ `{ markRead }` |
| `createQuestion(payload)` | `POST` | `/forum/questions` | kiểm duyệt từ bị cấm, chặn spam tần suất |
| `createAnswer(questionId, payload)` | `POST` | `/forum/questions/:id/answers` | citations tuỳ chọn (documentId + pageNumber/timeSeconds) |
| `suggestAiAnswer(questionId)` | `POST` | `/forum/questions/:id/ai-suggest` | ⚡ **tốn 1 lượt AI**; đáp án gắn `isAiGenerated: true` |
| `vote(payload)` | `POST` | `/forum/vote` | `VotePayload { targetId, targetType, value }` |
| `acceptAnswer(questionId, answerId)` | `POST` | `/forum/questions/:id/accept/:answerId` | chỉ người hỏi; **không** tự-chọn bài mình; `isAiGenerated` bị cấm |

### 16.2. Groups — `groupsService`

`list`, `create`, `getDetail(id, { markRead? })`, `join`, `leave`, `sendMessage(id, content)`.
Tin nhắn bị kiểm tra từ bị cấm (`lib/moderation`) — backend phải lọc server-side; `markRead`
đánh dấu tin đã đọc khi mở trang (badge đếm chưa đọc ở danh sách).

### 16.3. Contributions — `contributionsService`

`list(filters, { onlyMine? })`, `create`, `rate(id, score)`, `approve(id, payload?)`,
`requestRevision(id, payload { note })`, `reject(id, payload { note })`.
Quy tắc bắt buộc:
- **Duyệt chỉ giảng viên/admin** (mục 1): sinh viên không thể gọi `approve/requestRevision/reject`.
- `rate` chỉ cho học liệu `approved` và **không** rate bài của chính mình.
- nộp bài chỉ với `fileUrl` **hoặc** `externalUrl`.

### 16.4. Notes — `notesService`

`list(filters)`, `create`, `update(id, patch { pinned? })`, `remove(id)`. Ghi chú **riêng
tư** per-user. Nguồn ghi chú có sẵn từ trình xem tài liệu (liên kết sâu
`/notes?open=:id`, mục 5.2); `create` cần lưu `targetType/targetId/positionLabel` đúng
vị trí PDF/video.

### 16.5. Calendar & ICS — `calendarService`

`listEvents()`, `createEvent(payload)`, `updateEvent(id, patch { completed? })`, `removeEvent(id)`, `getDeadlines()`.
- chỉ sự kiện do người dùng tạo (`createdBy: 'user'`, gồm sự kiện cá nhân và
  kế hoạch tự tạo) được **sửa/xoá/đánh dấu hoàn thành**; deadline·lịch thi của
  giảng viên chỉ đọc và cả hai đều được **xuất .ics** (`lib/ics` phía client dùng lại được).

### 16.6. Search — `searchService`

`query(text, mode: 'keyword'|'semantic')` → `GlobalSearchResponse { results, grouped, suggestions, total, tookMs, mode }`
tổng hợp: documents/videos, flashcards, code, forum, notes, groups. Lịch sử tìm kiếm
riêng theo người dùng: `history()`, `clearHistory()`.

### 16.7. ⚠️ XP cấp cho NGƯỜI KHÁC phải do SERVER sinh (yêu cầu bắt buộc g)

Hai hành vi mốc 6 cấp XP **cho người khác** dựa trên quyết định của người đang đăng nhập:

1. **Duyệt đóng góp** (`contribution-approved`, +40 XP) — XP thuộc về **NGƯỜI ĐÓNG GÓP** (một
   lần cho mỗi tài liệu; lần mở duyệt lại không cộng nữa);
2. **Chấp nhận đáp án** (`answer-accepted`) — XP thuộc **TÁC GIẢ ĐÁP ÁN**.

Backend phải **sinh sự kiện XP ở server** (ghi vào ledger/cron của người NHẬN), không cho phép
client dùng token của người duyệt tự cộng vào chính mình. Idempotency ở mock được mã hoá bằng token
`event.id`; giữ ý tưởng tương tự trên server (chỉ ghi nhận lần thực thi đầu tiên mỗi event).

> Xem §15 mục 22 để chuyển mock → backend thật: quy tắc dữ liệu per-user giữ nguyên và
> áp dụng cho forum/groups/contributions/notes/calendar/search của mốc 6.

---

## 17. Mốc 7c — Quản trị, chi phí AI và quyền riêng tư

### 17.1. Phân quyền `/admin*`

- Mọi endpoint `/admin/*` yêu cầu phiên có vai trò `admin`. Giảng viên và sinh viên gọi
  trực tiếp đều phải nhận `403 FORBIDDEN` (kể cả khi tự sửa URL trên trình duyệt).
- Mock dùng `<RequireAuth roles={['admin']}>` + kiểm tra `can(role, permission)`; backend
  thật phải kiểm tra lại ở server, không tin client.
- Hành động nhạy cảm (đổi vai trò, khóa tài khoản, reset mật khẩu, sửa cấu hình AI, mở
  danh tính người dùng AI, chạy/đánh giá RAG, xóa học phần) **bắt buộc ghi `AuditLog`**.

### 17.2. Đặt lại mật khẩu — không trả mật khẩu cho admin

`POST /admin/users/:id/reset-password` **không** trả `newPassword` và **không** hiển thị
mật khẩu tạm trong UI. Backend thật phải:

1. sinh token đặt lại dùng một lần (hoặc mật khẩu tạm) và gửi qua **kênh an toàn**:
   email/SMS/SSO của chính người dùng;
2. trả cho admin duy nhất thông báo dạng `{ "notice": "Đã gửi liên kết..." }`;
3. ghi AuditLog (không chứa token/mật khẩu), có TTL và thu hồi token sau khi dùng.

### 17.3. Chi phí/tiết kiệm AI do server tính từ nhật ký

`GET /admin/ai/cost-analytics` trả số liệu **tính server-side từ `AiUsageLog`**, không
nhận tỉ lệ thiết kế từ client. Công thức bắt buộc:

```
hypotheticalTokens  = Σ tokenGiảĐịnh(log)
hypotheticalCostUsd = (hypotheticalTokens / 1000) × giá model mạnh
actualCostUsd       = Σ costUsd thực tế (lượt miễn phí = 0)
savingsUsd          = hypotheticalCostUsd − actualCostUsd
savingsPercent      = savingsUsd / hypotheticalCostUsd
tokensSaved         = hypotheticalTokens − tokenThựcTếĐiModel
```

- `tokenGiảĐịnh(log)` = `log.totalTokens` nếu > 0; nếu là lượt miễn phí không ghi token
  thì dùng hằng số tham chiếu duy nhất (1.000 token).
- Log `origin = refused` (**vi phạm chính sách**) bị loại khỏi cả tử số và mẫu số.
- Giá chỉ nằm ở một nguồn (`AI_MOCK_PRICING` trong `src/lib/constants.ts`); backend đọc
  bảng giá cấu hình, không hard-code trong UI.
- `dailyTrends` và `cumulativeTrends` phải cùng công thức trên; `cumulativeBaselineUsd`,
  `cumulativeOptimizedUsd`, `savingsUsd` là tổng tích lũy theo ngày.
- `costByCourse`, `costByFeature`, `costByClass`, `costByCohort` trả cả chi phí cơ sở,
  chi phí tối ưu, tiết kiệm và tỉ lệ; lớp/khóa suy từ **mã sinh viên** (`23→DH12`,
  `24→DH13`, `25→DH14`, `26→DH15`), không dùng nhãn K2x/K6x.

### 17.4. Quyền riêng tư nội dung AI

- Admin **không** có endpoint đọc tin nhắn, prompt, lịch sử hội thoại hay nội dung câu hỏi.
  `adminService` chỉ trả dữ liệu tổng hợp (token, chi phí, phân luồng, số lượt bị từ chối).
- Danh sách câu hỏi bị từ chối chỉ chứa `reason: 'out_of_corpus' | 'policy_violation'`,
  mã sinh viên, học phần, thời gian — **không** chứa nội dung câu hỏi.
- Top người dùng AI mặc định ẩn danh; mở tên thật là hành động riêng, có audit.
- Backend phải lọc các trường `content`, `message`, `prompt`, `conversation` khỏi mọi
  response `/admin/*`; test đệ quy trong repo kiểm tra tất cả phương thức `adminService`.

### 17.5. Ctrl+K của giảng viên

`GET /admin/search/students?query=...` (hoặc endpoint tương đương) **không nhận**
`teacherId` từ client. Server suy phạm vi từ phiên đăng nhập:

- `admin`: tìm toàn bộ sinh viên;
- `teacher`: chỉ sinh viên thuộc các lớp được phân công;
- `student`: không được dùng tìm kiếm này (trả rỗng/`403`).

### 17.6. Cấu hình AI có hiệu lực ngay

`PUT /admin/ai/config` lưu cấu hình và router/quota phải đọc cùng nguồn:

- hạ `cacheSimilarityThreshold` → câu gần giống cache trả `origin = cache`, `billed = false`;
- tắt `features.codeExplain` → service giải thích lỗi trả lỗi "tạm tắt";
- hạ `defaultQuotaByRole.student` → `getQuotaState().dailyLimit` đổi ngay.

Mock thực hiện các test này trong `admin-7c2-requirements.test.ts`; backend thật phải có
cùng hành vi, không chỉ đổi số hiển thị.

---

## 18. Lộ trình Khóa học theo Lĩnh vực (CURRICULUM-1)

Hệ thống cung cấp danh mục 12 lĩnh vực đào tạo chuẩn CNTT (Phát triển Web, Mobile, AI/ML, Data, DevOps, An toàn thông tin, Mạng, QA, Game, IoT, Java Enterprise, Lập trình thi đấu), quy trình Onboarding thích ứng, kiểm tra đầu vào và lộ trình học tập chi tiết theo từng tuần.

### 18.1. Danh mục Lĩnh vực & Học phần

- `GET /curriculum/tracks`: Danh sách 12 lĩnh vực đào tạo kèm số tuần chuẩn, độ khó, vị trí việc làm và kết quả đầu ra.
- `GET /curriculum/tracks/{id}`: Chi tiết lĩnh vực kèm toàn bộ học phần theo thứ tự, tuần học, khái niệm và dự án cuối khóa.

### 18.2. Đăng ký & Quản lý Lộ trình

- `POST /curriculum/enrollments`: Đăng ký theo học một lĩnh vực (tối đa 2 lộ trình hoạt động cùng lúc; vượt quá trả về HTTP 409 `MAX_ACTIVE_TRACKS_EXCEEDED`).
- `POST /curriculum/enrollments/{id}/generate`: Tạo hoặc tái sinh lộ trình học chuẩn cho enrollment từ curriculum catalog, áp dụng kết quả kiểm tra đầu vào và khái niệm còn yếu, đảm bảo cấu trúc tuần: HỌC (>=60%) trước, ÔN TẬP (<=40%) sau.
- `GET /curriculum/enrollments/me`: Danh sách các lộ trình sinh viên hiện tại đã đăng ký.
- `PATCH /curriculum/enrollments/{id}`: Cập nhật số giờ học mỗi tuần hoặc chuyển trạng thái (`active`, `paused`, `archived`).

### 18.3. Kiểm tra đầu vào & Rút ngắn Lộ trình

- `GET /curriculum/placement/questions?trackId={id}`: Ngân hàng câu hỏi thích ứng theo từng học phần của lĩnh vực.
- `POST /curriculum/placement/evaluate`: Đánh giá kết quả kiểm tra, xuất dữ liệu biểu đồ Radar theo học phần và quy tắc rút ngắn:
  - Điểm học phần $\ge 80\% \rightarrow$ BỎ QUA (`skipped`), giữ 1 tuần xác nhận cuối học phần.
  - Điểm học phần $50\% - 79\% \rightarrow$ RÚT GỌN (`condensed`), giữ tối thiểu $50\%$ số tuần.
  - Điểm học phần $< 50\% \rightarrow$ HỌC ĐẦY ĐỦ (`full`).
  - Học phần nền tảng dùng chung đã hoàn thành ở lộ trình khác $\rightarrow$ BỎ QUA tự động.

### 18.4. Lộ trình Tuần & Điều hướng Học tập

- `GET /curriculum/enrollments/{id}/weeks`: Danh sách tuyến tuần học của lộ trình kèm trạng thái mở khóa và hoàn thành.
- `GET /curriculum/enrollments/{id}/weeks/{weekNumber}`: Chi tiết một tuần học gồm mục tiêu, khái niệm, tài liệu nguồn ngoài đã xác minh và 5 mục học theo đúng thứ tự:
  1. **BÀI GIẢNG** (`lecture`)
  2. **FLASHCARD** (`flashcard_deck`)
  3. **TRẮC NGHIỆM** (`quiz`)
  4. **LUYỆN CODE / LAB** (`code` hoặc `lab`)
  5. **TỰ LUẬN** (`essay` ở tuần cuối học phần)
- `POST /curriculum/items/{id}/complete`: Hoàn thành mục học có kiểm tra điều kiện phía server (quiz $\ge 60\%$, code accepted, thời lượng đọc tối thiểu).
- `GET /curriculum/me/progress`: Báo cáo tổng thể tiến độ và trạng thái có lộ trình hoạt động hay chưa.


