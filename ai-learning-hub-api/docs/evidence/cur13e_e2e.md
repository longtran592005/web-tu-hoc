# CUR-13e Real-Typing Playwright E2E Report

| Step | Status | Detail |
|---|---|---|
| Student Login (2599101) | PASS | Landed on http://localhost:3000/vi/onboarding |
| Onboarding CTĐT (2599101) | PASS | Redirected to http://localhost:3000/vi/program |
| /program Out-of-scope hidden | PASS | 0 out-of-scope courses visible |
| /program Đang bổ sung badge | PASS | Skeleton course shows Đang bổ sung |
| /program Unaccented search | PASS | Search "cau truc du lieu" matched 001906 |
| /program Elective validation & save | PASS | 422 alert shown: "AI Learning Hub · Nền tảng học tập cá nhân hóa cho sinh viên CNTT · Trường Đại học Thái Bình", then 2-course save succeeded |
| Navigate to FND-03 module | PASS | Navigated to http://localhost:3000/vi/roadmap/fnd/module/FND-03 |
| /knowledge-graph CTĐT tab | PASS | Semester columns, Dùng chung badge & prerequisites visible |
| /teacher/programs RBAC view | PASS | Teacher sees assigned editable courses & locked unassigned courses |
| /admin/programs Out-of-scope visible | PASS | Admin sees out-of-scope courses with excludeReason |
| /admin/programs Publish version | PASS | Published snapshot and version history rendered |
| /admin/programs Docx import preview | PASS | Parsed 48 rows with diff preview |

Screenshots saved to `docs/evidence/cur13_shots/` (12 steps, 10 PNGs).