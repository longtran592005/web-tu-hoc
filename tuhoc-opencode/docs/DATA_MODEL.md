# Mô hình dữ liệu — AI Learning Hub

> **Mốc:** 8a.4 · **Cập nhật:** 2026-10-27  
> **Mục tiêu:** mô tả schema logic đủ để backend dựng PostgreSQL + pgvector, thay mock mà không
> phải sửa frontend. Đây là **mô hình logic**, không phải migration SQL cuối cùng.

## Quy ước

- Khóa chính: `id` kiểu `uuid` (hoặc `text` có prefix như mock, nhưng production nên dùng UUID).
- Khóa ngoại: `<entity>_id`; luôn có `ON DELETE` rõ ràng (CASCADE cho dữ liệu con, RESTRICT cho
  dữ liệu tham chiếu).
- Thời gian: `timestamptz`, lưu UTC; hiển thị/quota theo UTC+7.
- Tiền: `numeric(12,6)` cho `cost_usd`; không dùng float cho tính phí.
- JSON: `jsonb` cho snapshot/option/rubric; có index GIN khi cần truy vấn.
- Mọi bảng nghiệp vụ có `created_at`, `updated_at`; bảng log chỉ có `created_at` (bất biến).
- Xóa mềm: `deleted_at` cho User/Course/Document/Forum; log và audit không xóa.
- Vector: `vector(1536)` (embedding model mặc định); dùng khoảng cách cosine và index HNSW.

---

## 1. Sơ đồ ER tổng quát

