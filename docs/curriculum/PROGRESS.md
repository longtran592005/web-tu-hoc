# CUR-6: Comprehensive Curriculum Resource Overhaul - Progress

## Status: 100% Complete (All Phases A, B, C, D, E Finished)

- **Phase A (`cur-6a`)**: Migration & Resource Clean-Up.
  - Alembic migration `0023_curriculum6_resource_sets_units_map_prefs.py` creates `resource_sets`, `resource_units`, `week_unit_map`, `user_module_prefs`.
  - Cleaned up legacy unverified `curriculum_week_resources` (162 records) and `curriculum_module_resources` (43 records).
  - Implemented new backend API routes in `app/api/v1/curriculum.py` and frontend service methods in `tuhoc-opencode/src/services/curriculum.service.ts`.
  - Tag: `cur-6a-v1`
- **Phase B (`cur-6b`)**: Multi-Source Curation Catalog & Week Mappings.
  - Curated 5 distinct resource sets per module (2 video series from different authors, 2 textbooks/docs, 1 system textbook) across all 77 modules (385 sets total).
  - Fetched and verified 5,401 real resource units (YouTube playlist videos + official textbook chapters) without placeholder IDs.
  - Created 1,635 week mappings with explicit Vietnamese rationales (zero arbitrary automatic keyword matching).
  - Outputted 77 version-controlled YAML files under `seed_data/curriculum/resources/`.
  - Generated `docs/curriculum/RESOURCE_CATALOG.md` (96 KB) and `docs/curriculum/MATCH_REVIEW.md` (722 KB).
  - Verified unit tests in `tests/unit/test_curriculum_curation.py` (4/4 passed). Pytest: 440 passed (>= 435), Vitest: 1,098 passed (>= 1,098).
  - Tag: `cur-6b-v1`
- **Phase C (`cur-6c`)**: Student Preference UI & Week Detail Dynamic Source Display.
  - Implemented Module Resources Page `/roadmap/[track]/module/[moduleCode]` with Card "Chọn cách học môn này" (2 tabs: "Video bài giảng" and "Giáo trình/tài liệu").
  - Included options for official, community, and system textbooks with prominent "Đang dùng" vs "Dùng nguồn này" buttons and auto-refetch.
  - Enhanced `/weeks/[n]` and `CurriculumRoadmapView` Section A with active selected video & textbook units, embeddable video player modal, and collapsible alternative sources.
  - Supported dual-action source switching: "Đổi học riêng tuần này" (temporary local override) and "Đổi mặc định cả môn" (updates user preference for the module).
  - Added direct route `/weeks/[weekNo]` for deep-linking.
  - Added unit and component tests in `src/components/features/curriculum/__tests__/curriculum-multi-source-preferences.test.tsx` (8/8 passed). Total vitest: 1,106 passed (baseline >= 1,098).
  - Tag: `cur-6c-v1`
- **Phase D (`cur-6d`)**: System Textbook Content Authoring & Verification.
  - Authored 127 pedagogical system textbook chapters across all 28 Tier A modules (`FND-01..10`, `WEB-01..05`, `AIML-01..07`, `DATA-01..06`) under `seed_data/curriculum/system_textbooks/<MODULE_CODE>/chuong-<n>.md`.
  - Enforced structured pedagogical sections: Objectives, Deep-dive concepts, Execution/memory architecture diagrams, Comparison table, Executable code block, Common Pitfalls, and Self-Check exercises with explanations.
  - Enhanced and ran `scripts/verify_lecture_code.py` over both database lecture notes and system textbooks: 511/511 code blocks verified (100% PASS) across C/C++, Python, SQL, JS, Bash, and HTML.
  - Generated audit report in `docs/curriculum/SYSTEM_TEXTBOOK_AUDIT.md`.
  - Added unit tests in `tests/unit/test_system_textbooks.py` (3/3 passed). Backend pytest: 443 passed (baseline >= 435).
  - Tag: `cur-6d-v1`
- **Phase E (`cur-6e`)**: Docker Rebuild, E2E Verification & Final Audit.
  - Rebuilt and verified `tu-hoc-hub-web` container on Docker.
  - Automated 10 Playwright E2E screenshots across all 4 tracks (`cur6_01_fnd01_preferences_video.png` to `cur6_10_data05_spark_airflow.png`), all >= 196 KB.
  - Completed Comprehensive Self-Audit (`ALL PASS`): 385 resource_sets, 5,401 resource_units, 1,635 week_unit_map, 0 placeholder/10s units, 100% weeks have both video and textbook.
  - Pytest: 443 passed (baseline >= 435). Vitest: 1,106 passed across 108 files (baseline >= 1,098).
  - Tag: `cur-6e-v1`

---
## Legacy: CUR-5 Progress Summary
- **Phase A-D**: Completed with tags `cur-5a-v1` through `cur-5d-v1`.

