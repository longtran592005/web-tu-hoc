"""Kiểm tra tính đồng nhất (SHA-256 hash) của API_CONTRACT.md giữa hai kho."""

import hashlib
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
BACKEND_CONTRACT = BACKEND_ROOT / "docs" / "API_CONTRACT.md"
FRONTEND_CONTRACT = BACKEND_ROOT.parent / "tuhoc-opencode" / "docs" / "API_CONTRACT.md"


def get_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    if not BACKEND_CONTRACT.exists():
        print(f"LỖI: Không tìm thấy hợp đồng gốc tại {BACKEND_CONTRACT}", file=sys.stderr)
        return 1

    if not FRONTEND_CONTRACT.exists():
        print(f"CẢNH BÁO: Không tìm thấy bản sao frontend tại {FRONTEND_CONTRACT}", file=sys.stderr)
        return 1

    hash_backend = get_hash(BACKEND_CONTRACT)
    hash_frontend = get_hash(FRONTEND_CONTRACT)

    if hash_backend != hash_frontend:
        print("LỖI: API_CONTRACT.md giữa hai kho bị lệch mã băm SHA-256!", file=sys.stderr)
        print(f"  Backend:  {hash_backend}", file=sys.stderr)
        print(f"  Frontend: {hash_frontend}", file=sys.stderr)
        print("Vui lòng đồng bộ docs/API_CONTRACT.md từ backend sang frontend.", file=sys.stderr)
        return 1

    print(f"OK: API_CONTRACT.md đồng nhất giữa backend và frontend (SHA-256: {hash_backend})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
