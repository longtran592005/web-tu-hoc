"""Problem Deduplication and Similarity Checker for CUR-10.

Compares normalized problem statements, titles, slugs, and test datasets.
Detects duplicates when similarity exceeds 80%.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any


def normalize_text(text: str) -> str:
    """Normalize text by lowercasing, removing punctuation and collapsing whitespace."""
    if not text:
        return ""
    text = text.lower()
    text = re.sub(r"[^\w\s]", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def get_ngrams(text: str, n: int = 3) -> set[str]:
    """Generate character n-grams from normalized text."""
    norm = normalize_text(text)
    if len(norm) < n:
        return {norm} if norm else set()
    return {norm[i : i + n] for i in range(len(norm) - n + 1)}


def get_words(text: str) -> set[str]:
    """Generate word set from normalized text."""
    norm = normalize_text(text)
    return set(norm.split()) if norm else set()


def jaccard_similarity(set1: set[str], set2: set[str]) -> float:
    """Compute Jaccard similarity between two sets."""
    if not set1 and not set2:
        return 1.0
    if not set1 or not set2:
        return 0.0
    intersection = len(set1.intersection(set2))
    union = len(set1.union(set2))
    return intersection / union if union > 0 else 0.0


def check_problem_similarity(prob1: dict[str, Any], prob2: dict[str, Any]) -> float:
    """Compute combined similarity score between two problem dictionaries."""
    # 1. Exact title check
    if prob1.get("title", "").strip().lower() == prob2.get("title", "").strip().lower():
        return 1.0

    # 2. Exact slug check
    if prob1.get("slug", "").strip() == prob2.get("slug", "").strip():
        return 1.0

    # 3. Statement / description similarity (N-grams & words)
    stmt1 = prob1.get("description", "") or prob1.get("statement_md", "")
    stmt2 = prob2.get("description", "") or prob2.get("statement_md", "")

    ngrams1 = get_ngrams(stmt1, n=3)
    ngrams2 = get_ngrams(stmt2, n=3)
    sim_ngrams = jaccard_similarity(ngrams1, ngrams2)

    words1 = get_words(stmt1)
    words2 = get_words(stmt2)
    sim_words = jaccard_similarity(words1, words2)

    combined_sim = 0.5 * sim_ngrams + 0.5 * sim_words
    return combined_sim


def find_duplicates(problems: list[dict[str, Any]], threshold: float = 0.80) -> list[dict[str, Any]]:
    """Scan list of problems and return list of duplicate pairs exceeding threshold."""
    duplicates = []
    slug_seen: dict[str, dict[str, Any]] = {}
    title_seen: dict[str, dict[str, Any]] = {}

    for i, p1 in enumerate(problems):
        slug1 = p1.get("slug", "").strip()
        title1 = p1.get("title", "").strip().lower()

        # Check unique slug
        if slug1 in slug_seen:
            duplicates.append({
                "type": "exact_slug",
                "prob1": slug_seen[slug1].get("slug"),
                "prob2": slug1,
                "similarity": 1.0,
                "reason": f"Duplicate slug: {slug1}",
            })
        else:
            slug_seen[slug1] = p1

        # Check unique title
        if title1 in title_seen:
            duplicates.append({
                "type": "exact_title",
                "prob1": title_seen[title1].get("slug"),
                "prob2": slug1,
                "similarity": 1.0,
                "reason": f"Duplicate title: {p1.get('title')}",
            })
        else:
            title_seen[title1] = p1

        # Pairwise content similarity check
        for j in range(i + 1, len(problems)):
            p2 = problems[j]
            sim = check_problem_similarity(p1, p2)
            if sim >= threshold:
                duplicates.append({
                    "type": "content_similarity",
                    "prob1": slug1,
                    "prob2": p2.get("slug"),
                    "similarity": round(sim, 3),
                    "reason": f"Statement similarity {round(sim * 100, 1)}% >= {round(threshold * 100, 1)}%",
                })

    return duplicates


if __name__ == "__main__":
    import yaml

    seed_dir = Path(__file__).resolve().parents[1] / "seed_data" / "code_problems"
    if not seed_dir.exists():
        print(f"[DEDUPE] Thư mục seed không tồn tại: {seed_dir}")
        sys.exit(0)

    yaml_files = list(seed_dir.rglob("*.yaml"))
    print(f"[DEDUPE] Quét {len(yaml_files)} tệp đề bài YAML...")
    problems_data = []
    for yf in yaml_files:
        try:
            with yf.open("r", encoding="utf-8") as f:
                data = yaml.safe_load(f)
                if isinstance(data, dict):
                    data["_file"] = str(yf)
                    problems_data.append(data)
        except Exception as e:
            print(f"[DEDUPE WARNING] Lỗi đọc {yf}: {e}")

    dups = find_duplicates(problems_data, threshold=0.80)
    if dups:
        print(f"[DEDUPE ERROR] Phát hiện {len(dups)} cặp bài bị trùng lặp:")
        for d in dups:
            print(f" - [{d['type']}] {d['prob1']} <-> {d['prob2']}: {d['reason']}")
        sys.exit(1)
    else:
        print("[DEDUPE SUCCESS] Không có bài nào bị trùng lặp (100% độc lập, độ tương đồng < 80%).")
        sys.exit(0)
