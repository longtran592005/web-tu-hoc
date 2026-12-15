# 1. Tổng quan hệ thống (trích xuất 2026-12-15 16:16:51 +07:00)

## 1.1 Danh sách dịch vụ Docker (`docker-compose.yml:1-243`)
| Dịch vụ | Image / Build | Cổng (Host:Container) | Mạng | Giới hạn tài nguyên | Healthcheck |
|---|---|---|---|---|---|
| `postgres_db` | `pgvector/pgvector:pg16` (`docker-compose.yml:5`) | `${POSTGRES_HOST_PORT:-5433}:5432` | `default` | KHÔNG CÓ | `pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB` (5s/3s/20) |
| `redis_cache` | `redis:7-alpine` (`docker-compose.yml:23`) | `${REDIS_HOST_PORT:-6380}:6379` | `default` | KHÔNG CÓ | `redis-cli ping` (5s/3s/20) |
| `api` | Build `./ai-learning-hub-api/Dockerfile` (`docker-compose.yml:36-38`) | `${API_PORT:-8080}:8080` | `default`, `sandbox_net` | KHÔNG CÓ | `GET http://127.0.0.1:8080/ready` (10s/5s/20) |
| `worker` | Build `./ai-learning-hub-api/Dockerfile` (`docker-compose.yml:103-105`) | KHÔNG CÓ | `default` | KHÔNG CÓ | `python -m app.worker.healthcheck` (10s/5s/5) |
| `restore_worker` | Build `./ai-learning-hub-api/Dockerfile` (profile `restore`, `docker-compose.yml:145-171`) | KHÔNG CÓ | `default` | KHÔNG CÓ | KHÔNG CÓ |
| `web` | Build `./tuhoc-opencode/Dockerfile` (`docker-compose.yml:173-175`) | `${WEB_PORT:-3000}:3000` | `default` | KHÔNG CÓ | `fetch('http://127.0.0.1:3000')` (10s/5s/10) |
| `sandbox` | `alh-backend-sandbox:latest` (`docker-compose.yml:203-233`) | KHÔNG expose ra host | `sandbox_net` (`internal: true`) | `mem_limit: 256m`, `pids_limit: 128`, `cpus: 1.0` | `GET http://127.0.0.1:8000/health` (10s/3s/5) |

## 1.2 Phiên bản công nghệ (trích xuất từ máy chạy & manifests)
- **Runtime máy chạy** (`2026-12-15 16:16:51 +07:00`): Python `3.12.10`, Node `v24.15.0`, Docker `29.9.2, build a82e528`.
- **PostgreSQL (Neon production)** (`SELECT version()`): `PostgreSQL 18.7 (1a43115) on aarch64-unknown-linux-gnu, compiled by gcc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0, 64-bit`; Extensions: `pg_trgm 1.6, plpgsql 1.0, unaccent 1.1, vector 0.8.7`.
- **Backend** (`ai-learning-hub-api/pyproject.toml:5-27`):
  - `fastapi>=0.115,<1`, `uvicorn[standard]>=0.30,<1`, `pydantic>=2.10,<3`, `pydantic-settings>=2.6,<3`, `SQLAlchemy[asyncio]>=2.0.43,<3`, `asyncpg>=0.30,<1`, `pgvector>=0.3,<0.4`, `alembic>=1.14,<2`, `redis>=5.2,<7`, `PyJWT>=2.10,<3`, `httpx>=0.27,<1`, `nh3>=0.2.18`, `boto3>=1.38,<2`.
- **Frontend** (`tuhoc-opencode/package.json:29-93`):
  - `next`: `^14.2.35`, `react`: `18.3.1`, `react-dom`: `18.3.1`, `typescript`: `^5.7.2`, `@tanstack/react-query`: `^5.62.7`, `zustand`: `^5.0.2`, `tailwindcss`: `^3.4.17`, `next-intl`: `^3.26.3`, `@monaco-editor/react`: `^4.6.0`, `@xyflow/react`: `^12.3.6`, `recharts`: `^2.15.0`, `zod`: `^3.25.76`.

