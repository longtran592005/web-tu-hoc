# CUR-15G Real-Typing 3-Role Playwright E2E Report

| Vai trò / Nhóm | Kiểm tra | Kỳ vọng | Thực tế | Kết quả |
|---|---|---|---|---|
| AUTH | Register 6-char password without email | 200/201 | HTTP 200 | PASS |
| STUDENT | Header free of mock 4750 | false | hasMock4750=false (Tìm trang, môn học, hành động… Ctrl K 25:00 0 Cấp 1 0 Còn 20/20 lượt ST SV E2E T) | PASS |
| STUDENT | New student header shows 0 XP / Cấp 1 | true | Tìm trang, môn học, hành động… Ctrl K 25:00 0 Cấp 1 0 Còn 20/20 lượt ST SV E2E Temp | PASS |
| STUDENT | Sidebar has 0 "Sắp ra mắt" | 0 | 0 | PASS |
| STUDENT | Sidebar route /vi/dashboard | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/dashboard | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/library | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/bookmarks | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/stats | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/advisor | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/flashcards | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/quiz | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/code | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/essays | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/program | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/roadmap | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/knowledge-graph | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/career | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/placement | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/achievements | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/forum | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/notes | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/tools/pomodoro | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/notifications | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/profile | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/settings | no crash | OK | PASS |
| STUDENT | Sidebar route /vi/about | no crash | OK | PASS |
| STUDENT | Ctrl+K search "Deadlock" | no crash | OK | PASS |
| STUDENT | Pomodoro route renders | 25:00 / Pomodoro | Đồng hồ Pomodoro Tập trung theo nhịp 25/5 — chu kỳ học bền  | PASS |
| STUDENT | Hidden route /vi/calendar redirects | /dashboard | http://localhost:3000/vi/dashboard | PASS |
| STUDENT | Hidden route /vi/groups redirects | /dashboard | http://localhost:3000/vi/dashboard | PASS |
| STUDENT | Hidden route /vi/contributions redirects | /dashboard | http://localhost:3000/vi/dashboard | PASS |
| STUDENT | Hidden route /vi/search redirects | /dashboard | http://localhost:3000/vi/dashboard | PASS |
| STUDENT | Open 2 roadmap items | 0 broken (>0 items) | count=2, broken=0 | PASS |
| STUDENT | Placement test completes without hang | completed | steps=6, completed=true | PASS |
| STUDENT | /achievements loads quests | no error | OK | PASS |
| STUDENT | Zero 500 responses & pageerrors | 0 / 0 | 500s=0, pageErrs=0 | PASS |
| TEACHER | Header free of mock 4750 | false | hasMock4750=false (Tìm trang, môn học, hành động… Ctrl K 25:00 Còn 20/20 lượt TN TS. Nguyễn Thị Hồn) | PASS |
| TEACHER | Teacher/Admin hides gamification XP chip | false | hasXpChip=false | PASS |
| TEACHER | Sidebar has 0 "Sắp ra mắt" | 0 | 0 | PASS |
| TEACHER | Sidebar route /vi/dashboard | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/library | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/bookmarks | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/stats | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/advisor | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/code | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/essays | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/program | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/forum | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/notes | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/notifications | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/students | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/at-risk | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/inbox | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/curriculum | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/programs | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/fields | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/library | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/questions | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/problems | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/teacher/essays | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/profile | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/settings | no crash | OK | PASS |
| TEACHER | Sidebar route /vi/about | no crash | OK | PASS |
| TEACHER | /teacher/students shows assigned students | has rows | OK (DH12/DH13 visible) | PASS |
| TEACHER | Unaccented search "tran" finds Trần Văn Long | match | MATCH | PASS |
| TEACHER | Student detail page renders | XP & Tiến độ | OK | PASS |
| TEACHER | /teacher/at-risk not 0/0 | != 0/0 | OK | PASS |
| TEACHER | Zero 500 responses & pageerrors | 0 / 0 | 500s=0, pageErrs=0 | PASS |
| ADMIN | Header free of mock 4750 | false | hasMock4750=false (Tìm trang, môn học, hành động… Ctrl K 25:00 Còn 20/20 lượt AT Admin E2E Temp) | PASS |
| ADMIN | Teacher/Admin hides gamification XP chip | false | hasXpChip=false | PASS |
| ADMIN | Sidebar has 0 "Sắp ra mắt" | 0 | 0 | PASS |
| ADMIN | Sidebar route /vi/dashboard | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/library | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/bookmarks | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/stats | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/code | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/essays | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/program | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/notifications | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/students | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/at-risk | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/inbox | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/curriculum | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/programs | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/fields | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/library | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/questions | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/problems | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/teacher/essays | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/users | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/courses | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/curriculum | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/programs | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/data-health | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/fields | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/ai | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/ai/config | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/evaluation | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/jobs | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/audit | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/admin/logs | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/profile | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/settings | no crash | OK | PASS |
| ADMIN | Sidebar route /vi/about | no crash | OK | PASS |
| ADMIN | Ctrl+K search "Deadlock" | no crash | OK | PASS |
| ADMIN | Zero 500 responses & pageerrors | 0 / 0 | 500s=0, pageErrs=0 | PASS |

Total checks: 110, Failures: 0