```mermaid
erDiagram
    USER ||--o{ ENROLLMENT : "ghi danh"
    COURSE ||--o{ ENROLLMENT : "có"
    MAJOR ||--o{ USER : "thuộc"
    SEMESTER ||--o{ COURSE : "mở trong"
    USER ||--o{ TEACHER_ASSIGNMENT : "được phân công"
    COURSE ||--o{ TEACHER_ASSIGNMENT : "phân công"

    COURSE ||--o{ COURSE_CONCEPT : "gồm"
    CONCEPT ||--o{ COURSE_CONCEPT : "thuộc"
    COURSE ||--o{ DOCUMENT : "có học liệu"
    USER ||--o{ DOCUMENT : "tải lên"
    DOCUMENT ||--o{ DOCUMENT_CHUNK : "chia đoạn"
    DOCUMENT ||--o{ DOCUMENT_CONCEPT : "gắn"
    CONCEPT ||--o{ DOCUMENT_CONCEPT : "được gắn"
    USER ||--o{ VIDEO_BOOKMARK : "đánh dấu"
    DOCUMENT ||--o{ VIDEO_BOOKMARK : "tại"
    DOCUMENT ||--o{ LECTURE_NOTE : "có bài giảng"
    USER ||--o{ LECTURE_NOTE : "soạn"

    USER ||--o{ STUDY_SESSION : "học"
    DOCUMENT ||--o{ STUDY_SESSION : "trên"
    STUDY_SESSION ||--o{ STUDY_HEARTBEAT : "nhịp"
    USER ||--o{ XP_EVENT : "nhận XP"
    USER ||--o{ USER_BADGE : "đạt"
    BADGE ||--o{ USER_BADGE : "trao"
    USER ||--o{ QUEST_PROGRESS : "tiến độ"
    QUEST ||--o{ QUEST_PROGRESS : "có"
    USER ||--o{ POMODORO_SESSION : "phiên"
    USER ||--o{ SEARCH_HISTORY : "tìm"

    USER ||--o{ CONVERSATION : "hội thoại"
    COURSE ||--o{ CONVERSATION : "phạm vi"
    DOCUMENT ||--o{ CONVERSATION : "phạm vi"
    CONVERSATION ||--o{ AI_MESSAGE : "chứa"
    USER ||--o{ AI_USAGE_LOG : "phát sinh"
    CONVERSATION ||--o{ AI_USAGE_LOG : "ghi"
    COURSE ||--o{ FAQ_ENTRY : "có FAQ"
    COURSE ||--o{ SEMANTIC_CACHE : "cache"

    USER ||--o{ FLASHCARD_DECK : "sở hữu"
    COURSE ||--o{ FLASHCARD_DECK : "thuộc"
    FLASHCARD_DECK ||--o{ FLASHCARD : "chứa"
    CONCEPT ||--o{ FLASHCARD : "gắn"
    FLASHCARD ||--o{ FLASHCARD_REVIEW : "ôn"
    USER ||--o{ FLASHCARD_REVIEW : "ôn"

    COURSE ||--o{ QUESTION_BANK : "có"
    QUESTION_BANK ||--o{ QUESTION : "chứa"
    CONCEPT ||--o{ QUESTION : "gắn"
    USER ||--o{ QUIZ_ATTEMPT : "làm"
    QUESTION_BANK ||--o{ QUIZ_ATTEMPT : "từ"
    QUIZ_ATTEMPT ||--o{ QUIZ_ANSWER : "có"
    QUESTION ||--o{ QUIZ_ANSWER : "được trả lời"

    COURSE ||--o{ PLACEMENT_TEST : "có"
    PLACEMENT_TEST ||--o{ PLACEMENT_ATTEMPT : "lượt"
    USER ||--o{ PLACEMENT_ATTEMPT : "làm"
    USER ||--o{ ROADMAP_PATH : "lập"
    ROADMAP_PATH ||--o{ ROADMAP_ITEM : "gồm"
    CONCEPT ||--o{ ROADMAP_ITEM : "hướng tới"

    COURSE ||--o{ CODE_PROBLEM : "có"
    CODE_PROBLEM ||--o{ CODE_TEST_CASE : "test"
    CODE_PROBLEM ||--o{ CODE_SUBMISSION : "nộp"
    USER ||--o{ CODE_SUBMISSION : "nộp"
    USER ||--o{ CODE_HINT_USAGE : "mở gợi ý"

    COURSE ||--o{ ESSAY_ASSIGNMENT : "giao"
    USER ||--o{ ESSAY_ASSIGNMENT : "phụ trách"
    ESSAY_ASSIGNMENT ||--o{ ESSAY_SUBMISSION : "nhận"
    USER ||--o{ ESSAY_SUBMISSION : "nộp"
    ESSAY_SUBMISSION ||--o{ ESSAY_AI_FEEDBACK : "có"

    COURSE ||--o{ FORUM_THREAD : "thảo luận"
    USER ||--o{ FORUM_THREAD : "đăng"
    FORUM_THREAD ||--o{ FORUM_ANSWER : "trả lời"
    USER ||--o{ FORUM_ANSWER : "viết"
    USER ||--o{ FORUM_VOTE : "vote"

    COURSE ||--o{ GROUP : "có nhóm"
    USER ||--o{ GROUP : "tạo"
    GROUP ||--o{ GROUP_MEMBER : "thành viên"
    USER ||--o{ GROUP_MEMBER : "tham gia"
    GROUP ||--o{ GROUP_MESSAGE : "tin nhắn"
    USER ||--o{ GROUP_MESSAGE : "gửi"

    COURSE ||--o{ CONTRIBUTION : "nhận"
    USER ||--o{ CONTRIBUTION : "đóng góp"
    USER ||--o{ NOTE : "ghi chú"
    DOCUMENT ||--o{ NOTE : "trên"
    USER ||--o{ CALENDAR_EVENT : "lịch"
    USER ||--o{ NOTIFICATION : "nhận"
    USER ||--o{ AUDIT_LOG : "thao tác"
    USER ||--o{ ATTACHMENT : "sở hữu"
```

---

## 2. Thực thể, khóa chính và khóa ngoại

### 2.1. Người dùng, lớp, môn học

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `users` | `id` | `major_id → majors.id` | `student_code` unique khi có; `email` unique; `role` enum; `status` enum; `class_code`, `cohort` suy ra từ mã SV ở server |
| `majors` | `id` | — | `code` unique |
| `semesters` | `id` | — | `code` unique; một `is_current` |
| `courses` | `id` | `major_id → majors.id`, `semester_id → semesters.id` | `code` unique; `deleted_at` |
| `enrollments` | `id` | `user_id → users.id`, `course_id → courses.id` | unique(`user_id`,`course_id`) |
| `teacher_assignments` | `id` | `teacher_id → users.id`, `course_id → courses.id` | unique(`teacher_id`,`course_id`,`class_code`) |

