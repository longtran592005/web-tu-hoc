# Task 2 report: export and validate complete local snapshots

## Status and scope

Implemented and committed Task 2 only. Commit: `1d60be3` (`feat: export verified database and upload snapshots`). The commit contains only the four files and one dependency edit listed in `task-2-brief.md`. Existing unrelated `docs/superpowers/` changes were left unstaged.

## Implementation

- Added immutable, typed manifest version 1 with snapshot ID/time, application Git commit, Alembic revision, complete PostgreSQL version and major, sorted installed-extension versions/schemas, and sorted `{path, size_bytes, sha256}` assets. The source PostgreSQL major is restricted to 16.
- Added `validate_snapshot(bundle_path, expected_revision)`. It validates version/metadata/revision, safe and complete paths, required database assets, sizes/hashes, custom `pg_dump` archive magic, table/PK/sequence/FK inventory shape, and that every database-referenced storage file is present. It accepts a package directory or tar archive and does not extract untrusted paths.
- Added `export_snapshot(...)` and a CLI writing versioned packages under the ignored repository-root `data/snapshots/`. It collects PostgreSQL catalogs and file references, rejects absent/unsafe referenced files before dumping, detects source metadata changes during export, runs custom-format `pg_dump --no-owner --no-acl`, verifies with `pg_restore --list`, validates the finished archive, and only then uploads it.
- Kept private snapshots separate from user-upload `StorageBackend`. `SnapshotObjectStore` exposes only immutable put and private download methods. S3 writes use create-only conditions, SHA-256 checks, and multipart upload for large bundles; no public URL is generated or returned.
- Added only `boto3>=1.38,<2` to `requirements.txt`. Credentials are kept out of `pg_dump` arguments and errors/logs; the exporter does not send archives through Vercel.

## TDD and verification

- RED: the initial focused run failed collection because the required manifest/export modules did not exist. Additional metadata-consistency and custom-dump tests were run red and failed because those checks were not implemented.
- GREEN: focused command `python -m pytest tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py -q` — **16 passed, 1 skipped**. This includes the required tests `test_rejects_tampered_snapshot_hash`, `test_rejects_unsupported_manifest_version`, `test_rejects_revision_mismatch`, `test_rejects_missing_referenced_asset`, and `test_export_uses_full_database_dump_and_uploads_immutable_bundle`. Process and object-store boundaries are mocked.
- `ruff check` and `ruff format --check`: passed.
- `mypy` on the four changed Python files: passed.
- `compileall` and `git diff --check`: passed.
- The PG16 round-trip test is restricted to explicitly configured source/target DB names containing `test` plus `SNAPSHOT_ROUND_TRIP_DISPOSABLE=1`. It was skipped in the host focused run; the fix-round section below records a successful run against a newly created disposable PG16 container and synthetic test databases.

## Self-review and concerns

- Failure paths do not upload incomplete snapshots; missing database-referenced storage assets are rejected before `pg_dump`, and both the directory and final archive are validated before the immutable put.
- Database/extension/revision data and file references are validated against the manifest; archive hashes and paths are checked before use. Snapshot bytes and URLs are not written to source control, logs, or Vercel request bodies.
- Export is restricted to the specified PG16 source. A reusable checker rejects lower target PostgreSQL versions and pgvector versions whose major/minor differ or whose patch is lower; actual target validation remains reserved for Task 6/staging access.
- The S3 bucket must be configured private and credentials supplied by the operator’s AWS environment. The full unrelated project suite was not run: its root pytest configuration may use a configured `DATABASE_URL` when no `TEST_DATABASE_URL` override is supplied, so running it here could connect to a developer database.

## Fix round 1

### Changes made

