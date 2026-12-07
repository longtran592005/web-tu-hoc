"""CUR-13 1.4: Validate CTĐT YAML (credits sums, prerequisite integrity, DAG acyclicity, elective bounds)."""

from __future__ import annotations

import sys
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_YAML = ROOT / "seed_data" / "ctdt" / "dhtb_cntt.yaml"


def validate_ctdt_data(data: dict[str, Any]) -> tuple[list[str], dict[str, Any]]:
    errors: list[str] = []
    courses: list[dict[str, Any]] = data.get("courses", [])
    by_code = {c["course_code"]: c for c in courses}

    m4_req_credits = sum(c["credits_total"] for c in courses if c["block"] == "M4" and c["requirement"] == "required")
    m5_req_credits = sum(c["credits_total"] for c in courses if c["block"] == "M5" and c["requirement"] == "required")
    grad_credits = sum(c["credits_total"] for c in courses if c["block"] == "graduation" and c["requirement"] == "graduation")

    if m4_req_credits != 42:
        errors.append(f"M4 required credits expected 42, got {m4_req_credits}")
    if m5_req_credits != 10:
        errors.append(f"M5 required credits expected 10, got {m5_req_credits}")
    if grad_credits != 10:
        errors.append(f"Graduation credits expected 10, got {grad_credits}")

    # Prerequisite existence + DAG acyclicity (Kahn's algorithm)
    adj: dict[str, list[str]] = defaultdict(list)
    indegree: dict[str, int] = {code: 0 for code in by_code}
    for c in courses:
        for req in c.get("prerequisites", []):
            if req not in by_code:
                errors.append(f"Missing prerequisite '{req}' referenced by '{c['course_code']}'")
            else:
                adj[req].append(c["course_code"])
                indegree[c["course_code"]] += 1

    q = deque([code for code, deg in indegree.items() if deg == 0])
    visited = 0
    while q:
        u = q.popleft()
        visited += 1
        for v in adj[u]:
            indegree[v] -= 1
            if indegree[v] == 0:
                q.append(v)

    if visited != len(by_code):
        errors.append(f"Prerequisite graph contains a cycle (visited {visited}/{len(by_code)})")

    # Elective group bounds
    groups = {g["code"]: g for g in data.get("elective_groups", [])}
    for gcode, g in groups.items():
        members = [c for c in courses if c.get("elective_group") == gcode]
        if len(members) < g["pick_count"]:
            errors.append(f"Elective group {gcode} has {len(members)} courses < pick_count {g['pick_count']}")
        sorted_cr = sorted(c["credits_total"] for c in members)
        min_possible = sum(sorted_cr[: g["pick_count"]])
        max_possible = sum(sorted_cr[-g["pick_count"] :])
        if g["credits_min"] > min_possible or g["credits_max"] < max_possible:
            errors.append(
                f"Elective group {gcode} bounds [{g['credits_min']}, {g['credits_max']}] do not cover [{min_possible}, {max_possible}]"
            )

    summary = {
        "total_courses": len(courses),
        "in_scope": sum(1 for c in courses if c["is_in_scope"]),
        "out_of_scope": sum(1 for c in courses if not c["is_in_scope"]),
        "m4_required_credits": m4_req_credits,
        "m5_required_credits": m5_req_credits,
        "graduation_credits": grad_credits,
        "acyclic": visited == len(by_code),
        "elective_groups": {
            gc: {
                "pick_count": g["pick_count"],
                "credits_min": g["credits_min"],
                "credits_max": g["credits_max"],
                "member_count": sum(1 for c in courses if c.get("elective_group") == gc),
            }
            for gc, g in groups.items()
        },
    }
    return errors, summary


def main() -> None:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_YAML
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    errors, summary = validate_ctdt_data(data)
    print("VALIDATION SUMMARY:", summary)
    if errors:
        for e in errors:
            print("ERROR:", e, file=sys.stderr)
        sys.exit(1)
    print("validate_ctdt: PASS (0 errors)")


if __name__ == "__main__":
    main()
