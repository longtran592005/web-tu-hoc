#!/usr/bin/env bash
# AI Learning Hub Backup Script (Linux / Production)
set -eo pipefail

BACKUP_DIR="${1:-data/backups}"
mkdir -p "$BACKUP_DIR"

echo "[INFO] Running AI Learning Hub backup to $BACKUP_DIR..."
python3 scripts/backup.py --dest "$BACKUP_DIR"
echo "[SUCCESS] Backup completed."