### 2.2. Khái niệm, học liệu, bài giảng

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `concepts` | `id` | `course_id → courses.id` | `code` unique theo course |
| `course_concepts` | (`course_id`,`concept_id`) | `course_id → courses.id`, `concept_id → concepts.id` | `order_index` |
| `documents` | `id` | `course_id → courses.id`, `uploaded_by → users.id` | `kind` (pdf/video/slide/link), `visibility`, `processing_status`; `deleted_at` |
| `document_chunks` | `id` | `document_id → documents.id` | `page_number`, `start_seconds`, `end_seconds`, `content`, `embedding vector(1536)` |
| `document_concepts` | (`document_id`,`concept_id`) | `document_id → documents.id`, `concept_id → concepts.id` | — |
| `video_bookmarks` | `id` | `user_id → users.id`, `document_id → documents.id` | `time_seconds`; unique(`user_id`,`document_id`,`time_seconds`) |
| `lecture_notes` | `id` | `document_id → documents.id`, `author_id → users.id` | `content_md`, `version`, `status`, `published_at` |
| `attachments` | `id` | `owner_id → users.id` | `file_name`, `mime_type`, `size_bytes`, `storage_key` |

### 2.3. Theo dõi học tập, XP, trò chơi hoá

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `study_sessions` | `id` | `user_id → users.id`, `document_id → documents.id` | `active_seconds`, `coverage_percent`, `device_id`, `ended_at` |
| `study_heartbeats` | `id` | `session_id → study_sessions.id` | `seq`, `segment_start`, `segment_end`, `position`, `visible`, `playing`; unique(`session_id`,`seq`) |
| `xp_events` | `id` | `user_id → users.id` | `event_key` unique (idempotency); `source`, `amount`; server-only |
| `badges` | `id` | — | `code` unique |
| `user_badges` | (`user_id`,`badge_id`) | `user_id → users.id`, `badge_id → badges.id` | `awarded_at` |
| `quests` | `id` | — | `code` unique; `target`, `reward_xp`, `active` |
| `quest_progress` | (`user_id`,`quest_id`,`period_key`) | `user_id → users.id`, `quest_id → quests.id` | `progress`, `claimed_at`; unique bộ ba |
| `pomodoro_sessions` | `id` | `user_id → users.id` | `started_at`, `ended_at`, `focus_minutes`, `completed` |
| `search_history` | `id` | `user_id → users.id` | `query`, `created_at` |

### 2.4. AI cố vấn, chi phí, RAG

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `conversations` | `id` | `user_id → users.id`, `course_id → courses.id`, `document_id → documents.id` | `mode`, `scope`, `pinned`, `title` |
| `ai_messages` | `id` | `conversation_id → conversations.id` | `role`, `content`, `origin`, `citations jsonb`, `billed` |
| `ai_usage_logs` | `id` | `user_id → users.id`, `conversation_id → conversations.id`, `message_id → ai_messages.id`, `course_id → courses.id` | `feature`, `model`, `origin`, `tokens_in`, `tokens_out`, `cost_usd`, `latency_ms`; **append-only** |
| `faq_entries` | `id` | `course_id → courses.id` | `question`, `answer`, `embedding vector(1536)`, `source` |
| `semantic_cache` | `id` | `course_id → courses.id` | `question_hash` unique theo course, `answer`, `embedding vector(1536)`, `hit_count`, `last_hit_at` |
| `ai_feedback` | `id` | `message_id → ai_messages.id`, `user_id → users.id` | `rating`, `reason`, `note` |
| `escalation_tickets` | `id` | `message_id → ai_messages.id`, `assigned_teacher_id → users.id` | `status`, `answer`, `saved_to_faq` |

### 2.5. Flashcard, trắc nghiệm, placement, lộ trình

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `flashcard_decks` | `id` | `user_id → users.id`, `course_id → courses.id` | `name`, `description` |
| `flashcards` | `id` | `deck_id → flashcard_decks.id`, `concept_id → concepts.id` | `front`, `back`, `source` |
| `flashcard_reviews` | `id` | `card_id → flashcards.id`, `user_id → users.id` | `rating`, `interval_days`, `ease_factor`, `due_at` |
| `question_banks` | `id` | `course_id → courses.id` | `name`, `chapter_id` (nếu tách chương) |
| `questions` | `id` | `bank_id → question_banks.id`, `course_id → courses.id`, `concept_id → concepts.id` | `type`, `content`, `options jsonb`, `correct_answer jsonb`, `explanation`, `difficulty` |
| `quiz_attempts` | `id` | `user_id → users.id`, `bank_id → question_banks.id` | `mode`, `seed`, `score`, `status`, `started_at`, `submitted_at` |
| `quiz_answers` | `id` | `attempt_id → quiz_attempts.id`, `question_id → questions.id` | `answer jsonb`, `is_correct`, `time_spent_ms`; unique(`attempt_id`,`question_id`) |
| `placement_tests` | `id` | `course_id → courses.id` | `name`, `version` |
| `placement_attempts` | `id` | `test_id → placement_tests.id`, `user_id → users.id` | `score`, `result jsonb` |
| `roadmap_paths` | `id` | `user_id → users.id` | `goal`, `status` |
| `roadmap_items` | `id` | `path_id → roadmap_paths.id`, `concept_id → concepts.id` | `order_index`, `status`, `planned_minutes`, `completed_at` |