## 1.3 Thống kê mã nguồn (đo bằng script Python đọc cây tệp thật, bỏ `node_modules/.next/.venv`)
- **Frontend (`tuhoc-opencode/src`)**: `.ts`: 288 tệp (68693 dòng); `.tsx`: 382 tệp (59603 dòng); `.css`: 1 tệp (475 dòng).
- **Backend (`ai-learning-hub-api/app`)**: `.py`: 126 tệp (47862 dòng).
- **Backend tests (`ai-learning-hub-api/tests`)**: `.py`: 102 tệp (19352 dòng).
- **Backend scripts (`ai-learning-hub-api/scripts`)**: `.py`: 96 tệp (35508 dòng).
- **Alembic (`ai-learning-hub-api/alembic`)**: 38 tệp (4502 dòng); số migration trong `alembic/versions/`: **37** (phiên bản DB hiện tại: `0036`).
- **OpenAPI endpoints (`docs/report_facts/openapi.json`)**: **394** đường dẫn, **464** operations HTTP.
- **Số bảng PostgreSQL (`information_schema.tables`)**: **137** bảng.
- **Số trang Next.js (`page.tsx`)**: **82** trang; **Số thành phần React (`src/components/**/*.tsx`)**: **278** tệp.

## 1.4 Cây thư mục gốc & vai trò
Thư mục gốc `WEB-TU-HOC/`: `.env, .env.example, .gitignore, .superpowers/, .VSCodeCounter/, ai-learning-hub-api/, BUILD_COMMIT, Cap-nhat.bat, Chay-web.bat, CUR10_SUMMARY.md, CUR5_SUMMARY.md, CUR9_SUMMARY.md, data/, docker-compose.yml, docs/, Dung-web.bat, HUONG-DAN-CHAY.md, README.md, README_DOCKER.md, Reset-du-lieu.bat, scripts/, seed_data/, tuhoc-opencode/, tuhoc-opencode-api/, vercel.json, Xem-log.bat`
- `ai-learning-hub-api/`: Backend FastAPI, SQLAlchemy models, Alembic migrations, services, scripts, tests, Docker sandbox.
- `tuhoc-opencode/`: Frontend Next.js 14 App Router, UI components, services, Vitest/Playwright tests.
- `docs/`: Tài liệu kiến trúc, bằng chứng kiểm thử (`docs/evidence/`), dữ liệu báo cáo (`docs/report_facts/`, `docs/report_figures/`).
- `seed_data/`, `data/`: Dữ liệu hạt giống và tài nguyên cục bộ.

## 1.5 Lịch sử phát triển (từ `git rev-list` & `git tag`)
- Số commit: repo gốc `73`, `ai-learning-hub-api`: `164`, `tuhoc-opencode`: `144`.
- Mốc tag tiêu biểu (`git -C ai-learning-hub-api tag`): `b2a-partial`/`b2b-done` (2026-11-02) → `school-info-v1` (2026-11-07) → `basic-web-v1` (2026-11-08) → `data-v1` (2026-11-17) → `ai-v1` (2026-11-20) → `adapt-v1` (2026-11-21) → `release-1.0` (2026-11-22) → `cur-1-v1`..`cur-15b-v2` (2026-11-25 → 2026-12-07).

## 1.6 Sơ đồ kiến trúc (Mermaid `.mmd` trong `docs/report_figures/`)
- [arch_deploy.mmd](../report_figures/arch_deploy.mmd)
- [arch_request.mmd](../report_figures/arch_request.mmd)
- [arch_code_sandbox.mmd](../report_figures/arch_code_sandbox.mmd)
- [arch_ai_flow.mmd](../report_figures/arch_ai_flow.mmd)
*(Ghi chú: ảnh PNG/SVG của sơ đồ Mermaid chưa render vì máy chưa cài `mmdc` CLI — xem `MISSING.md`.)*
