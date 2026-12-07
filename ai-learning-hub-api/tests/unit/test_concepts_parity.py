"""Kiểm thử tính nhất quán của seed concepts giữa backend và frontend (76 khái niệm)."""

import json
from pathlib import Path


def test_concepts_count_is_76() -> None:
    """B2.0 Item 1: Đảm bảo có đúng 76 khái niệm theo API_CONTRACT và seed_data."""
    backend_seed = Path(__file__).resolve().parents[2] / "seed_data" / "concepts.json"
    assert backend_seed.exists(), f"Không tìm thấy {backend_seed}"

    with backend_seed.open(encoding="utf-8") as f:
        concepts = json.load(f)

    assert len(concepts) == 76, f"Kỳ vọng 76 khái niệm nhưng có {len(concepts)}"

    # Kiểm tra tính duy nhất của ID và Slug
    ids = [c["id"] for c in concepts]
    slugs = [c["slug"] for c in concepts]
    assert len(ids) == len(set(ids)), "Có ID khái niệm bị trùng lặp"
    assert len(slugs) == len(set(slugs)), "Có Slug khái niệm bị trùng lặp"

    # Kiểm tra cpt_ai_llm có mặt
    llm = next((c for c in concepts if c["id"] == "cpt_ai_llm"), None)
    assert llm is not None, "cpt_ai_llm không có trong seed_data/concepts.json"
    assert llm["courseId"] == "crs_ai"