### 2.6. Code, tự luận

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `code_problems` | `id` | `course_id → courses.id` | `slug` unique, `description_md`, `starter_code jsonb`, `time_limit_ms`, `memory_limit_mb` |
| `code_test_cases` | `id` | `problem_id → code_problems.id` | `input`, `expected_output`, `hidden`, `order_index`; test ẩn không trả client |
| `code_submissions` | `id` | `problem_id → code_problems.id`, `user_id → users.id` | `language`, `code`, `mode`, `status`, `score`, `runtime_ms`, `memory_kb`, `judge_kind` |
| `code_hint_usages` | `id` | `user_id → users.id`, `problem_id → code_problems.id` | `level`, `created_at`; unique theo lượt mở |
| `essay_assignments` | `id` | `course_id → courses.id`, `teacher_id → users.id` | `prompt_md`, `rubric jsonb`, `due_at`, `status` |
| `essay_submissions` | `id` | `assignment_id → essay_assignments.id`, `user_id → users.id`, `graded_by → users.id` | `content_md`, `status`, `official_score`, `submitted_at` |
| `essay_ai_feedback` | `id` | `submission_id → essay_submissions.id` | `rubric_scores jsonb`, `feedback_md`, `model`; không ghi đè điểm chính thức |

### 2.7. Cộng đồng, nhóm, ghi chú, lịch, thông báo, audit

| Thực thể | Khóa chính | Khóa ngoại / ràng buộc | Ghi chú |
| --- | --- | --- | --- |
| `forum_threads` | `id` | `course_id → courses.id`, `author_id → users.id` | `title`, `content_md`, `tags jsonb`, `status`; `deleted_at` |
| `forum_answers` | `id` | `thread_id → forum_threads.id`, `author_id → users.id` | `content_md`, `is_accepted` |
| `forum_votes` | `id` | `user_id → users.id` | `target_type`, `target_id`, `value`; unique(`user_id`,`target_type`,`target_id`) |
| `groups` | `id` | `course_id → courses.id`, `owner_id → users.id` | `name`, `visibility` |
| `group_members` | (`group_id`,`user_id`) | `group_id → groups.id`, `user_id → users.id` | `role`, `joined_at` |
| `group_messages` | `id` | `group_id → groups.id`, `sender_id → users.id` | `content`, `created_at` |
| `contributions` | `id` | `author_id → users.id`, `course_id → courses.id`, `reviewer_id → users.id` | `title`, `url`, `type`, `status`, `rating` |
| `notes` | `id` | `user_id → users.id`, `document_id → documents.id`, `course_id → courses.id` | `content_md`; có thể null document/course |
| `calendar_events` | `id` | `user_id → users.id` | `title`, `type`, `starts_at`, `ends_at`, `source`, `source_id` |
| `notifications` | `id` | `user_id → users.id` | `type`, `title`, `body`, `read_at` |
| `notification_preferences` | `user_id` | `user_id → users.id` | `channels jsonb`; PK = FK |
| `audit_logs` | `id` | `actor_id → users.id` | `action`, `target_type`, `target_id`, `metadata jsonb`, `ip`; append-only |

---

## 3. Chỉ mục gợi ý

