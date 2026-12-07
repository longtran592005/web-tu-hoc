"""CUR-14 B1 & D2: Verify seed_demo/seed are blocked in production while seed_content runs in production."""

from __future__ import annotations

from pathlib import Path

from scripts.seed_content import _validate_quiz_question

ROOT = Path(__file__).resolve().parents[2]


def test_demo_seed_scripts_guard_production() -> None:
    for rel in ("scripts/seed.py", "scripts/seed_demo.py", "scripts/seed_adapt_data.py", "scripts/seed_sample_bfast.py"):
        text = (ROOT / rel).read_text(encoding="utf-8")
        assert "is_production" in text or 'environment == "production"' in text, (
            f"{rel} must block execution in production!"
        )


def test_seed_content_allows_production_and_validates_quiz() -> None:
    text = (ROOT / "scripts/seed_content.py").read_text(encoding="utf-8")
    assert "is_production" not in text
    assert 'environment == "production"' not in text
    assert "approved=False" in text

    ok, _ = _validate_quiz_question(
        {
            "options": [
                {"id": "1", "label": "A", "isCorrect": True},
                {"id": "2", "label": "B", "isCorrect": False},
                {"id": "3", "label": "C", "isCorrect": False},
                {"id": "4", "label": "D", "isCorrect": False},
            ],
            "correct_answer_text": "A",
            "explanation": "Giải thích hợp lệ",
        }
    )
    assert ok is True

    bad, _ = _validate_quiz_question(
        {
            "options": [
                {"id": "1", "label": "A", "isCorrect": True},
                {"id": "2", "label": "A", "isCorrect": False},
                {"id": "3", "label": "C", "isCorrect": False},
                {"id": "4", "label": "D", "isCorrect": False},
            ],
            "correct_answer_text": "A",
            "explanation": "Trùng lựa chọn",
        }
    )
    assert bad is False