1. **Deployed Alembic revision gate:** `export_snapshot` now requires a non-empty `expected_revision` value and compares it with source metadata before storage discovery or `pg_dump`. The CLI requires `--expected-revision` or `SNAPSHOT_EXPECTED_ALEMBIC_REVISION`.
2. **Version compatibility:** source export and manifest validation now accept only PostgreSQL 16. Added typed `SnapshotCompatibilityError` and reusable `validate_snapshot_compatibility(...)` for Task 4. It requires a target PostgreSQL version no lower than source and, when pgvector is installed in source, a target pgvector with the same major/minor and patch >= source. PG18.7/pgvector 0.8.7 passes for a PG16.9/pgvector 0.8.3 source.
3. **Create-only S3 writes:** both `PutObject` and multipart completion use `IfNoneMatch="*"`. Store initialization fails closed unless the installed botocore service model exposes that condition for both operations. The installed boto3/botocore are 1.44.20; the API-model contract test passes. A conflicting multipart object cannot replace the original in the regression fake. No actual bucket was contacted.
4. **Storage reference discovery:** added `STORAGE_REFERENCE_FIELD_REGISTRY` for the three owned path fields, the essay legacy `/uploads/essays/` URL, and excluded API-route/arbitrary/external URL fields. Essay legacy URLs normalize to required `storage/essays/...` assets and fail before dump/upload if bytes are absent. JSON/JSONB values are scanned recursively for registered path keys; add future owned table/column pairs to this registry and novel JSON keys to `_JSON_STORAGE_REFERENCE_KEYS`. External avatar URLs are preserved in the DB dump and never fetched.
5. **Round-trip finding:** the disposable PG16 round-trip initially exposed asyncpg's byte-valued PostgreSQL `char` for table `relkind`, which had been serialized as `"b'r'"`. The exporter now decodes that catalog value, allowing strict table inventory validation to pass.

### TDD and verification

- RED: the first fix-round focused run failed on the missing required revision argument, absent compatibility checker/reference registry, and unsupported expected behavior. The first live PG16 round-trip failed on the byte-valued table `relkind` described above.
- GREEN focused command, from `ai-learning-hub-api`: `python -m pytest tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py -v -ra --disable-warnings` — **31 passed, 1 skipped**. The skipped case is the guarded PG16 round-trip because the host run had no disposable DB variables. An unfiltered run also reported three pre-existing warnings: the anyio `CallSpec2` alias deprecation and unrecognized `asyncio_mode` / `asyncio_default_fixture_loop_scope` options.
- Passing focused regression tests include `test_export_rejects_deployed_revision_mismatch_before_dump_and_upload`, `test_export_requires_an_explicit_deployed_revision_before_database_access`, `test_cli_requires_explicit_deployed_revision`, `test_pg18_7_and_pgvector_0_8_7_are_compatible_with_pg16_source`, the lower/mismatching cases in `test_rejects_lower_or_mismatching_restore_versions`, `test_botocore_supports_create_only_put_and_multipart_completion`, `test_immutable_snapshot_key_collision_cannot_replace_existing_contents`, and the registry/URL/JSON reference tests.
- Disposable round-trip command: `python3 -m pytest tests/unit/test_export_snapshot.py::test_pg16_snapshot_round_trip_preserves_ids_sequences_and_foreign_keys -q -s` — **1 passed**. It ran in a new, removed `pgvector/pgvector:pg16` container with fresh `snapshot_source_test` and `snapshot_target_test` databases, populated only with synthetic Alembic, parent/item, sequence, and FK data. The test verified inventory, selected IDs, foreign keys, sequence state, and revision equality.
- `python -m ruff check ...` — passed; `python -m ruff format --check ...` — passed; `python -m mypy ...` — passed; `python -m compileall -q app/services/snapshot_manifest.py scripts/export_snapshot.py` — passed; `git diff --check` — passed.
- The isolated container run emitted existing pytest warnings for unrecognized `asyncio_mode` and `asyncio_default_fixture_loop_scope`, plus a transient pip-root warning. No existing database container was used or changed. No production/Neon database, staging bucket, real snapshot upload, or Vercel request was used.

## Fix round 2

### Changes made

- Expanded `STORAGE_REFERENCE_FIELD_REGISTRY` to classify every current asset-like mapped string field found by the model audit as `local_storage`, `local_route`, or `external_reference`. This includes the planned `essay_attachments.storage_path`, essay legacy upload URL, document API route, external contribution/avatar URLs, curriculum/resource URLs, course cover URL, group meeting URL, and symbolic icon identifiers.
- Added a fail-closed live catalog scan of text/varchar columns. Any path/file/attachment/upload/image/media-like column absent from the registry aborts metadata collection with a registration error, before `pg_dump`; explicitly external and route fields are not read as local assets.
- JSON/JSONB values are scanned recursively through objects and arrays. Known local path keys are included; unknown candidate keys or path-like leaf values (including local upload prefixes, file URIs, and file names) fail with a clear registration error. External URLs are retained as DB values and are never fetched.
- Added `tests/unit/test_snapshot_storage_reference_audit.py`. Its AST audit enumerates current string-valued model fields with asset-reference semantics and verifies registry classifications plus the Task 3 field. Mock catalog tests cover an unregistered DB column, abort-before-dump/upload, unknown JSON keys and array values, and external avatar/contribution references without asset fetches.

