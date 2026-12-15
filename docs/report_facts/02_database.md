# 2. Cơ sở dữ liệu PostgreSQL (trích xuất 2026-12-15 16:16:51 +07:00)

Nguồn: Neon DB (`SELECT` trên `information_schema` & `pg_indexes`), phiên bản Alembic hiện tại: **`0036`**, tổng số bảng: **`137`**.

## 2.1 Danh sách toàn bộ 137 bảng
| Bảng | Nhóm chức năng | Số cột | PK | FK | Số dòng hiện tại |
|---|---|---|---|---|---|
| `adaptive_recommendations` | Mô hình người học & Cá nhân hóa (CUR-16) | 16 | `id` | user_id→users | 5 |
| `admin_profiles` | Người dùng & Phiên | 3 | `id` | user_id→users | 1 |
| `ai_cache` | AI & Đánh giá RAG | 12 | `id` | KHÔNG CÓ | 5 |
| `ai_conversations` | AI & Đánh giá RAG | 7 | `id` | user_id→users | 4 |
| `ai_messages` | AI & Đánh giá RAG | 8 | `id` | conversation_id→ai_conversations | 14 |
| `ai_quota_usage` | AI & Đánh giá RAG | 3 | `user_id, date` | user_id→users | 1 |
| `ai_usage_logs` | AI & Đánh giá RAG | 15 | `id` | user_id→users | 8 |
| `alembic_version` | Quản trị, Cộng đồng & Nhật ký | 1 | `version_num` | KHÔNG CÓ | 1 |
| `app_settings` | Quản trị, Cộng đồng & Nhật ký | 3 | `key` | KHÔNG CÓ | 3 |
| `audit_logs` | Quản trị, Cộng đồng & Nhật ký | 11 | `id` | actor_id→users | 267 |
| `calendar_events` | Quản trị, Cộng đồng & Nhật ký | 21 | `id` | user_id→users | 0 |
| `career_matches` | Quản trị, Cộng đồng & Nhật ký | 10 | `id` | track_id→career_tracks, user_id→users | 0 |
| `career_survey_questions` | Điểm & Động lực | 6 | `id` | KHÔNG CÓ | 12 |
| `career_surveys` | Quản trị, Cộng đồng & Nhật ký | 6 | `id` | user_id→users | 0 |
| `career_tracks` | Quản trị, Cộng đồng & Nhật ký | 12 | `id` | KHÔNG CÓ | 9 |
| `chapters` | Học liệu & RAG | 6 | `id` | document_id→documents | 334 |
| `code_drafts` | Hoạt động học tập & Luyện tập | 6 | `id` | problem_id→code_problems, user_id→users | 4 |
| `code_hint_usages` | Hoạt động học tập & Luyện tập | 5 | `id` | problem_id→code_problems, user_id→users | 0 |
| `code_playground_drafts` | Hoạt động học tập & Luyện tập | 6 | `id` | user_id→users | 0 |
| `code_problems` | Hoạt động học tập & Luyện tập | 38 | `id` | author_id→users, created_by→users | 166 |
| `code_submissions` | Hoạt động học tập & Luyện tập | 22 | `id` | problem_id→code_problems, user_id→users | 12 |
| `code_test_cases` | Hoạt động học tập & Luyện tập | 18 | `id` | problem_id→code_problems | 1778 |
| `concept_edges` | Quản trị, Cộng đồng & Nhật ký | 7 | `id` | source_concept_id→concepts, target_concept_id→concepts | 67 |
| `concept_mastery` | Mô hình người học & Cá nhân hóa (CUR-16) | 15 | `id` | concept_id→concepts, user_id→users | 0 |
| `concepts` | Quản trị, Cộng đồng & Nhật ký | 7 | `id` | course_id→courses | 76 |
| `contribution_ratings` | Quản trị, Cộng đồng & Nhật ký | 5 | `id` | contribution_id→contributions, user_id→users | 0 |
| `contributions` | Quản trị, Cộng đồng & Nhật ký | 19 | `id` | contributor_id→users, reviewer_id→users | 0 |
| `courses` | CTĐT & Khóa học | 15 | `id` | major_id→majors, semester_id→semesters | 11 |
| `curriculum_content_sources` | Lĩnh vực & Lộ trình | 14 | `id` | item_id→curriculum_week_items | 0 |
| `curriculum_items` | Lĩnh vực & Lộ trình | 16 | `id` | created_by→users | 1116 |
| `curriculum_module_prerequisites` | Lĩnh vực & Lộ trình | 5 | `id` | from_module_id→curriculum_modules, to_module_id→curriculum_modules | 25 |
| `curriculum_module_resources` | Lĩnh vực & Lộ trình | 12 | `id` | module_id→curriculum_modules | 43 |
| `curriculum_module_weeks` | Lĩnh vực & Lộ trình | 7 | `id` | module_id→curriculum_modules | 333 |
| `curriculum_modules` | Lĩnh vực & Lộ trình | 9 | `id` | KHÔNG CÓ | 88 |
| `curriculum_track_modules` | Lĩnh vực & Lộ trình | 8 | `id` | module_id→curriculum_modules, track_id→curriculum_tracks | 104 |
| `curriculum_tracks` | Lĩnh vực & Lộ trình | 17 | `id` | KHÔNG CÓ | 12 |
| `curriculum_user_enrollments` | Người dùng & Phiên | 13 | `id` | track_id→curriculum_tracks, user_id→users | 3 |
| `curriculum_user_item_progress` | Người dùng & Phiên | 11 | `id` | enrollment_id→curriculum_user_enrollments, item_id→curriculum_week_items, user_id→users | 0 |
| `curriculum_versions` | Lĩnh vực & Lộ trình | 8 | `id` | published_by→users | 32 |
| `curriculum_week_concepts` | Lĩnh vực & Lộ trình | 4 | `id` | week_id→curriculum_module_weeks | 981 |
| `curriculum_week_items` | Lĩnh vực & Lộ trình | 10 | `id` | week_id→curriculum_module_weeks | 1512 |
| `curriculum_week_resources` | Lĩnh vực & Lộ trình | 8 | `id` | resource_id→curriculum_module_resources, week_id→curriculum_module_weeks | 0 |
| `document_concepts` | Học liệu & RAG | 3 | `document_id, concept_id` | concept_id→concepts, document_id→documents | 0 |
| `document_favorites` | Học liệu & RAG | 3 | `user_id, document_id` | document_id→documents, user_id→users | 0 |
| `document_notes` | Học liệu & RAG | 11 | `id` | document_id→documents, user_id→users | 0 |
| `document_versions` | Học liệu & RAG | 10 | `id` | created_by→users, document_id→documents | 0 |
| `documents` | Học liệu & RAG | 33 | `id` | course_id→courses, semester_id→semesters, uploaded_by→users | 532 |
| `embeddings` | Học liệu & RAG | 4 | `id` | KHÔNG CÓ | 0 |
| `enrollments` | CTĐT & Khóa học | 11 | `id` | course_id→courses, user_id→users | 0 |
| `essay_ai_feedback` | AI & Đánh giá RAG | 12 | `id` | submission_id→essay_submissions | 0 |
| `essay_assignments` | Hoạt động học tập & Luyện tập | 21 | `id` | created_by→users | 32 |
| `essay_attachments` | Hoạt động học tập & Luyện tập | 11 | `id` | assignment_id→essay_assignments, submission_id→essay_submissions, user_id→users | 0 |
| `essay_drafts` | Hoạt động học tập & Luyện tập | 6 | `id` | assignment_id→essay_assignments, user_id→users | 0 |
| `essay_grade_revisions` | Hoạt động học tập & Luyện tập | 8 | `id` | by_user_id→users, submission_id→essay_submissions | 0 |
| `essay_submissions` | Hoạt động học tập & Luyện tập | 17 | `id` | assignment_id→essay_assignments, user_id→users | 0 |
| `eval_test_snapshots` | Mô hình người học & Cá nhân hóa (CUR-16) | 7 | `id` | user_id→users | 0 |
| `experiment_assignments` | Mô hình người học & Cá nhân hóa (CUR-16) | 6 | `id` | user_id→users | 0 |
| `faculties` | Quản trị, Cộng đồng & Nhật ký | 7 | `id` | KHÔNG CÓ | 3 |
| `field_versions` | Lĩnh vực & Lộ trình | 8 | `id` | created_by→users, track_id→curriculum_tracks | 3 |
| `flashcard_decks` | Hoạt động học tập & Luyện tập | 12 | `id` | course_id→courses, source_document_id→documents, user_id→users | 333 |
| `flashcard_reviews` | Hoạt động học tập & Luyện tập | 8 | `id` | card_id→flashcards, deck_id→flashcard_decks, user_id→users | 10 |
| `flashcards` | Hoạt động học tập & Luyện tập | 18 | `id` | deck_id→flashcard_decks, user_id→users | 2375 |
| `forum_answers` | Quản trị, Cộng đồng & Nhật ký | 11 | `id` | question_id→forum_questions, user_id→users | 0 |
| `forum_questions` | Điểm & Động lực | 12 | `id` | course_id→courses, user_id→users | 4 |
| `forum_votes` | Quản trị, Cộng đồng & Nhật ký | 7 | `id` | user_id→users | 0 |
| `generated_variant_items` | Mô hình người học & Cá nhân hóa (CUR-16) | 10 | `id` | user_id→users | 1 |
| `item_irt_params` | Mô hình người học & Cá nhân hóa (CUR-16) | 8 | `item_type, item_id` | KHÔNG CÓ | 0 |
| `learner_behavior_profiles` | Người dùng & Phiên | 9 | `user_id` | user_id→users | 2 |
| `learner_concept_history` | Mô hình người học & Cá nhân hóa (CUR-16) | 13 | `id` | concept_id→concepts, user_id→users | 0 |
| `learner_concept_states` | Mô hình người học & Cá nhân hóa (CUR-16) | 17 | `id` | concept_id→concepts, user_id→users | 0 |
| `learner_error_patterns` | Mô hình người học & Cá nhân hóa (CUR-16) | 10 | `id` | user_id→users | 0 |
| `learner_goals` | Mô hình người học & Cá nhân hóa (CUR-16) | 13 | `id` | user_id→users | 1 |
| `learning_events` | Hoạt động học tập & Luyện tập | 10 | `id` | user_id→users | 2 |
| `lecture_note_versions` | Quản trị, Cộng đồng & Nhật ký | 9 | `id` | created_by→users, lecture_note_id→lecture_notes | 0 |
| `lecture_notes` | Quản trị, Cộng đồng & Nhật ký | 11 | `id` | author_id→users, document_id→documents | 0 |
| `link_units_verified` | Học liệu & RAG | 7 | `id` | KHÔNG CÓ | 81 |
| `login_attempts` | Người dùng & Phiên | 8 | `id` | user_id→users | 203 |
| `majors` | CTĐT & Khóa học | 7 | `id` | faculty_id→faculties | 10 |
| `notification_preferences` | Quản trị, Cộng đồng & Nhật ký | 7 | `user_id` | user_id→users | 0 |
| `notifications` | Quản trị, Cộng đồng & Nhật ký | 12 | `id` | user_id→users | 0 |
| `onboarding_settings` | Lĩnh vực & Lộ trình | 6 | `id` | KHÔNG CÓ | 1 |
| `password_reset_tokens` | Người dùng & Phiên | 6 | `id` | user_id→users | 0 |
| `personal_notes` | Quản trị, Cộng đồng & Nhật ký | 19 | `id` | user_id→users | 0 |
| `placement_attempts` | Hoạt động học tập & Luyện tập | 10 | `id` | test_id→placement_tests, user_id→users | 3 |
| `placement_results` | Hoạt động học tập & Luyện tập | 16 | `id` | test_id→placement_tests, user_id→users | 2 |
| `placement_tests` | Hoạt động học tập & Luyện tập | 8 | `id` | course_id→courses | 12 |
| `pomodoro_sessions` | Người dùng & Phiên | 13 | `id` | user_id→users | 1 |
| `pomodoro_settings` | Hoạt động học tập & Luyện tập | 9 | `user_id` | user_id→users | 5 |
| `processing_jobs` | Quản trị, Cộng đồng & Nhật ký | 12 | `id` | document_id→documents | 0 |
| `program_course_modules` | CTĐT & Khóa học | 5 | `id` | course_id→program_courses | 52 |
| `program_courses` | CTĐT & Khóa học | 18 | `id` | elective_group_id→program_elective_groups, program_id→programs | 48 |
| `program_elective_groups` | CTĐT & Khóa học | 8 | `id` | program_id→programs | 2 |
| `program_prerequisites` | CTĐT & Khóa học | 4 | `id` | course_id→program_courses, requires_course_id→program_courses | 26 |
| `program_versions` | CTĐT & Khóa học | 7 | `id` | created_by→users, program_id→programs | 2 |
| `programs` | CTĐT & Khóa học | 12 | `id` | KHÔNG CÓ | 1 |
| `question_misconceptions` | Mô hình người học & Cá nhân hóa (CUR-16) | 7 | `id` | question_id→quiz_questions | 0 |
| `quiz_attempts` | Hoạt động học tập & Luyện tập | 16 | `id` | user_id→users | 2 |
| `quiz_drafts` | Hoạt động học tập & Luyện tập | 7 | `attempt_id` | user_id→users | 2 |
| `quiz_questions` | Điểm & Động lực | 21 | `id` | course_id→courses | 1544 |
| `quiz_review_items` | Hoạt động học tập & Luyện tập | 3 | `user_id, question_id` | question_id→quiz_questions, user_id→users | 0 |
| `rag_evaluations` | AI & Đánh giá RAG | 18 | `id` | created_by→users | 0 |
| `rag_gold_questions` | Điểm & Động lực | 12 | `id` | KHÔNG CÓ | 82 |
| `resource_effectiveness_stats` | Học liệu & RAG | 8 | `resource_set_id` | KHÔNG CÓ | 0 |
| `resource_sets` | Học liệu & RAG | 21 | `id` | module_id→curriculum_modules | 189 |
| `resource_units` | Học liệu & RAG | 10 | `id` | set_id→resource_sets | 2064 |
| `roadmap_adaptations` | Mô hình người học & Cá nhân hóa (CUR-16) | 10 | `id` | user_id→users | 0 |
| `roadmap_goals` | Quản trị, Cộng đồng & Nhật ký | 8 | `id` | KHÔNG CÓ | 0 |
| `roadmap_items` | Quản trị, Cộng đồng & Nhật ký | 21 | `id` | concept_id→concepts, path_id→roadmap_paths | 0 |
| `roadmap_paths` | Quản trị, Cộng đồng & Nhật ký | 17 | `id` | user_id→users | 0 |
| `search_history` | Quản trị, Cộng đồng & Nhật ký | 5 | `id` | user_id→users | 22 |
| `semesters` | CTĐT & Khóa học | 6 | `id` | KHÔNG CÓ | 3 |
| `sessions` | Người dùng & Phiên | 9 | `id` | user_id→users | 56 |
| `student_elective_choices` | Quản trị, Cộng đồng & Nhật ký | 5 | `id` | course_id→program_courses, group_id→program_elective_groups, user_id→users | 12 |
| `student_path_overrides` | Lĩnh vực & Lộ trình | 8 | `id` | actor_id→users, track_id→curriculum_tracks, user_id→users | 0 |
| `student_profiles` | Người dùng & Phiên | 8 | `id` | user_id→users | 15 |
| `student_program_enrollments` | CTĐT & Khóa học | 10 | `id` | program_id→programs, user_id→users | 3 |
| `study_bookmarks` | Hoạt động học tập & Luyện tập | 7 | `id` | user_id→users | 0 |
| `study_group_members` | Hoạt động học tập & Luyện tập | 6 | `id` | group_id→study_groups, user_id→users | 0 |
| `study_group_messages` | Hoạt động học tập & Luyện tập | 6 | `id` | author_id→users, group_id→study_groups | 0 |
| `study_groups` | Hoạt động học tập & Luyện tập | 18 | `id` | leader_id→users | 0 |
| `study_heartbeats` | Hoạt động học tập & Luyện tập | 9 | `id` | session_id→study_sessions, user_id→users | 80 |
| `study_sessions` | Người dùng & Phiên | 15 | `id` | user_id→users | 22 |
| `sus_surveys` | Quản trị, Cộng đồng & Nhật ký | 19 | `id` | KHÔNG CÓ | 4 |
| `teacher_assignments` | CTĐT & Khóa học | 6 | `id` | course_id→courses, teacher_id→users | 0 |
| `teacher_inbox_tickets` | Quản trị, Cộng đồng & Nhật ký | 11 | `id` | answerer_id→users, assigned_teacher_id→users, user_id→users | 0 |
| `teacher_profiles` | Người dùng & Phiên | 5 | `id` | user_id→users | 4 |
| `text_chunks` | Học liệu & RAG | 10 | `id` | document_id→documents | 1121 |
| `transcripts` | Học liệu & RAG | 6 | `id` | document_id→documents | 0 |
| `user_badges` | Người dùng & Phiên | 4 | `id` | user_id→users | 0 |
| `user_gamification` | Người dùng & Phiên | 9 | `user_id` | user_id→users | 5 |
| `user_module_prefs` | Người dùng & Phiên | 6 | `id` | enrollment_id→curriculum_user_enrollments, module_id→curriculum_modules, textbook_set_id→resource_sets, video_set_id→resource_sets | 0 |
| `user_quest_claims` | Người dùng & Phiên | 7 | `id` | user_id→users | 7 |
| `users` | Người dùng & Phiên | 18 | `id` | KHÔNG CÓ | 20 |
| `week_unit_map` | Quản trị, Cộng đồng & Nhật ký | 12 | `id` | set_id→resource_sets, unit_id→resource_units, week_id→curriculum_module_weeks | 696 |
| `weekly_reflections` | Mô hình người học & Cá nhân hóa (CUR-16) | 6 | `id` | user_id→users | 0 |
| `xp_ledger` | Điểm & Động lực | 8 | `id` | user_id→users | 15 |
| `youtube_videos_verified` | Học liệu & RAG | 10 | `id` | KHÔNG CÓ | 2130 |

