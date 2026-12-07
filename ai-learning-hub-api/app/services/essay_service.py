"""Domain service for essay assignments, rubric grading, precheck, and plagiarism check."""

from __future__ import annotations

import math
import re
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import (
    EssayAssignmentRecord,
    EssaySubmissionRecord,
)


def validate_rubric_criteria(criteria: list[dict[str, Any]]) -> tuple[bool, str | None]:  # noqa: PLR0911
    """Validate rubric criteria: names non-empty, weights > 0, total weight == 100%."""
    if not criteria:
        return False, "Rubric cần có ít nhất một tiêu chí."

    total_weight = 0.0
    names = set()

    for idx, c in enumerate(criteria, 1):
        name = str(c.get("name", "")).strip()
        if not name:
            return False, f"Tiêu chí {idx}: tên không được để trống."
        if name.lower() in names:
            return False, f"Tiêu chí {idx}: tên '{name}' bị trùng lặp."
        names.add(name.lower())

        weight = float(c.get("weight", 0))
        if weight <= 0:
            return False, f"Tiêu chí {idx}: trọng số phải lớn hơn 0."
        total_weight += weight

        max_pts = float(c.get("maxPoints", 0))
        if max_pts <= 0:
            return False, f"Tiêu chí {idx}: điểm tối đa phải lớn hơn 0."

    if abs(total_weight - 100.0) > 0.01:
        return False, f"Tổng trọng số các tiêu chí phải bằng 100% (hiện tại là {total_weight}%)."

    return True, None


def compute_word_count(text: str) -> int:
    """Count words in Markdown text, ignoring code blocks and Markdown syntax."""
    clean = re.sub(r"```[\s\S]*?```", "", text)
    clean = re.sub(r"`[^`]*`", "", clean)
    clean = re.sub(r"#+ ", "", clean)
    words = re.findall(r"\w+", clean, re.UNICODE)
    return len(words)


def extract_ngrams(text: str, n: int = 4) -> set[str]:
    """Extract character or word n-grams for plagiarism comparison."""
    words = [w.lower() for w in re.findall(r"\w+", text, re.UNICODE)]
    if len(words) < n:
        return set(words)
    return {" ".join(words[i : i + n]) for i in range(len(words) - n + 1)}


def calculate_jaccard_similarity(set_a: set[str], set_b: set[str]) -> float:
    """Compute Jaccard similarity between two sets of n-grams."""
    if not set_a or not set_b:
        return 0.0
    inter = len(set_a.intersection(set_b))
    union = len(set_a.union(set_b))
    return round((inter / union) * 100.0, 1) if union > 0 else 0.0


def run_essay_precheck(
    content: str,
    assignment: EssayAssignmentRecord,
) -> dict[str, Any]:
    """Rule-based free precheck: word count, required keywords, sections, references."""
    word_count = compute_word_count(content)
    checks: list[dict[str, Any]] = []

    # 1. Length check
    min_w = assignment.word_limit_min
    max_w = assignment.word_limit_max
    len_passed = min_w <= word_count <= max_w
    checks.append(
        {
            "id": "chk_length",
            "category": "length",
            "label": f"Số lượng từ ({min_w} - {max_w} từ)",
            "passed": len_passed,
            "detail": f"Bài viết hiện có {word_count} từ ({'đạt' if len_passed else 'chưa đạt'}).",
            "weight": 25,
            "score": 25 if len_passed else 10,
        }
    )

    # 2. Required keywords
    keywords = assignment.required_keywords or []
    content_lower = content.lower()
    matched_kw = [kw for kw in keywords if kw.lower() in content_lower]
    kw_passed = len(matched_kw) >= len(keywords) * 0.7 if keywords else True
    checks.append(
        {
            "id": "chk_keywords",
            "category": "keywords",
            "label": "Từ khoá chuyên ngành",
            "passed": kw_passed,
            "detail": f"Đã tìm thấy {len(matched_kw)}/{len(keywords)} từ khoá yêu cầu.",
            "weight": 25,
            "score": 25 if kw_passed else int(25 * (len(matched_kw) / max(1, len(keywords)))),
        }
    )

    # 3. Required sections (e.g. Mở bài, Thân bài, Kết luận)
    sections = assignment.required_sections or ["Mở đầu", "Nội dung chính", "Kết luận"]
    found_sections = [sec for sec in sections if sec.lower() in content_lower]
    sec_passed = len(found_sections) >= len(sections)
    checks.append(
        {
            "id": "chk_structure",
            "category": "structure",
            "label": "Bố cục các phần bắt buộc",
            "passed": sec_passed,
            "detail": f"Đã bao gồm {len(found_sections)}/{len(sections)} phần mục chính.",
            "weight": 25,
            "score": 25 if sec_passed else 15,
        }
    )

    # 4. References check
    ref_matches = re.findall(r"\[\d+\]|tài liệu tham khảo|tham khảo", content_lower)
    ref_passed = len(ref_matches) >= assignment.min_references
    checks.append(
        {
            "id": "chk_references",
            "category": "references",
            "label": "Nguồn trích dẫn & tham chiếu",
            "passed": ref_passed,
            "detail": f"Tìm thấy {len(ref_matches)} dấu hiệu trích dẫn (yêu cầu tối thiểu {assignment.min_references}).",
            "weight": 25,
            "score": 25 if ref_passed else 10,
        }
    )

    passed_count = sum(1 for c in checks if c["passed"])
    total_score = sum(c["score"] for c in checks)
    suggested_score = round((total_score / 100.0) * assignment.max_score, 1)

    return {
        "wordCount": word_count,
        "checks": checks,
        "passedCount": passed_count,
        "totalCount": len(checks),
        "score": total_score,
        "suggestedScore": suggested_score,
        "ranAt": datetime.now(UTC).isoformat(),
    }


