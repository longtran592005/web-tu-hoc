"""C3: Lập lịch ôn tập trộn (Interleaved Review) theo khái niệm: flashcard + quiz + code."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ReviewUnit:
    modality: str  # flashcard | quiz | code
    item_id: str
    title: str
    concept_id: str | None
    priority: float
    href: str


def build_interleaved_review(
    flashcards: list[ReviewUnit],
    quizzes: list[ReviewUnit],
    code_problems: list[ReviewUnit],
    *,
    max_items: int = 8,
) -> list[dict[str, Any]]:
    """Trộn xen kẽ flashcard → quiz → code (round-robin theo priority) để tăng nhớ sâu."""
    buckets = [
        sorted(flashcards, key=lambda x: x.priority, reverse=True),
        sorted(quizzes, key=lambda x: x.priority, reverse=True),
        sorted(code_problems, key=lambda x: x.priority, reverse=True),
    ]
    result: list[dict[str, Any]] = []
    idx = 0
    while len(result) < max_items and any(buckets):
        b = buckets[idx % len(buckets)]
        idx += 1
        if not b:
            continue
        unit = b.pop(0)
        result.append({
            "order": len(result) + 1,
            "modality": unit.modality,
            "itemId": unit.item_id,
            "title": unit.title,
            "conceptId": unit.concept_id,
            "priority": round(unit.priority, 3),
            "href": unit.href,
        })
    return result
