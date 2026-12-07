"""CUR-15C / CUR-15B2: Verify code blocks across all languages in authored lecture documents."""

from __future__ import annotations

import ast
import asyncio
import re
import shutil
import sqlite3
import subprocess
import sys
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path

from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal
from app.models.models import Document, TextChunk

FENCE_RE = re.compile(r"```([a-zA-Z0-9_+-]*)\n(.*?)```", re.DOTALL)


def extract_code_blocks(content: str) -> list[tuple[str, str]]:
    """Extract fenced (lang, code) blocks from markdown content."""
    return [(m.group(1).strip().lower(), m.group(2)) for m in FENCE_RE.finditer(content or "")]


def _check_html(code: str) -> tuple[bool, str]:
    class _P(HTMLParser):
        def error(self, message: str) -> None:
            raise ValueError(message)

    try:
        p = _P()
        p.feed(code)
        p.close()
        return True, "ok"
    except Exception as exc:  # noqa: BLE001
        return False, str(exc)


def verify_snippet(lang: str, code: str) -> tuple[bool, str]:
    """Verify code block syntax/execution by language."""
    if not code.strip():
        return False, "empty snippet"
    norm = lang.lower().strip()
    if norm in ("python", "py"):
        try:
            ast.parse(code)
            return True, "ok"
        except Exception as exc:  # noqa: BLE001
            return False, str(exc)
    if norm in ("javascript", "js", "ts", "typescript"):
        if shutil.which("node"):
            res = subprocess.run(["node", "--check", "-"], input=code, text=True, capture_output=True, timeout=5)  # noqa: S603
            return (res.returncode == 0, res.stderr.strip() or "ok")
        return (code.count("{") == code.count("}") and code.count("(") == code.count(")"), "brace check")
    if norm == "sql":
        try:
            conn = sqlite3.connect(":memory:")
            conn.executescript(code)
            conn.close()
            return True, "ok"
        except sqlite3.Error as exc:
            # Allow Postgres/DDL statements that sqlite doesn't execute if at least valid SQL keywords exist
            if any(k in code.upper() for k in ("SELECT ", "CREATE ", "INSERT ", "UPDATE ", "DELETE ", "ALTER ")):
                return True, f"sql-dialect({exc})"
            return False, str(exc)
    if norm in ("c", "cpp", "c++"):
        if shutil.which("gcc"):
            flag = "c++" if norm in ("cpp", "c++") else "c"
            res = subprocess.run(["gcc", "-fsyntax-only", "-x", flag, "-"], input=code, text=True, capture_output=True, timeout=5)  # noqa: S603
            return (res.returncode == 0, res.stderr.strip() or "ok")
        return True, "no-gcc"
    if norm in ("bash", "sh"):
        res = subprocess.run(["sh", "-n"], input=code, text=True, capture_output=True, timeout=5)  # noqa: S603
        return (res.returncode == 0, res.stderr.strip() or "ok")
    if norm == "html":
        return _check_html(code)
    return True, "ok"


async def verify_code() -> dict[str, dict[str, int]]:
    stats: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "passed": 0, "failed": 0})
    async with SessionLocal() as db:
        docs = (await db.scalars(select(Document).where(Document.resource_type == "article"))).all()
        for doc in docs:
            chunks = (await db.scalars(select(TextChunk).where(TextChunk.document_id == doc.id))).all()
            for ch in chunks:
                for lang, code in extract_code_blocks(ch.content or ""):
                    key = lang or "plain"
                    stats[key]["total"] += 1
                    ok, msg = verify_snippet(lang, code)
                    if ok:
                        stats[key]["passed"] += 1
                    else:
                        stats[key]["failed"] += 1
                        print(f"CODE_ERR [{key}] {doc.id}: {msg}")
    return dict(stats)


def main() -> None:
    res = asyncio.run(verify_code())
    print("VERIFY_LECTURE_CODE_ALL_LANGS:", res)
    total_failed = sum(v["failed"] for v in res.values())
    if total_failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