async def detect_plagiarism(
    db: AsyncSession,
    assignment_id: uuid.UUID,
    content: str,
    exclude_sub_id: uuid.UUID | None = None,
) -> float:
    """Compare content n-grams against other submissions of the same assignment."""
    current_ngrams = extract_ngrams(content, n=4)
    if not current_ngrams:
        return 0.0

    stmt = select(EssaySubmissionRecord).where(
        EssaySubmissionRecord.assignment_id == assignment_id,
    )
    if exclude_sub_id:
        stmt = stmt.where(EssaySubmissionRecord.id != exclude_sub_id)

    other_subs = (await db.scalars(stmt)).all()
    max_similarity = 0.0

    for sub in other_subs:
        other_ngrams = extract_ngrams(sub.content_markdown, n=4)
        sim = calculate_jaccard_similarity(current_ngrams, other_ngrams)
        max_similarity = max(max_similarity, sim)

    return max_similarity


async def calculate_rubric_total_score(
    rubric: list[dict[str, Any]],
    scores: list[dict[str, Any]],
    max_assignment_score: float = 10.0,
) -> float:
    """Calculate weighted final score based on rubric criteria weights and earned points."""
    weight_map = {
        c["id"]: (float(c.get("weight", 0)), float(c.get("maxPoints", 1))) for c in rubric
    }
    total_score = 0.0

    for sc in scores:
        crit_id = sc.get("criterionId")
        earned = float(sc.get("points", 0))
        if crit_id in weight_map:
            weight, max_pts = weight_map[crit_id]
            # Proportion earned in this criterion
            prop = min(1.0, max(0.0, earned / max_pts)) if max_pts > 0 else 0.0
            # Contribution to overall 100% scale
            total_score += prop * weight

    # Scale to assignment max_score
    return round((total_score / 100.0) * max_assignment_score, 2)


def compute_distribution_stats(scores: list[float]) -> dict[str, Any]:
    """Calculate mean, median, stddev, and histogram for a list of scores."""
    if not scores:
        return {
            "count": 0,
            "mean": 0.0,
            "median": 0.0,
            "stddev": 0.0,
            "min": 0.0,
            "max": 0.0,
            "histogram": [
                {"range": "0-2", "count": 0},
                {"range": "2-4", "count": 0},
                {"range": "4-6", "count": 0},
                {"range": "6-8", "count": 0},
                {"range": "8-10", "count": 0},
            ],
        }

    s_sorted = sorted(scores)
    n = len(s_sorted)
    mean = sum(s_sorted) / n
    median = s_sorted[n // 2] if n % 2 != 0 else (s_sorted[n // 2 - 1] + s_sorted[n // 2]) / 2.0
    variance = sum((x - mean) ** 2 for x in s_sorted) / n
    stddev = math.sqrt(variance)

    # 5-bin histogram (0-2, 2-4, 4-6, 6-8, 8-10)
    bins = [0, 0, 0, 0, 0]
    for sc in s_sorted:
        if sc < 2.0:
            bins[0] += 1
        elif sc < 4.0:
            bins[1] += 1
        elif sc < 6.0:
            bins[2] += 1
        elif sc < 8.0:
            bins[3] += 1
        else:
            bins[4] += 1

    return {
        "count": n,
        "mean": round(mean, 2),
        "median": round(median, 2),
        "stddev": round(stddev, 2),
        "min": round(s_sorted[0], 2),
        "max": round(s_sorted[-1], 2),
        "histogram": [
            {"range": "0 - 2", "count": bins[0]},
            {"range": "2 - 4", "count": bins[1]},
            {"range": "4 - 6", "count": bins[2]},
            {"range": "6 - 8", "count": bins[3]},
            {"range": "8 - 10", "count": bins[4]},
        ],
    }