## 2.2 Sơ đồ ERD
- [erd_personalization.mmd](../report_figures/erd_personalization.mmd) (nhóm Mô hình người học & Cá nhân hóa CUR-16).

## 2.3 Chi tiết các bảng trọng yếu (gồm bảng CUR-16 thêm mới)
Các bảng do gói cá nhân hóa CUR-16 thêm mới (`0033`–`0036`): `learner_concept_states`, `learner_concept_history`, `learner_behavior_profiles`, `learner_goals`, `adaptive_recommendations`, `roadmap_adaptations`, `resource_effectiveness_stats`, `item_irt_params`, `question_misconceptions`, `learner_error_patterns`, `generated_variant_items`, `weekly_reflections`, `experiment_assignments`, `eval_test_snapshots`.

### `users` (20 dòng, 18 cột)
- **PK**: `['id']` · **Indexes**: `ix_users_fullname_trgm`, `users_email_key`, `users_pkey`, `users_student_code_key`
  - `id` (`uuid`, nullable=NO, default=None)
  - `student_code` (`character varying`, nullable=NO, default=None)
  - `email` (`character varying`, nullable=NO, default=None)
  - `full_name` (`character varying`, nullable=NO, default=None)
  - `phone` (`character varying`, nullable=YES, default=None)
  - `role` (`character varying`, nullable=NO, default=None)
  - `status` (`character varying`, nullable=NO, default=None)
  - `password` (`character varying`, nullable=YES, default=None)
  - `avatar_url` (`character varying`, nullable=YES, default=None)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `last_active_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `bio` (`text`, nullable=YES, default=None)
  - `learning_goal` (`character varying`, nullable=YES, default=None)
  - `career_interest` (`character varying`, nullable=YES, default=None)
  - `daily_study_target_minutes` (`integer`, nullable=YES, default=None)
  - `weekly_study_target_minutes` (`integer`, nullable=YES, default=None)
  - `preferred_learning_style` (`character varying`, nullable=YES, default=None)
  - `deleted_at` (`timestamp with time zone`, nullable=YES, default=None)

### `programs` (1 dòng, 12 cột)
- **PK**: `['id']` · **Indexes**: `ix_programs_code`, `programs_code_key`, `programs_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `code` (`character varying`, nullable=NO, default=None)
  - `name_vi` (`character varying`, nullable=NO, default=None)
  - `name_en` (`character varying`, nullable=YES, default=None)
  - `institution` (`character varying`, nullable=NO, default=None)
  - `major` (`character varying`, nullable=NO, default=None)
  - `version` (`integer`, nullable=NO, default=1)
  - `applies_to_cohorts` (`json`, nullable=NO, default='[]'::json)
  - `status` (`character varying`, nullable=NO, default='published'::character varying)
  - `source_note` (`text`, nullable=YES, default=None)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())

