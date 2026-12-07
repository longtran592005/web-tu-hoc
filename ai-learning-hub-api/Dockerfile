FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends build-essential && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/
COPY requirements.txt ./
RUN uv pip install --system --no-cache-dir -r requirements.txt

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY seed_data ./seed_data
COPY scripts ./scripts

ARG BUILD_COMMIT=""
ENV BUILD_COMMIT=${BUILD_COMMIT}
RUN echo "${BUILD_COMMIT}" > /app/BUILD_COMMIT

EXPOSE 8080

# Health via docker-compose; cmd từ compose ghi đè nếu phải.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
