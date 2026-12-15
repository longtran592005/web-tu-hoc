# 6. Học liệu, Lộ trình, CTĐT ĐHTB & Điểm XP (trích xuất 2026-12-15 16:16:51 +07:00)

## 6.1 Số liệu thật từ Neon DB
- **Tracks (`curriculum_tracks`, 12 lĩnh vực)**: `AIML` (41w), `CP` (33w), `DATA` (34w), `DEVOPS` (41w), `GAME` (37w), `IOT` (35w), `MOB` (36w), `NET` (37w), `QA` (30w), `SE` (47w), `SEC` (42w), `WEB` (42w).
- **Modules (`curriculum_modules`)**: `[{"is_shared": false, "cnt": 78}, {"is_shared": true, "cnt": 10}]`.
- **Week items theo loại**: `[{"item_type": "lecture", "cnt": 454}, {"item_type": "quiz", "cnt": 327}, {"item_type": "flashcard_deck", "cnt": 327}, {"item_type": "lab", "cnt": 292}, {"item_type": "essay", "cnt": 77}, {"item_type": "code", "cnt": 35}]`.
- **Resource sets**: `[{"_error": "(sqlalchemy.dialects.postgresql.asyncpg.ProgrammingError) column \"source_type\" does not exist"}]`.
- **YouTube verified**: `[{"status": "verified", "cnt": 2068}, {"status": "ok", "cnt": 62}]`.
- **Link units verified**: `[{"_error": "(sqlalchemy.dialects.postgresql.asyncpg.ProgrammingError) column \"status\" does not exist"}]`.

## 6.3 CTĐT ĐH Thái Bình (`program_courses`: 31 trong phạm vi, 17 ngoài phạm vi)
### Học phần trong phạm vi (31)
| Mã HP | Tên học phần | Tín chỉ | HK | Loại | Liên kết module |
|---|---|---|---|---|---|
| `DHTB-M1-AI` | Nhập môn công nghệ số và ứng dụng trí tuệ nhân tạo | 3 | 1 | required | CTDT-DIGI-AI:none |
| `001603` | Toán trong kỹ thuật | 5 | 1 | required | AIML-01:partial |
| `003424` | Kỹ thuật lập trình (Python) | 4 | 2 | required | FND-09:full |
| `000321` | Mạng máy tính | 3 | 3 | required | FND-08:full |
| `001904` | Toán học rời rạc | 3 | 3 | required | FND-04:full |
| `001906` | Cấu trúc dữ liệu và giải thuật (Python) | 3 | 4 | required | FND-03:full |
| `001905` | Cơ sở dữ liệu và Hệ quản trị Cơ sở dữ liệu | 5 | 4 | required | FND-05:full |
| `003194` | Công nghệ IoT | 3 | 4 | required | IOT-01:full, IOT-02:full, IOT-03:full, IOT-04:full |
| `002177` | Kiến trúc máy tính và quản lý hệ thống máy tính | 4 | 4 | required | CTDT-ARCH:none |
| `001926` | Lập trình hướng đối tượng | 4 | 5 | required | FND-09:partial, FND-02:partial |
| `003608` | Thực tập 2 (ngành CNTT) | 3 | 5 | required | CTDT-INTERN2:none |
| `001907` | Nguyên lý hệ điều hành | 3 | 5 | required | FND-07:full |
| `002456` | Phân tích thiết kế các hệ thống thông tin | 3 | 5 | required | FND-10:partial |
| `DHTB-M4-ENG` | Tiếng Anh cho ngành CNTT | 3 | 5 | elective | CTDT-ENG:none |
| `003026` | Trí tuệ nhân tạo | 4 | 6 | required | AIML-03:partial, AIML-04:partial, AIML-05:partial |
| `001928` | Thu thập và phân tích yêu cầu | 3 | 6 | elective | FND-10:partial |
| `003420` | Thiết kế và quản trị mạng máy tính | 5 | 6 | required | NET-01:full, NET-02:full, NET-03:full |
| `003436` | Lập trình nâng cao | 5 | 6 | required | CTDT-ADVPROG:none |
| `001932` | Phát triển ứng dụng di động | 4 | 6 | elective | MOB-01:full, MOB-02:full, MOB-03:full, MOB-04:full, MOB-05:full |
| `003447` | Công nghệ phần mềm | 3 | 6 | elective | FND-10:partial, SE-03:partial |
| `001921` | Các hệ thống thương mại điện tử | 3 | 6 | elective | CTDT-ECOM:none |
| `003449` | Học máy | 5 | 7 | elective | AIML-01:full, AIML-03:full |
| `003433` | Đồ họa máy tính | 5 | 7 | elective | CTDT-GRAPHICS:none |
| `003028` | Mạng máy tính nâng cao | 3 | 7 | elective | NET-02:full |
| `001916` | Mạng không dây | 3 | 7 | elective | CTDT-WIRELESS:none |
| `003419` | Phát triển ứng dụng Web | 5 | 7 | elective | WEB-01:full, WEB-02:full, WEB-03:full, WEB-04:full, WEB-05:full |
| `003422` | Xử lý ngôn ngữ tự nhiên | 5 | 7 | elective | AIML-05:partial |
| `003033` | Khai phá dữ liệu | 4 | 7 | elective | DATA-01:full, DATA-02:full, DATA-03:full, AIML-03:partial |
| `003598` | Thực tập tốt nghiệp | 5 | 8 | graduation | CTDT-GRAD-INTERN:none |
| `003604` | Đồ án tốt nghiệp | 5 | 8 | graduation | CTDT-THESIS:none |
| `003453` | Dự án CNTT | 5 | 8 | alternative | CTDT-PROJECT:none |