| Bảng | Chỉ mục | Mục đích |
| --- | --- | --- |
| `users` | unique(`email`), unique(`student_code`) | đăng nhập/định danh |
| `users` | (`role`,`status`) | lọc admin |
| `enrollments` | unique(`user_id`,`course_id`) | chống ghi danh trùng |
| `enrollments` | (`course_id`,`class_code`) | báo cáo lớp |
| `teacher_assignments` | (`teacher_id`,`course_id`,`class_code`) | phạm vi giảng viên |
| `documents` | (`course_id`,`processing_status`), (`uploaded_by`) | thư viện/xử lý |
| `document_chunks` | (`document_id`,`page_number`) | trích dẫn |
| `document_chunks` | HNSW(`embedding vector_cosine_ops`) | RAG |
| `study_sessions` | (`user_id`,`started_at`), (`document_id`,`started_at`) | thống kê/streak |
| `study_heartbeats` | unique(`session_id`,`seq`) | chống gửi lặp |
| `xp_events` | unique(`event_key`), (`user_id`,`created_at`) | idempotency/streak |
| `ai_usage_logs` | (`user_id`,`created_at`), (`course_id`,`created_at`), (`feature`,`created_at`) | chi phí admin |
| `ai_usage_logs` | (`origin`,`created_at`) | tỉ lệ tiết kiệm/cache |
| `ai_messages` | (`conversation_id`,`created_at`) | tải hội thoại |
| `faq_entries` | (`course_id`), HNSW(`embedding vector_cosine_ops`) | FAQ semantic |
| `semantic_cache` | unique(`course_id`,`question_hash`), HNSW(`embedding vector_cosine_ops`) | cache |
| `flashcard_reviews` | (`user_id`,`due_at`), (`card_id`,`reviewed_at`) | hàng đợi ôn |
| `quiz_attempts` | (`user_id`,`created_at`), (`bank_id`,`status`) | lịch sử/làm tiếp |
| `quiz_answers` | unique(`attempt_id`,`question_id`) | chống nộp trùng |
| `code_submissions` | (`user_id`,`problem_id`,`created_at`), (`problem_id`,`status`) | lịch sử/chấm |
| `code_test_cases` | (`problem_id`,`hidden`,`order_index`) | chấm |
| `essay_submissions` | (`assignment_id`,`user_id`), (`assignment_id`,`status`) | chấm bài |
| `forum_threads` | (`course_id`,`created_at`), GIN(`tags`) | diễn đàn |
| `forum_votes` | unique(`user_id`,`target_type`,`target_id`) | chống tự vote |
| `notifications` | (`user_id`,`read_at`,`created_at`) | chuông thông báo |
| `calendar_events` | (`user_id`,`starts_at`,`ends_at`) | lịch |
| `audit_logs` | (`actor_id`,`created_at`), (`target_type`,`target_id`) | truy vết admin |

---

## 4. Dữ liệu cần pgvector

| Bảng/cột | Kiểu | Nguồn embedding | Mục đích |
| --- | --- | --- | --- |
| `document_chunks.embedding` | `vector(1536)` | đoạn văn bản PDF/slide/bài giảng | truy xuất ngữ nghĩa, trích dẫn nguồn |
| `faq_entries.embedding` | `vector(1536)` | câu hỏi FAQ | tìm FAQ gần nghĩa trước khi gọi model |
| `semantic_cache.embedding` | `vector(1536)` | câu hỏi đã trả lời | cache ngữ nghĩa, trả miễn phí |
| `concept_embeddings.embedding` | `vector(1536)` | tên + mô tả khái niệm | gợi ý khái niệm/bài tập/roadmap (bảng phụ) |
| `forum_threads.embedding` | `vector(1536)` | tiêu đề + câu hỏi | gợi ý chủ đề diễn đàn liên quan (tuỳ chọn) |

Gợi ý vận hành:

- Dùng `vector_cosine_ops`; chuẩn hoá vector trước khi lưu.
- Index HNSW cho dữ liệu lớn; IVFFlat nếu cần build nhanh và chấp nhận recall thấp hơn.
- Luôn lọc theo `course_id` trước khi tìm vector để tránh rò rỉ nội dung giữa môn.
- Lưu `model`, `dimension`, `chunk_strategy` để tái tạo embedding khi đổi model.
- Không đưa embedding của nội dung riêng tư (hội thoại, bài nộp) vào cache dùng chung nếu chưa ẩn danh.

---

## 5. Ghi chú bảo mật & riêng tư dữ liệu

- `ai_usage_logs` không lưu prompt/nội dung hội thoại; chỉ metadata token/chi phí.
- Bảng câu hỏi bị từ chối ở `/admin/ai` là **view tổng hợp** theo `course_id` + `origin` +
  `created_at`, không join `users.student_code` và không trả `ai_messages.content`.
- `audit_logs` ghi thao tác admin; không cho sửa/xóa.
- `attachments`, `documents` phải lưu `storage_key`, không lưu blob trong DB.
- Khi xóa tài khoản: xóa/ẩn dữ liệu cá nhân (note, conversation, bookmark, review) theo chính sách;
  giữ log tổng hợp đã ẩn danh và audit theo quy định.
- Không đưa `test_cases.hidden`, `expected_output` của test ẩn, `code_problems.solution` vào bất kỳ
  response nào dành cho sinh viên trước khi đủ điều kiện.
