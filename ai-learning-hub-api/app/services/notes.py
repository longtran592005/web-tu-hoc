"""Personal notes service: Markdown sanitization, word count, Vietnamese search."""

from __future__ import annotations

import re
import unicodedata

# Allowlist-based simple sanitizer for Markdown content to prevent HTML/XSS injection
DANGEROUS_PATTERNS = [
    re.compile(r"<\s*script[^>]*>.*?<\s*/\s*script\s*>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<\s*iframe[^>]*>.*?<\s*/\s*iframe\s*>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<\s*embed[^>]*>.*?", re.IGNORECASE),
    re.compile(r"<\s*object[^>]*>.*?", re.IGNORECASE),
    re.compile(r"javascript\s*:", re.IGNORECASE),
    re.compile(r"data\s*:\s*text/html", re.IGNORECASE),
    re.compile(r"on\w+\s*=", re.IGNORECASE),
]


def sanitize_markdown(content: str) -> str:
    """Sanitize raw Markdown to eliminate dangerous XSS constructs."""
    if not content:
        return ""
    sanitized = content
    for pattern in DANGEROUS_PATTERNS:
        sanitized = pattern.sub("", sanitized)
    return sanitized


def calculate_word_count(text: str) -> int:
    """Count non-whitespace words in text."""
    if not text:
        return 0
    return len(re.findall(r"\S+", text))


def remove_accents(text: str) -> str:
    """Remove Vietnamese accents and normalize to lowercase."""
    if not text:
        return ""
    text = text.replace("đ", "d").replace("Đ", "D")
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(c for c in normalized if not unicodedata.combining(c)).lower()


def text_matches_query(text: str, query: str) -> bool:
    """Check if query matches text case-insensitively and accent-insensitively."""
    if not query:
        return True
    if not text:
        return False
    norm_text = remove_accents(text)
    norm_query = remove_accents(query)
    return norm_query in norm_text