### TDD and verification

- RED: `python -m pytest tests/unit/test_snapshot_storage_reference_audit.py -q --tb=short` initially failed because current URL/cover fields were unclassified, unknown DB/JSON references were accepted, and external fields were queried as local assets. A later focused case also failed for a JSON array containing a local path. These failures drove the registry expansion and recursive fail-closed checks.
- GREEN: `python -m pytest tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py -v -ra --disable-warnings` — **40 passed, 1 skipped** (the guarded PG16 round-trip was not configured in this round). Three pre-existing pytest/anyio config/deprecation warnings remain.
- Specific coverage: `test_model_audit_classifies_every_current_asset_reference_field`, `test_unknown_candidate_database_column_is_rejected`, `test_unknown_database_column_aborts_before_dump_or_upload`, parameterized `test_unknown_json_key_with_local_path_is_rejected`, `test_unknown_json_array_value_with_local_path_is_rejected`, and `test_external_avatar_and_contribution_urls_are_not_asset_fetches`.
- `python -m ruff check app/services/snapshot_manifest.py scripts/export_snapshot.py tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m ruff format --check app/services/snapshot_manifest.py scripts/export_snapshot.py tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m mypy app/services/snapshot_manifest.py scripts/export_snapshot.py tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m compileall -q scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` and `git diff --check` — passed.
- Round 2 used mocks/static model parsing only; no database or network/object store was accessed.

## Fix round 3

### Changes made

- Candidate reference names now match explicit tokens plus compound-prefix/suffix forms, catching `filename`, `attachmentURL`, `uploadObjectKey`, `imageFile`, and lowercase `assetname`. This is intentionally bounded to token boundaries/compound edges rather than arbitrary inner substrings; regression checks keep unrelated names such as `coverage` and `profile` from being misclassified.
- Unregistered candidate text columns are rejected from catalog metadata alone, without checking whether they contain rows or values. The abort-before-dump/upload regression now uses the previously missed `filename` column.
- Unknown candidate JSON keys fail closed for any non-empty non-external value, including short relative strings that do not match `_looks_like_local_storage_path`. Explicit external URLs under candidate keys remain database references and are not fetched. The model audit now uses the production candidate-name detector.

### TDD and verification

- RED command: `python -m pytest tests/unit/test_snapshot_storage_reference_audit.py -q --tb=short -k "filename_database_column or compound_storage_reference_names or compound_json_key or external_url_under_candidate"` — failed as expected: `filename` was not rejected/classified, and `assetname: "a"` was accepted as an unregistered JSON reference.
- GREEN focused audit: `python -m pytest tests/unit/test_snapshot_storage_reference_audit.py -q --tb=short` — **18 passed**.
- Final focused command: `python -m pytest tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py -v -ra --disable-warnings` — **49 passed, 1 skipped**. The guarded PostgreSQL round-trip is skipped because disposable DBs were not configured.
- The regressions include `test_unknown_filename_database_column_is_rejected`, `test_unknown_database_column_aborts_before_dump_or_upload`, `test_compound_storage_reference_names_are_candidates`, `test_unknown_compound_json_key_rejects_short_relative_filename`, `test_external_url_under_candidate_json_key_remains_a_reference`, and `test_unrelated_names_are_not_storage_reference_candidates`.
- Ruff check and format check passed; mypy reported no issues in 5 source files; compileall passed. The focused pytest suite emitted the same 3 existing pytest/anyio config/deprecation warnings.
- Self-review confirmed unknown text columns are rejected before metadata can reach `pg_dump`; candidate JSON external URLs remain values only and no fetch path exists. No database or S3/Neon service was contacted.

## Fix round 4

### Changes made

- Replaced the previous substring-heavy field check with a bounded text-column name guard and an explicit classification registry. Current mapped file/path/upload/attachment/media/image columns are independently audited against SQLAlchemy metadata and classified as `local_storage`, `local_route`, `external_reference`, or `non_storage`. This explicitly marks `documents.file_size`, `documents.uploaded_by`, `document_versions.file_size`, `essay_attachments.uploaded_at`, and `roadmap_items.path_id` as non-storage. It retains the required owned references and the legacy essay `/uploads/essays/...` mapping.
- Added `JSON_COLUMN_REFERENCE_REGISTRY` for every mapped JSON/JSONB column. The metadata test compares it to SQLAlchemy's actual model metadata, without invoking the runtime column-name detector. Runtime metadata discovery now rejects any unregistered database JSON/JSONB column before reading values; every currently registered JSON column is recursively scanned for unregistered local paths.
- Tightened path recognition to cover absolute/file-URI paths, known storage roots, and relative multi-component filenames while preserving external URLs, API routes, deep links, prose, and symbolic icon values. External URLs are treated as database references only and are never fetched.
- Added regressions for `filename`, false positives `filed_by` and `asset_category`, a newly unregistered JSON column, novel JSON keys including a `payload` wrapper, external URLs, API routes/prose, and explicit model/JSON registry coverage.

