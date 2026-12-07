#!/usr/bin/env bash
# AI Learning Hub Restore Script (Linux / Production)
set -eo pipefail

if [ -z "$1" ]; then
    echo "Usage: $0 <path-to-alh_backup_*.tar.gz>"
    exit 1
fi

ARCHIVE="$1"
echo "[INFO] Running AI Learning Hub restore from $ARCHIVE..."
python3 scripts/restore.py "$ARCHIVE"
echo "[SUCCESS] Restore completed."
