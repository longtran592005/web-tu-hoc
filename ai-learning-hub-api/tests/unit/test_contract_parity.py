"""Kiểm thử tính toàn vẹn và đồng bộ của API_CONTRACT.md giữa 2 kho."""

import hashlib
from pathlib import Path


def test_api_contract_parity() -> None:
    """B2.0 Item 2: Đảm bảo docs/API_CONTRACT.md ở cả backend và frontend đồng nhất mã băm."""
    backend_contract = Path(__file__).resolve().parents[2] / "docs" / "API_CONTRACT.md"
    frontend_contract = (
        Path(__file__).resolve().parents[3] / "tuhoc-opencode" / "docs" / "API_CONTRACT.md"
    )

    assert backend_contract.exists(), f"Backend API_CONTRACT không tồn tại: {backend_contract}"
    assert frontend_contract.exists(), f"Frontend API_CONTRACT không tồn tại: {frontend_contract}"

    hash_backend = hashlib.sha256(backend_contract.read_bytes()).hexdigest()
    hash_frontend = hashlib.sha256(frontend_contract.read_bytes()).hexdigest()

    assert hash_backend == hash_frontend, (
        f"Lệch hợp đồng giữa backend và frontend!\n"
        f"Backend SHA256:  {hash_backend}\n"
        f"Frontend SHA256: {hash_frontend}"
    )
