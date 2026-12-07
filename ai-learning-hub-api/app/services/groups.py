"""Study groups service: moderation and buddy matching algorithm."""

from __future__ import annotations

import unicodedata
from typing import Any

BANNED_WORDS = [
    "spam",
    "scam",
    "hack diem",
    "mua diem",
    "mua bai",
    "copy bai",
    "cuc bai",
    "tang huy hieu",
    "viet hack",
    "ma gia",
    "tu chui",
    "dcm",
    "vl",
    "cc",
    "dmm",
]


def remove_accents(text: str) -> str:
    """Normalize text by removing accents for moderation checks."""
    if not text:
        return ""
    text = text.replace("đ", "d").replace("Đ", "D")
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(c for c in normalized if not unicodedata.combining(c)).lower()


def contains_banned_words(text: str) -> bool:
    """Check if text contains banned Vietnamese words or spam terms."""
    if not text:
        return False
    norm = f" {remove_accents(text)} "
    return any(f" {bw} " in norm or bw in norm for bw in BANNED_WORDS)


def calculate_buddy_match_score(
    student_a_mastery: dict[str, float],
    student_b_mastery: dict[str, float],
    student_a_courses: set[str],
    student_b_courses: set[str],
    student_a_study_hour: int = 20,
    student_b_study_hour: int = 20,
) -> dict[str, Any]:
    """Pure buddy matching algorithm.

    1. Mastery complementarity:
       Concept where A is weak (< 0.6) and B is strong (>= 0.7) -> B can help A.
       Concept where B is weak (< 0.6) and A is strong (>= 0.7) -> A can help B.
    2. Common courses: Jaccard similarity of enrolled courses.
    3. Study schedule similarity: hour distance.
    """
    # 1. Complementarity
    all_concepts = set(student_a_mastery.keys()) | set(student_b_mastery.keys())
    b_helps_a: list[str] = []
    a_helps_b: list[str] = []

    for c in all_concepts:
        m_a = student_a_mastery.get(c, 0.5)
        m_b = student_b_mastery.get(c, 0.5)
        if m_a < 0.6 and m_b >= 0.7:
            b_helps_a.append(c)
        elif m_b < 0.6 and m_a >= 0.7:
            a_helps_b.append(c)

    complement_count = len(b_helps_a) + len(a_helps_b)
    # Normalize complementarity score up to 50%
    complement_score = min(0.5, complement_count * 0.15)

    # 2. Common courses
    if student_a_courses and student_b_courses:
        intersection = student_a_courses & student_b_courses
        union = student_a_courses | student_b_courses
        course_score = (len(intersection) / len(union)) * 0.35 if union else 0.0
    else:
        course_score = 0.0

    # 3. Schedule similarity (up to 15%)
    hour_diff = abs(student_a_study_hour - student_b_study_hour)
    schedule_score = max(0.0, 0.15 - (hour_diff * 0.03))

    total_score = min(1.0, complement_score + course_score + schedule_score)
    match_percentage = round(total_score * 100, 1)

    return {
        "matchPercentage": match_percentage,
        "score": round(total_score, 3),
        "bHelpsA": b_helps_a,
        "aHelpsB": a_helps_b,
        "commonCourses": list(student_a_courses & student_b_courses),
        "scheduleSimilarity": round(schedule_score / 0.15, 2) if schedule_score > 0 else 0.0,
    }
