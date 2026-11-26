# CUR-5: Comprehensive Curriculum & Learning Roadmap Fix - Progress

## Status: 100% Complete (All Phases A, B, C, D Done)

- **Phase A (`cur-5a`)**: Root cause reproduction & item completion enforcement.
  - Resolved student enrollment auto-lookup; enforced strict completion criteria per item type.
  - Added dynamic duration ratio badge and clear Vietnamese completion guidelines.
  - Tag: `cur-5a-v1`
- **Phase B (`cur-5b`)**: Intelligent curriculum resource matching & Tier A enrichment.
  - Eliminated arbitrary round-robin sources from CUR-4.
  - Implemented `CurriculumMatcher` with diacritic stripping, domain blacklisting, and 2-way synonym expansion.
  - Seeded 43 verified textbooks, playlists, and documentation sources.
  - Verified 257/257 code blocks (100% pass) and generated `MATCH_AUDIT.md`.
  - Tag: `cur-5b-v1`
- **Phase C (`cur-5c`)**: Personalized Roadmap DAG Knowledge Graph.
  - Implemented enrollment-scoped DAG graph endpoint (`/graph`) with topological rank layout.
  - Built `@xyflow/react` Left-to-Right layout with mastery colors and prerequisite arrows.
  - Added `ModuleDetailDrawer` with slide-in resources and "Vào học ngay" navigation.
  - Added "Danh sách bảng" (Table view) with full module metadata.
  - Tag: `cur-5c-v1`
- **Phase D (`cur-5d`)**: E2E Verification, Docker validation & Self-audit.
  - Rebuilt and verified `tu-hoc-hub-web` container on Docker.
  - Automated 10 Playwright E2E screenshots across all 4 tracks (WEB, AIML, DEVOPS, NET), all > 190 KB.
  - Completed Comprehensive Self-Audit (`ALL PASS`).
  - Pytest collected: 435 tests (baseline >= 428). Vitest: 1,098 passed across 107 files (baseline >= 1,096).
  - Tag: `cur-5d-v1`
