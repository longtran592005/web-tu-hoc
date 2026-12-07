FROM python:3.11-alpine

# Install nodejs, sqlite, procps, gcc, musl-dev for Python, JS, SQL, C execution
RUN apk add --no-cache \
    nodejs \
    sqlite \
    procps \
    gcc \
    musl-dev

# Non-root unprivileged sandbox user
RUN addgroup -g 1000 sandbox && adduser -u 1000 -G sandbox -D -s /bin/sh sandbox

WORKDIR /home/sandbox
COPY runner_server.py /home/sandbox/runner_server.py

USER sandbox
EXPOSE 8000

CMD ["python", "runner_server.py"]