### `program_courses` (48 dòng, 18 cột)
- **PK**: `['id']` · **Indexes**: `ix_program_courses_course_code`, `ix_program_courses_program_id`, `program_courses_pkey`, `uq_program_course_code`
  - `id` (`uuid`, nullable=NO, default=None)
  - `program_id` (`uuid`, nullable=NO, default=None)
  - `course_code` (`character varying`, nullable=NO, default=None)
  - `name_vi` (`character varying`, nullable=NO, default=None)
  - `name_en` (`character varying`, nullable=YES, default=None)
  - `credits_total` (`integer`, nullable=NO, default=None)
  - `credits_theory` (`integer`, nullable=NO, default=0)
  - `credits_practice` (`integer`, nullable=NO, default=0)
  - `credits_self` (`integer`, nullable=NO, default=0)
  - `block` (`character varying`, nullable=NO, default=None)
  - `requirement` (`character varying`, nullable=NO, default='required'::character varying)
  - `elective_group_id` (`uuid`, nullable=YES, default=None)
  - `semester_suggested` (`integer`, nullable=YES, default=None)
  - `is_in_scope` (`boolean`, nullable=NO, default=true)
  - `is_optional_scope` (`boolean`, nullable=NO, default=false)
  - `exclude_reason` (`text`, nullable=YES, default=None)
  - `ord` (`integer`, nullable=NO, default=0)
  - `source_note` (`text`, nullable=YES, default=None)