### Verification

- Focused command (from `ai-learning-hub-api`, with `SECRET_KEY=test-only-snapshot-schema-audit` and `TEST_DATABASE_URL=postgresql://snapshot_test@127.0.0.1/snapshot_test`):
  `python -m pytest tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py -v -ra --disable-warnings`
  Output: **57 passed, 1 skipped, 1 warning in 2.32s**. The skipped case is the guarded disposable PostgreSQL round-trip; no DB was contacted.
- `python -m ruff check scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m ruff format --check scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m mypy --follow-imports=silent scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed, no issues in 2 files. A plain targeted mypy invocation also traversed unchanged `app/models/curriculum.py:400` and reported its pre-existing missing generic type argument.
- `python -m compileall -q scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `git diff --check` — passed.

### Self-review

- Completeness evidence is the model-metadata equality test for all mapped JSON/JSONB columns and set inclusion for every mapped semantically named file/path/upload/attachment/media/image column. The registry also fails closed if a new JSON column exists only in live schema metadata. A future mapped asset-semantic text field fails the independent model audit until classified.
- `filename` is caught as a specific compound reference name; `filed_by` and `asset_category` are not mistaken for storage columns. Unknown JSON paths are rejected based on their values even under novel/generic keys. External avatar/contribution URLs, API routes, and prose are retained without upload or fetch behavior.
- No production database, S3/Neon service, or live container was contacted. The round-trip test was skipped because disposable database configuration was intentionally not supplied.

## Fix round 5

### Changes made

- Added a static exhaustive inventory of all 505 current SQLAlchemy text-like model columns and explicit classifications. The default is `non_storage`; local storage, local route, and external-reference fields override it. The independent contract test derives text-like and JSON/JSONB fields directly from actual SQLAlchemy metadata and asserts the declared inventory/JSON registry matches it. This contract does not use the runtime name detector.
- Runtime discovery now rejects every unclassified text-like database column, regardless of its name, and rejects non-`public` schemas rather than accidentally applying another schema's table/column classification. Unregistered JSON/JSONB columns still fail before their values are read.
- JSON scanning recognizes standalone common file-like basenames such as `report.pdf` under generic keys, while external URLs remain values and are never fetched. Kept routes/deep links, prose, symbolic identifiers, `filed_by`, and `asset_category` out of local-file detection.
- Added regressions for unregistered `object_key` and `source`, generic JSON `resource: report.pdf`, registered current `avatar_url`/`cover_url` external classifications, unregistered future avatar/cover fields, non-public schemas, and non-file false positives.

### Verification

- Focused command (from `ai-learning-hub-api`, with `SECRET_KEY=test-only-snapshot-schema-audit` and a synthetic `TEST_DATABASE_URL`):
  `python -m pytest tests/unit/test_snapshot_manifest.py tests/unit/test_export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py -v -ra --disable-warnings`
  Output: **65 passed, 1 skipped, 1 warning in 2.37s**. The skipped case is the guarded disposable PostgreSQL round-trip; no DB was contacted.
- `python -m ruff check scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m ruff format --check scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed.
- `python -m mypy --follow-imports=silent scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` — passed, no issues in 2 source files.
- `python -m compileall -q scripts/export_snapshot.py tests/unit/test_snapshot_storage_reference_audit.py` and `git diff --check` — passed.

### Self-review

- New database text columns such as `object_key`, `source`, and future `avatar_url`/`cover_url` are rejected before metadata reads unless explicitly added to the schema contract. Current mapped avatar/cover URLs are explicitly external references; current model text fields and JSON/JSONB fields are exhaustively checked against SQLAlchemy metadata.
- A JSON basename under a generic key is rejected as an unregistered local reference; an external URL using that basename is not treated as a local file. Existing focused tests also preserve API routes, deep links, prose, symbolic identifiers, and the `filed_by`/`asset_category` non-file cases.
- No production/test database, S3/Neon service, existing container, or network resource was contacted. The round-trip test was skipped because no disposable database configuration was supplied.