### Học phần ngoài phạm vi (17)
| Mã HP | Tên học phần | Tín chỉ | Lý do |
|---|---|---|---|
| `002321` | Triết học Mác – Lênin | 3 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `000994` | Pháp luật đại cương | 3 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `000388` | Giáo dục thể chất (*) | 3 | Giáo dục thể chất (M1) ngoài phạm vi chuyên ngành CNTT |
| `002322` | Kinh tế chính trị Mác - Lênin | 2 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `002323` | Chủ nghĩa xã hội khoa học | 2 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `DHTB-M1-VH` | Văn hóa Việt Nam và Văn hóa địa phương | 3 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `DHTB-M2-CT` | Chính trị học đại cương và Hệ thống chính trị Việt Nam thời kỳ đổi mới | 5 | Kiến thức cơ sở liên ngành (M2) ngoài phạm vi chuyên ngành CNTT |
| `001701` | Tư tưởng Hồ Chí Minh | 2 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `002324` | Lịch sử Đảng Cộng sản Việt Nam | 2 | Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT |
| `DHTB-M2-QL` | Quản lý xã hội và Quản trị địa phương | 5 | Kiến thức cơ sở liên ngành (M2) ngoài phạm vi chuyên ngành CNTT |
| `003630` | Thực tập 1 | 2 | Ngoài phạm vi hiển thị (Thực tập 1 — chờ khoa xác nhận) |
| `000640` | Kỹ thuật an toàn và môi trường công nghiệp | 3 | Ngoài phạm vi chuyên ngành CNTT (Kỹ thuật an toàn và môi trường công nghiệp) |
| `003192` | AutoCad trong kỹ thuật | 4 | Ngoài phạm vi chuyên ngành CNTT (AutoCad trong kỹ thuật) |
| `000436` | Giáo dục quốc phòng - an ninh (*) | 8 | Giáo dục quốc phòng - an ninh (M1) ngoài phạm vi chuyên ngành CNTT |
| `DHTB-BT-01` | Khởi nghiệp và đổi mới sáng tạo | 3 | Học phần bổ trợ ngoài phạm vi chuyên ngành CNTT |
| `DHTB-BT-02` | Quy hoạch và phân tích thực nghiệm | 3 | Học phần bổ trợ ngoài phạm vi chuyên ngành CNTT |
| `DHTB-BT-03` | Kỹ năng quản lý và làm việc nhóm | 3 | Học phần bổ trợ ngoài phạm vi chuyên ngành CNTT |

## 6.4 Ngân hàng luyện tập
- **Quiz (`quiz_questions`)**: `[{"approved": true, "is_sample": true, "cnt": 5, "with_concept": 5}, {"approved": true, "is_sample": false, "cnt": 163, "with_concept": 163}, {"approved": false, "is_sample": false, "cnt": 1376, "with_concept": 0}]`.
- **Code problems (`code_problems`)**: `[{"status": "published", "difficulty": "easy", "language": "python", "style": "function", "cnt": 153}, {"status": "published", "difficulty": "medium", "language": "sql", "style": "legacy_stdin", "cnt": 3}, {"status": "published", "difficulty": "medium", "language": "c", "style": "legacy_stdin", "cnt": 3}, {"status": "published", "difficulty": "medium", "language": "python", "style": "function", "cnt": 3}, {"status": "published", "difficulty": "easy", "language": "sql", "style": "legacy_stdin", "cnt": 2}, {"status": "published", "difficulty": "easy", "language": "c", "style": "legacy_stdin", "cnt": 2}]`.
- **Placement tests (`placement_tests`)**: 12 bài.
- **Concepts edges**: `[{"kind": "prerequisite", "cnt": 67}]`.

## 6.5 Quy tắc điểm XP & Level (`app/services/xp.py:16-47`)
- `MATERIAL_DAILY_CAP = 100` XP/ngày, `TOTAL_DAILY_CAP = 1000` XP/ngày.
- `EVENT_XP_MAP`: `study_15m=10`, `complete_document/study-document/study-video=20`, `review_flashcard=5`, `quiz_attempt=15`, `forum_accepted_answer=15`, `code_accepted=25`, `contribution_approved=50`, `quest_completed=30`, `badge_unlocked=20`, `ai_hint=0`, `ai_conversation=0`.
- `LEVEL_TIERS`: 10 cấp (`0, 100, 250, 450, 700, 1000, 1350, 1750, 2200, 2700` XP). Streak tính theo ngày `Asia/Ho_Chi_Minh`.
