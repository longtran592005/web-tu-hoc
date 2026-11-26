# CUR-6: Comprehensive Curriculum Resource Overhaul - Progress

## Status: Phase A & B Complete; Phase C & D in Progress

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
  - Under development.
- **Phase E (`cur-6e`)**: Docker Rebuild, E2E Verification & Final Audit.
  - Under development.

---
## Legacy: CUR-5 Progress Summary
- **Phase A-D**: Completed with tags `cur-5a-v1` through `cur-5d-v1`.

