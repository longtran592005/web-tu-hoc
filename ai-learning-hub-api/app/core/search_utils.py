"""Shared Vietnamese accent-insensitive search utilities (Python & PostgreSQL alh_unaccent)."""

from __future__ import annotations

import unicodedata
from typing import Any

from sqlalchemy import func


def normalize_vn(text: str | None) -> str:
    """Lowercase and strip Vietnamese diacritics (including đ/Đ -> d/D)."""
    if not text:
        return ""
    s = text.replace("đ", "d").replace("Đ", "D")
    nfd = unicodedata.normalize("NFD", s)
    stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return unicodedata.normalize("NFC", stripped).lower().strip()


def escape_like(value: str) -> str:
    """Escape SQL LIKE wildcards (%, _, \\) safely."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def sql_ilike_unaccent(column: Any, query: str) -> Any:
    """Build a parameterized PostgreSQL alh_unaccent(col) LIKE %norm% expression."""
    norm = escape_like(normalize_vn(query))
    return func.alh_unaccent(column).like(f"%{norm}%", escape="\\")
