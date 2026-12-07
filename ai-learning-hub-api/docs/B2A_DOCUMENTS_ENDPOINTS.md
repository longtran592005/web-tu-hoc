# Documents contract status

The table below is the 32-row `documents` section of `docs/API_CONTRACT.md`.
`THẬT` means the backend has the B2a implementation and integration coverage;
`STUB` is intentionally `501 STUB_ENDPOINT` until the named milestone.

| Method | Path | Status | Milestone |
|---|---|---|---|
| GET | `/documents/:id` | THẬT | B2a |
| GET | `/documents/videos` | THẬT | B2a |
| GET | `/documents/:id/player` | STUB | B2c |
| GET | `/documents/:id/outline` | STUB | B2c |
| GET | `/documents/:id/ai-summary` | STUB | B4 |
| GET | `/documents/:id/search` | STUB | B2c |
| GET | `/documents/:id/notes` | STUB | B2c |
| POST | `/documents/:id/notes` | STUB | B2c |
| PATCH | `/documents/notes/:id` | STUB | B2c |
| DELETE | `/documents/notes/:id` | STUB | B2c |
| POST | `/documents/:id/favorite` | STUB | B2c |
| GET | `/documents/tags` | THẬT | B2a |
| POST | `/documents/preview/youtube` | THẬT | B2a |
| POST | `/documents/preview/link` | STUB | B2c |
| POST | `/documents/upload` | THẬT | B2a |
| POST | `/documents/link` | THẬT | B2a |
| DELETE | `/documents/:id` | THẬT | B2a |
| GET | `/documents/:id/processing` | THẬT | B2a |
| GET | `/documents/:id/lecture-notes` | STUB | B2c |
| PUT | `/documents/:id/lecture-notes` | STUB | B2c |
| POST | `/documents/:id/lecture-notes/publish` | STUB | B2c |
| GET | `/documents/:id/lecture-notes/versions` | STUB | B2c |
| POST | `/documents/:id/lecture-notes/versions/:id/restore` | STUB | B2c |
| POST | `/documents/:id/video-notes` | STUB | B2c |
| PATCH | `/documents/video-notes/:id` | STUB | B2c |
| DELETE | `/documents/video-notes/:id` | STUB | B2c |
| POST | `/documents/:id/toggle-visibility` | THẬT | B2a |
| POST | `/documents/:id/retry-processing` | THẬT | B2a |
| GET | `/documents/without-lecture-notes` | STUB | B2c |
| POST | `/documents/official-metadata` | THẬT | B2a |
| POST | `/documents/versions` | THẬT | B2a |
| GET | `/documents/versions` | THẬT | B2a |

Semantic document search is deliberately not exposed by B2a: its future endpoint
returns `501` until B4 embeddings are available. The B2a library list search is
accent-insensitive using PostgreSQL `unaccent` and `pg_trgm`. The 13 B2a
routes marked THẬT above are the currently implemented document endpoints;
semantic search remains an intentional B4 `501`.

Integration coverage for the real B2a routes:

- `GET /documents/:id`: `test_upload_pdf_processes_to_text_chunks`
- `GET /documents/videos`, `GET /documents/tags`, `POST /documents/preview/youtube`:
  `test_documents_library_videos_tags_and_youtube_playlist`
- `POST /documents/upload`: `test_upload_pdf_processes_to_text_chunks`
- `POST /documents/link`: `test_duration_seconds_from_server_not_client`
- `DELETE /documents/:id`: `test_student_cannot_edit_official_doc`
- `GET /documents/:id/processing`: `test_failed_job_retryable`
- `POST /documents/:id/toggle-visibility`, `POST /documents/official-metadata`,
  `POST /documents/versions`, `GET /documents/versions`:
  `test_official_metadata_visibility_and_versions_are_real`
- `POST /documents/:id/retry-processing`: `test_failed_job_retryable`