### `curriculum_modules` (88 dòng, 9 cột)
- **PK**: `['id']` · **Indexes**: `curriculum_modules_code_key`, `curriculum_modules_pkey`, `ix_curriculum_modules_code`
  - `id` (`character varying`, nullable=NO, default=None)
  - `code` (`character varying`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `description` (`text`, nullable=NO, default=''::text)
  - `is_shared` (`boolean`, nullable=NO, default=false)
  - `total_weeks` (`integer`, nullable=NO, default=None)
  - `is_sample` (`boolean`, nullable=NO, default=true)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())

### `curriculum_module_weeks` (333 dòng, 7 cột)
- **PK**: `['id']` · **Indexes**: `curriculum_module_weeks_pkey`, `ix_curriculum_module_weeks_module_id`
  - `id` (`uuid`, nullable=NO, default=None)
  - `module_id` (`character varying`, nullable=NO, default=None)
  - `week_no` (`integer`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `objectives` (`jsonb`, nullable=NO, default='[]'::jsonb)
  - `estimated_hours` (`integer`, nullable=NO, default=8)
  - `is_sample` (`boolean`, nullable=NO, default=true)

### `curriculum_week_items` (1512 dòng, 10 cột)
- **PK**: `['id']` · **Indexes**: `curriculum_week_items_pkey`, `ix_curriculum_week_items_week_id`
  - `id` (`uuid`, nullable=NO, default=None)
  - `week_id` (`uuid`, nullable=NO, default=None)
  - `order_index` (`integer`, nullable=NO, default=None)
  - `item_type` (`character varying`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `description` (`text`, nullable=NO, default=''::text)
  - `ref_type` (`character varying`, nullable=NO, default=''::character varying)
  - `ref_id` (`character varying`, nullable=NO, default=''::character varying)
  - `payload` (`jsonb`, nullable=NO, default='{}'::jsonb)
  - `is_sample` (`boolean`, nullable=NO, default=true)

### `resource_sets` (189 dòng, 21 cột)
- **PK**: `['id']` · **Indexes**: `ix_resource_sets_module_id`, `resource_sets_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `module_id` (`character varying`, nullable=NO, default=None)
  - `kind` (`character varying`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `creator` (`character varying`, nullable=NO, default=None)
  - `publisher` (`character varying`, nullable=YES, default=None)
  - `url` (`character varying`, nullable=YES, default=None)
  - `language` (`character varying`, nullable=NO, default='vi'::character varying)
  - `level` (`character varying`, nullable=NO, default='beginner'::character varying)
  - `license` (`character varying`, nullable=YES, default=None)
  - `edition_year` (`character varying`, nullable=YES, default=None)
  - `is_default` (`boolean`, nullable=NO, default=false)
  - `num_units` (`integer`, nullable=NO, default=0)
  - `total_duration_seconds` (`integer`, nullable=NO, default=0)
  - `embeddable_ratio` (`double precision`, nullable=NO, default='1'::double precision)
  - `verified_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `http_status` (`integer`, nullable=NO, default=200)
  - `quality_note` (`text`, nullable=YES, default=None)
  - `weeks_covered` (`jsonb`, nullable=NO, default='[]'::jsonb)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())

### `resource_units` (2064 dòng, 10 cột)
- **PK**: `['id']` · **Indexes**: `ix_resource_units_set_id`, `resource_units_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `set_id` (`uuid`, nullable=NO, default=None)
  - `ord` (`integer`, nullable=NO, default=None)
  - `kind` (`character varying`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `locator` (`character varying`, nullable=NO, default=None)
  - `duration_seconds` (`integer`, nullable=NO, default=0)
  - `verified` (`boolean`, nullable=NO, default=true)
  - `embeddable` (`boolean`, nullable=NO, default=true)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())

### `youtube_videos_verified` (2130 dòng, 10 cột)
- **PK**: `['id']` · **Indexes**: `youtube_videos_verified_pkey`
  - `id` (`character varying`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `channel_id` (`character varying`, nullable=YES, default=None)
  - `channel_title` (`character varying`, nullable=YES, default=None)
  - `duration_seconds` (`integer`, nullable=NO, default=0)
  - `embeddable` (`boolean`, nullable=NO, default=true)
  - `privacy_status` (`character varying`, nullable=NO, default='public'::character varying)
  - `status` (`character varying`, nullable=NO, default='ok'::character varying)
  - `rejection_reason` (`character varying`, nullable=YES, default=None)
  - `fetched_at` (`timestamp with time zone`, nullable=NO, default=now())

### `link_units_verified` (81 dòng, 7 cột)
- **PK**: `['id']` · **Indexes**: `ix_link_units_verified_url`, `link_units_verified_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `url` (`character varying`, nullable=NO, default=None)
  - `http_status` (`integer`, nullable=NO, default=200)
  - `title` (`character varying`, nullable=NO, default=None)
  - `content_hash` (`character varying`, nullable=YES, default=None)
  - `toc_json` (`jsonb`, nullable=NO, default='[]'::jsonb)
  - `verified_at` (`timestamp with time zone`, nullable=NO, default=now())

### `xp_ledger` (15 dòng, 8 cột)
- **PK**: `['id']` · **Indexes**: `ix_xp_ledger_created_at`, `ix_xp_ledger_event_type`, `ix_xp_ledger_user_id`, `uq_xp_ledger_user_event_key`, `xp_ledger_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `event_type` (`character varying`, nullable=NO, default=None)
  - `event_key` (`character varying`, nullable=NO, default=None)
  - `ref_id` (`character varying`, nullable=YES, default=None)
  - `points` (`integer`, nullable=NO, default=None)
  - `reason` (`text`, nullable=NO, default=''::text)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())

### `learning_events` (2 dòng, 10 cột)
- **PK**: `['id']` · **Indexes**: `ix_learning_events_user_occurred`, `learning_events_pkey`
  - `id` (`character varying`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `type` (`character varying`, nullable=NO, default=None)
  - `course_id` (`character varying`, nullable=YES, default=None)
  - `concept_ids` (`jsonb`, nullable=NO, default=None)
  - `minutes` (`integer`, nullable=NO, default=None)
  - `payload` (`jsonb`, nullable=NO, default=None)
  - `processed` (`boolean`, nullable=NO, default=None)
  - `occurred_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `is_sample` (`boolean`, nullable=NO, default=None)

### `study_sessions` (22 dòng, 15 cột)
- **PK**: `['id']` · **Indexes**: `ix_study_sessions_course_id`, `ix_study_sessions_resource_id`, `ix_study_sessions_user_id`, `study_sessions_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `resource_id` (`character varying`, nullable=NO, default=None)
  - `course_id` (`character varying`, nullable=YES, default=None)
  - `resource_type` (`character varying`, nullable=NO, default=None)
  - `duration_seconds` (`integer`, nullable=NO, default=None)
  - `active_seconds` (`integer`, nullable=NO, default=None)
  - `covered_seconds` (`integer`, nullable=NO, default=None)
  - `started_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `last_heartbeat_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `ended_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `completed` (`boolean`, nullable=NO, default=None)
  - `suspicious` (`boolean`, nullable=NO, default=None)
  - `device_key` (`character varying`, nullable=YES, default=None)
  - `is_sample` (`boolean`, nullable=NO, default=false)

### `code_problems` (166 dòng, 38 cột)
- **PK**: `['id']` · **Indexes**: `code_problems_pkey`, `ix_code_problems_course_id`, `ix_code_problems_module_code`, `ix_code_problems_search_trgm`, `ix_code_problems_slug`, `ix_code_problems_week_number`
  - `id` (`uuid`, nullable=NO, default=None)
  - `slug` (`character varying`, nullable=NO, default=None)
  - `title` (`character varying`, nullable=NO, default=None)
  - `description_markdown` (`text`, nullable=NO, default=None)
  - `difficulty` (`character varying`, nullable=NO, default=None)
  - `language` (`character varying`, nullable=NO, default=None)
  - `supported_languages` (`json`, nullable=NO, default=None)
  - `starter_code` (`json`, nullable=YES, default=None)
  - `solution_code` (`text`, nullable=YES, default=None)
  - `solution_approach` (`text`, nullable=YES, default=None)
  - `hints` (`json`, nullable=NO, default=None)
  - `tags` (`json`, nullable=NO, default=None)
  - `course_id` (`character varying`, nullable=YES, default=None)
  - `chapter_id` (`character varying`, nullable=YES, default=None)
  - `order_index` (`integer`, nullable=NO, default=None)
  - `created_by` (`uuid`, nullable=YES, default=None)
  - `is_sample` (`boolean`, nullable=NO, default=None)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `statement_md` (`text`, nullable=YES, default=None)
  - `constraints_md` (`text`, nullable=YES, default=None)
  - `input_format` (`text`, nullable=YES, default=None)
  - `output_format` (`text`, nullable=YES, default=None)
  - `topic_tags` (`json`, nullable=YES, default=None)
  - `time_limit_ms` (`integer`, nullable=NO, default=2000)
  - `memory_limit_mb` (`integer`, nullable=NO, default=256)
  - `languages_allowed` (`json`, nullable=YES, default=None)
  - `reference_solution` (`text`, nullable=YES, default=None)
  - `editorial_md` (`text`, nullable=YES, default=None)
  - `status` (`character varying`, nullable=NO, default='published'::character varying)
  - `author_id` (`uuid`, nullable=YES, default=None)
  - `module_code` (`character varying`, nullable=YES, default=None)
  - `week_number` (`integer`, nullable=YES, default=None)
  - `function_name` (`character varying`, nullable=YES, default='solve'::character varying)
  - `params` (`json`, nullable=YES, default=None)
  - `return_type` (`character varying`, nullable=YES, default='int'::character varying)
  - `style` (`character varying`, nullable=NO, default='legacy_stdin'::character varying)
  - `signature_by_lang` (`json`, nullable=YES, default=None)

### `code_test_cases` (1778 dòng, 18 cột)
- **PK**: `['id']` · **Indexes**: `code_test_cases_pkey`, `ix_code_test_cases_is_hidden`, `ix_code_test_cases_problem_id`
  - `id` (`uuid`, nullable=NO, default=None)
  - `problem_id` (`uuid`, nullable=NO, default=None)
  - `index` (`integer`, nullable=NO, default=None)
  - `input_data` (`text`, nullable=NO, default=None)
  - `expected_output` (`text`, nullable=NO, default=None)
  - `is_hidden` (`boolean`, nullable=NO, default=None)
  - `weight` (`double precision`, nullable=NO, default=None)
  - `time_limit_ms` (`integer`, nullable=NO, default=None)
  - `memory_limit_mb` (`integer`, nullable=NO, default=None)
  - `ignore_order` (`boolean`, nullable=NO, default=None)
  - `sql_setup` (`text`, nullable=YES, default=None)
  - `explanation` (`text`, nullable=YES, default=None)
  - `is_sample` (`boolean`, nullable=NO, default=None)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `ord` (`integer`, nullable=YES, default=None)
  - `explanation_md` (`text`, nullable=YES, default=None)
  - `args_json` (`json`, nullable=YES, default=None)
  - `expected_json` (`json`, nullable=YES, default=None)

### `code_submissions` (12 dòng, 22 cột)
- **PK**: `['id']` · **Indexes**: `code_submissions_pkey`, `ix_code_submissions_problem_id`, `ix_code_submissions_submitted_at`, `ix_code_submissions_user_id`
  - `id` (`uuid`, nullable=NO, default=None)
  - `problem_id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `language` (`character varying`, nullable=NO, default=None)
  - `code` (`text`, nullable=NO, default=None)
  - `status` (`character varying`, nullable=NO, default=None)
  - `passed_count` (`integer`, nullable=NO, default=None)
  - `total_count` (`integer`, nullable=NO, default=None)
  - `score` (`double precision`, nullable=NO, default=None)
  - `max_score` (`double precision`, nullable=NO, default=None)
  - `total_ms` (`integer`, nullable=NO, default=None)
  - `max_memory_kb` (`integer`, nullable=NO, default=None)
  - `compile_error` (`text`, nullable=YES, default=None)
  - `stdout` (`text`, nullable=YES, default=None)
  - `stderr` (`text`, nullable=YES, default=None)
  - `results` (`json`, nullable=NO, default=None)
  - `submitted_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `is_sample` (`boolean`, nullable=NO, default=None)
  - `runtime_ms` (`integer`, nullable=YES, default=None)
  - `memory_kb` (`integer`, nullable=YES, default=None)
  - `test_results` (`json`, nullable=YES, default=None)
  - `created_at` (`timestamp with time zone`, nullable=YES, default=now())

### `flashcards` (2375 dòng, 18 cột)
- **PK**: `['id']` · **Indexes**: `flashcards_pkey`, `ix_flashcards_deck_id`, `ix_flashcards_due_date`, `ix_flashcards_user_id`
  - `id` (`character varying`, nullable=NO, default=None)
  - `deck_id` (`character varying`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `front` (`text`, nullable=NO, default=None)
  - `back` (`text`, nullable=NO, default=None)
  - `hint` (`text`, nullable=YES, default=None)
  - `ease_factor` (`double precision`, nullable=NO, default='2.5'::double precision)
  - `repetitions` (`integer`, nullable=NO, default=0)
  - `interval_days` (`integer`, nullable=NO, default=0)
  - `last_reviewed_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `due_date` (`character varying`, nullable=YES, default=None)
  - `lapses` (`integer`, nullable=NO, default=0)
  - `total_reviews` (`integer`, nullable=NO, default=0)
  - `correct_reviews` (`integer`, nullable=NO, default=0)
  - `suspended` (`boolean`, nullable=NO, default=false)
  - `is_sample` (`boolean`, nullable=NO, default=false)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())

### `quiz_questions` (1544 dòng, 21 cột)
- **PK**: `['id']` · **Indexes**: `ix_quiz_questions_course_id`, `ix_quiz_questions_quiz_id`, `quiz_questions_pkey`
  - `id` (`character varying`, nullable=NO, default=None)
  - `quiz_id` (`character varying`, nullable=NO, default=None)
  - `course_id` (`character varying`, nullable=YES, default=None)
  - `chapter_id` (`character varying`, nullable=YES, default=None)
  - `chapter_title` (`character varying`, nullable=YES, default=None)
  - `concept_id` (`character varying`, nullable=YES, default=None)
  - `topic` (`character varying`, nullable=YES, default=None)
  - `difficulty` (`character varying`, nullable=NO, default='medium'::character varying)
  - `type` (`character varying`, nullable=NO, default='single-choice'::character varying)
  - `content` (`text`, nullable=NO, default=None)
  - `code_snippet` (`text`, nullable=YES, default=None)
  - `code_language` (`character varying`, nullable=YES, default=None)
  - `options` (`jsonb`, nullable=NO, default='[]'::jsonb)
  - `correct_answer_text` (`text`, nullable=YES, default=None)
  - `explanation` (`text`, nullable=NO, default=''::text)
  - `points` (`integer`, nullable=NO, default=1)
  - `suggested_seconds` (`integer`, nullable=NO, default=60)
  - `created_by` (`character varying`, nullable=NO, default='teacher'::character varying)
  - `approved` (`boolean`, nullable=NO, default=true)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `is_sample` (`boolean`, nullable=NO, default=false)

### `concept_mastery` (0 dòng, 15 cột)
- **PK**: `['id']` · **Indexes**: `concept_mastery_pkey`, `ix_concept_mastery_user`, `uq_concept_mastery_user_concept`
  - `id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `concept_id` (`character varying`, nullable=NO, default=None)
  - `level` (`character varying`, nullable=NO, default=None)
  - `score` (`integer`, nullable=NO, default=None)
  - `quiz_accuracy` (`double precision`, nullable=NO, default=None)
  - `quiz_attempts` (`integer`, nullable=NO, default=None)
  - `flashcard_retention` (`double precision`, nullable=NO, default=None)
  - `flashcard_reviews` (`integer`, nullable=NO, default=None)
  - `coverage_ratio` (`double precision`, nullable=NO, default=None)
  - `placement_score` (`double precision`, nullable=YES, default=None)
  - `last_activity_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `weak_signals` (`jsonb`, nullable=NO, default=None)
  - `computed_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `is_sample` (`boolean`, nullable=NO, default=None)

### `learner_concept_states` (0 dòng, 17 cột)
- **PK**: `['id']` · **Indexes**: `ix_learner_concept_states_user`, `ix_learner_concept_states_user_pknow`, `learner_concept_states_pkey`, `uq_learner_concept_state_user_concept`
  - `id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `concept_id` (`character varying`, nullable=NO, default=None)
  - `p_know` (`double precision`, nullable=NO, default='0.2'::double precision)
  - `p_learn` (`double precision`, nullable=NO, default='0.15'::double precision)
  - `p_slip` (`double precision`, nullable=NO, default='0.1'::double precision)
  - `p_guess` (`double precision`, nullable=NO, default='0.2'::double precision)
  - `elo_rating` (`double precision`, nullable=NO, default='1000'::double precision)
  - `elo_rd` (`double precision`, nullable=NO, default='350'::double precision)
  - `confidence` (`double precision`, nullable=NO, default='0.1'::double precision)
  - `confidence_label` (`character varying`, nullable=NO, default='low'::character varying)
  - `observation_count` (`integer`, nullable=NO, default=0)
  - `source_types` (`jsonb`, nullable=NO, default='[]'::jsonb)
  - `stability_days` (`double precision`, nullable=NO, default='7'::double precision)
  - `last_practiced_at` (`timestamp with time zone`, nullable=YES, default=None)
  - `model_version` (`character varying`, nullable=NO, default='bkt-elo-v1'::character varying)
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())

### `learner_concept_history` (0 dòng, 13 cột)
- **PK**: `['id']` · **Indexes**: `ix_learner_concept_history_user_concept`, `ix_learner_concept_history_user_created`, `learner_concept_history_pkey`, `uq_learner_history_idempotent`
  - `id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `concept_id` (`character varying`, nullable=NO, default=None)
  - `event_type` (`character varying`, nullable=NO, default=None)
  - `source_id` (`character varying`, nullable=NO, default=None)
  - `observed_correct` (`double precision`, nullable=NO, default=None)
  - `predicted_p_know` (`double precision`, nullable=NO, default=None)
  - `p_know_after` (`double precision`, nullable=NO, default=None)
  - `elo_before` (`double precision`, nullable=NO, default='1000'::double precision)
  - `elo_after` (`double precision`, nullable=NO, default='1000'::double precision)
  - `delta_reason` (`text`, nullable=YES, default=None)
  - `is_synthetic` (`boolean`, nullable=NO, default=false)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())

### `learner_goals` (1 dòng, 13 cột)
- **PK**: `['id']` · **Indexes**: `ix_learner_goals_user_active`, `learner_goals_pkey`
  - `id` (`uuid`, nullable=NO, default=None)
  - `user_id` (`uuid`, nullable=NO, default=None)
  - `goal_type` (`character varying`, nullable=NO, default='pass_course'::character varying)
  - `target_role` (`character varying`, nullable=YES, default=None)
  - `target_track_code` (`character varying`, nullable=YES, default=None)
  - `target_course_id` (`character varying`, nullable=YES, default=None)
  - `weekly_hours` (`integer`, nullable=NO, default=6)
  - `deadline_date` (`date`, nullable=YES, default=None)
  - `self_level` (`character varying`, nullable=NO, default='beginner'::character varying)
  - `preferred_language` (`character varying`, nullable=NO, default='vi'::character varying)
  - `is_active` (`boolean`, nullable=NO, default=true)
  - `created_at` (`timestamp with time zone`, nullable=NO, default=now())
  - `updated_at` (`timestamp with time zone`, nullable=NO, default=now())


## 2.4 Danh sách 37 migration trong `alembic/versions/`
- `0001_initial.py`
- `0002_b1c2_module_tables.py`
- `0003_b2a_documents_storage.py`
- `0004_b2a_document_search.py`
- `0005_b2a_document_tags_jsonb.py`
- `0006_b2a_document_chapter.py`
- `0007_b2a_document_chapter_cycle.py`
- `0008_b2b_study_tracking.py`
- `0009_b2b_study_payload_jsonb.py`
- `0010_school_faculties_and_majors.py`
- `0011_bfast_player_notes_lecture.py`
- `0012_bfast_slices_b_c_d.py`
- `0013_data1_sample_flags_and_ai_persistence.py`
- `0014_data1_1_sample_flags_content_management.py`
- `0015_data1_1_add_is_sample_to_more_tables.py`
- `0016_ai1_ai_router_usage_cache_eval_sus.py`
- `0017_adapt1_concept_edges_placement_roadmap_career.py`
- `0018_phase_a_tools_community_gamification.py`
- `0019_phase_b_code_and_essays.py`
- `0020_curriculum1_tracks_modules_weeks_enrollments.py`
- `0021_curriculum3_source_verification_columns.py`
- `0022_curriculum5_module_and_week_resources_and_prerequisites.py`
- `0023_curriculum6_resource_sets_units_map_prefs.py`
- `0024_curriculum7_verified_sources_and_unit_map.py`
- `0025_curriculum9_leetcode_code_practice.py`
- `0026_curriculum9_curriculum_management.py`
- `0027_cur11_function_style.py`
- `0028_cur12b_unaccent_pg_trgm_indexes.py`
- `0029_cur12c_xp_ledger_and_streak.py`
- `0030_cur13_programs_and_ctdt.py`
- `0031_cur14_fields_management.py`
- `0032_essay_attachment_storage_path.py`
- `0033_personalization_core.py`
- `0034_adaptive_engine.py`
- `0035_adaptive_content.py`
- `0036_personalization_eval.py`
- `8dbd7d7922ed_add_user_profile_fields.py`
