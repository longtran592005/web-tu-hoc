# CUR-14 B5: Kiểm toán dữ liệu Production (SAU khi nạp seed_content)

- Tổng số bảng: **120**
- Bảng `NỘI DUNG`/`THAM CHIẾU` rỗng hoặc dưới ngưỡng: **0**

| Bảng | Số dòng | Phân loại | Ngưỡng tối thiểu | Trạng thái | Nhóm |
|---|---:|---|---:|---|---|
| `admin_profiles` | 1 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `ai_cache` | 1 | SINH TỰ ĐỘNG | 0 | OK | - |
| `ai_conversations` | 1 | SINH TỰ ĐỘNG | 0 | OK | - |
| `ai_messages` | 2 | SINH TỰ ĐỘNG | 0 | OK | - |
| `ai_quota_usage` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `ai_usage_logs` | 1 | MÔ PHỎNG | 0 | OK | Dữ liệu mô phỏng |
| `alembic_version` | 1 | THAM CHIẾU | 1 | ĐẠT | Hệ thống |
| `app_settings` | 3 | THAM CHIẾU | 1 | ĐẠT | Hệ thống |
| `audit_logs` | 113 | SINH TỰ ĐỘNG | 0 | OK | - |
| `calendar_events` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `career_matches` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `career_survey_questions` | 12 | NỘI DUNG | 5 | ĐẠT | Nghề nghiệp |
| `career_surveys` | 0 | SINH TỰ ĐỘNG | 0 | OK | Nghề nghiệp |
| `career_tracks` | 9 | NỘI DUNG | 6 | ĐẠT | Nghề nghiệp |
| `chapters` | 131 | NỘI DUNG | 10 | ĐẠT | Thư viện học tập |
| `code_drafts` | 4 | SINH TỰ ĐỘNG | 0 | OK | - |
| `code_hint_usages` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `code_playground_drafts` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `code_problems` | 166 | NỘI DUNG | 166 | ĐẠT | Luyện code |
| `code_submissions` | 12 | SINH TỰ ĐỘNG | 0 | OK | - |
| `code_test_cases` | 1778 | NỘI DUNG | 300 | ĐẠT | Luyện code |
| `concept_edges` | 67 | NỘI DUNG | 30 | ĐẠT | Khái niệm & đồ thị |
| `concept_mastery` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `concepts` | 76 | NỘI DUNG | 50 | ĐẠT | Khái niệm & đồ thị |
| `contribution_ratings` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `contributions` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `courses` | 11 | THAM CHIẾU | 6 | ĐẠT | Thông tin trường/khoa |
| `curriculum_content_sources` | 0 | NỘI DUNG | 0 | ĐẠT | Học liệu |
| `curriculum_items` | 27 | NỘI DUNG | 0 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_module_prerequisites` | 25 | NỘI DUNG | 10 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_module_resources` | 43 | NỘI DUNG | 0 | ĐẠT | Học liệu |
| `curriculum_module_weeks` | 333 | NỘI DUNG | 127 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_modules` | 88 | NỘI DUNG | 77 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_track_modules` | 104 | NỘI DUNG | 77 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_tracks` | 12 | NỘI DUNG | 12 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_user_enrollments` | 1 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `curriculum_user_item_progress` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `curriculum_versions` | 1 | SINH TỰ ĐỘNG | 0 | OK | - |
| `curriculum_week_concepts` | 981 | NỘI DUNG | 50 | ĐẠT | Khái niệm & đồ thị |
| `curriculum_week_items` | 1512 | NỘI DUNG | 100 | ĐẠT | Lộ trình lĩnh vực |
| `curriculum_week_resources` | 0 | NỘI DUNG | 0 | ĐẠT | Học liệu |
| `document_concepts` | 0 | NỘI DUNG | 0 | ĐẠT | Khái niệm & đồ thị |
| `document_favorites` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `document_notes` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `document_versions` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `documents` | 30 | NỘI DUNG | 10 | ĐẠT | Thư viện học tập |
| `embeddings` | 0 | NỘI DUNG | 0 | ĐẠT | Tư vấn AI (RAG) |
| `enrollments` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `essay_ai_feedback` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `essay_assignments` | 32 | NỘI DUNG | 18 | ĐẠT | Tự luận |
| `essay_attachments` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `essay_drafts` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `essay_grade_revisions` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `essay_submissions` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `faculties` | 3 | THAM CHIẾU | 1 | ĐẠT | Thông tin trường/khoa |
| `flashcard_decks` | 333 | NỘI DUNG | 127 | ĐẠT | Flashcard |
| `flashcard_reviews` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `flashcards` | 2375 | NỘI DUNG | 1270 | ĐẠT | Flashcard |
| `forum_answers` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `forum_questions` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `forum_votes` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `learning_events` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `lecture_note_versions` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `lecture_notes` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `link_units_verified` | 81 | NỘI DUNG | 20 | ĐẠT | Học liệu |
| `login_attempts` | 87 | SINH TỰ ĐỘNG | 0 | OK | - |
| `majors` | 10 | THAM CHIẾU | 1 | ĐẠT | Thông tin trường/khoa |
| `notification_preferences` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `notifications` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `password_reset_tokens` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `personal_notes` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `placement_attempts` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `placement_results` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `placement_tests` | 12 | NỘI DUNG | 12 | ĐẠT | Kiểm tra đầu vào |
| `pomodoro_sessions` | 1 | SINH TỰ ĐỘNG | 0 | OK | - |
| `pomodoro_settings` | 2 | SINH TỰ ĐỘNG | 0 | OK | - |
| `processing_jobs` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `program_course_modules` | 52 | NỘI DUNG | 20 | ĐẠT | CTĐT ĐH Thái Bình |
| `program_courses` | 48 | NỘI DUNG | 48 | ĐẠT | CTĐT ĐH Thái Bình |
| `program_elective_groups` | 2 | NỘI DUNG | 2 | ĐẠT | CTĐT ĐH Thái Bình |
| `program_prerequisites` | 26 | NỘI DUNG | 26 | ĐẠT | CTĐT ĐH Thái Bình |
| `program_versions` | 2 | NỘI DUNG | 0 | ĐẠT | CTĐT ĐH Thái Bình |
| `programs` | 1 | NỘI DUNG | 1 | ĐẠT | CTĐT ĐH Thái Bình |
| `quiz_attempts` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `quiz_drafts` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `quiz_questions` | 1544 | NỘI DUNG | 1016 | ĐẠT | Trắc nghiệm |
| `quiz_review_items` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `rag_evaluations` | 0 | MÔ PHỎNG | 0 | OK | Dữ liệu mô phỏng |
| `rag_gold_questions` | 82 | NỘI DUNG | 10 | ĐẠT | Tư vấn AI (RAG) |
| `resource_sets` | 189 | NỘI DUNG | 20 | ĐẠT | Học liệu |
| `resource_units` | 2064 | NỘI DUNG | 50 | ĐẠT | Học liệu |
| `roadmap_goals` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `roadmap_items` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `roadmap_paths` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `search_history` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `semesters` | 3 | THAM CHIẾU | 1 | ĐẠT | Thông tin trường/khoa |
| `sessions` | 14 | SINH TỰ ĐỘNG | 0 | OK | - |
| `student_elective_choices` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `student_profiles` | 13 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `student_program_enrollments` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `study_bookmarks` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `study_group_members` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `study_group_messages` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `study_groups` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `study_heartbeats` | 51 | SINH TỰ ĐỘNG | 0 | OK | - |
| `study_sessions` | 7 | SINH TỰ ĐỘNG | 0 | OK | - |
| `sus_surveys` | 4 | MÔ PHỎNG | 0 | OK | Dữ liệu mô phỏng |
| `teacher_assignments` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `teacher_inbox_tickets` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `teacher_profiles` | 4 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `text_chunks` | 131 | NỘI DUNG | 20 | ĐẠT | Tư vấn AI (RAG) |
| `transcripts` | 0 | NỘI DUNG | 0 | ĐẠT | Thư viện học tập |
| `user_badges` | 0 | SINH TỰ ĐỘNG | 0 | OK | - |
| `user_gamification` | 2 | SINH TỰ ĐỘNG | 0 | OK | - |
| `user_module_prefs` | 0 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `user_quest_claims` | 3 | SINH TỰ ĐỘNG | 0 | OK | - |
| `users` | 18 | NGƯỜI DÙNG/DEMO | 0 | OK | - |
| `week_unit_map` | 696 | NỘI DUNG | 100 | ĐẠT | Học liệu |
| `xp_ledger` | 1 | SINH TỰ ĐỘNG | 0 | OK | - |
| `youtube_videos_verified` | 2130 | NỘI DUNG | 50 | ĐẠT | Học liệu |
