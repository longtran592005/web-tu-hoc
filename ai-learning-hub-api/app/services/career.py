"""Cố vấn nghề nghiệp theo luật (mốc 4, mục 6) — logic thuần, không gọi AI.

Chuyển đổi từ src/lib/career.ts.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

CareerTrackId = Literal[
    "frontend",
    "backend",
    "fullstack",
    "mobile",
    "ai-ml",
    "data-engineer",
    "devops",
    "testing",
    "security",
    "game-dev",
    "embedded",
]

DemandLevel = Literal["low", "medium", "high", "very-high"]
Confidence = Literal["low", "medium", "high"]


@dataclass
class CareerTrack:
    id: str
    name: str
    description: str
    icon: str | None = None
    color_hex: str | None = None
    core_skills: list[str] = field(default_factory=list)
    salary_range: str | None = None
    demand_level: DemandLevel = "high"
    typical_roles: list[str] = field(default_factory=list)


@dataclass
class MissingSkill:
    skill: str
    gap_level: Literal["low", "medium", "high"]
    concept_ids: list[str]


@dataclass
class CareerMatch:
    track_id: str
    track_name: str
    description: str
    fit_score: int
    interest_score: int
    mastery_score: int
    reasons: list[str]
    missing_skills: list[MissingSkill]
    color_hex: str = "#2563eb"
    icon: str = "briefcase"
    demand_level: DemandLevel = "high"


def compute_interest_scores(
    questions: list[dict[str, Any]],
    answers: list[dict[str, Any]],
) -> dict[str, int]:
    """Điểm sở thích 0-100 cho từng hướng (chuẩn hoá theo hướng cao nhất)."""
    raw: dict[str, float] = {}

    # Khởi tạo 0 cho mọi track xuất hiện trong options
    for q in questions:
        for opt in q.get("options", []):
            weights = opt.get("weight", {})
            for track_id in weights:
                raw[track_id] = raw.get(track_id, 0.0)

    ans_map = {a.get("question_id") or a.get("questionId"): a for a in answers}

    for q in questions:
        qid = q.get("id")
        ans = ans_map.get(qid)
        if not ans:
            continue

        q_type = q.get("type", "single")
        scale = max(0, min(5, ans.get("scale", 3))) if q_type == "scale" else None
        factor = 1.0 if scale is None else scale / 3.0

        vals = ans.get("values")
        if not vals:
            val = ans.get("value") or ans.get("selectedOption")
            vals = [val] if val is not None else []

        if q_type == "scale" and not vals:
            vals = [opt.get("value") for opt in q.get("options", [])]

        for val in vals:
            opt = next((o for o in q.get("options", []) if o.get("value") == val), None)
            if not opt:
                continue
            for track_id, w in opt.get("weight", {}).items():
                raw[track_id] = raw.get(track_id, 0.0) + (float(w) * factor)

    max_val = max(raw.values()) if raw else 0.0
    if max_val <= 0:
        return dict.fromkeys(raw.keys(), 0)

    return {k: round((v / max_val) * 100) for k, v in raw.items()}


def compute_mastery_scores(
    required_concepts_by_track: dict[str, list[str]],
    mastery: dict[str, Any],
    metrics: dict[str, Any] | None = None,
) -> dict[str, int]:
    """Điểm năng lực 0-100 cho từng hướng dựa trên mức thành thạo khái niệm yêu cầu."""
    metrics_score = 0
    if metrics:
        sm = float(metrics.get("study_minutes") or metrics.get("studyMinutes", 0))
        cs = float(metrics.get("code_solved") or metrics.get("codeSolved", 0))
        metrics_score = min(100, round((sm / 600.0) * 50 + (cs / 50.0) * 50))

    result: dict[str, int] = {}
    for track_id, concept_ids in required_concepts_by_track.items():
        if not concept_ids:
            result[track_id] = metrics_score
            continue

        total = 0.0
        for cid in concept_ids:
            m_val = mastery.get(cid)
            score = float(m_val.get("score", 0.0)) if isinstance(m_val, dict) else 0.0
            total += score

        avg = total / len(concept_ids)
        if metrics:
            result[track_id] = round(avg * 0.85 + metrics_score * 0.15)
        else:
            result[track_id] = round(avg)

    return result


def gap_level_of(score: float) -> Literal["low", "medium", "high"]:
    if score < 25:
        return "high"
    if score < 55:
        return "medium"
    return "low"


def missing_skills_for(
    required_concept_ids: list[str],
    concepts: list[dict[str, Any]],
    mastery: dict[str, Any],
) -> list[MissingSkill]:
    """Kỹ năng còn thiếu của một hướng nghề, xếp theo mức thiếu hụt."""
    c_map = {c.get("id"): c for c in concepts}
    missing: list[tuple[MissingSkill, float]] = []

    for cid in required_concept_ids:
        m_val = mastery.get(cid)
        score = float(m_val.get("score", 0.0)) if isinstance(m_val, dict) else 0.0
        if score >= 75:  # Vững -> bỏ qua
            continue

        c = c_map.get(cid, {})
        name = c.get("name", cid)
        g_lvl = gap_level_of(score)
        ms = MissingSkill(skill=name, gap_level=g_lvl, concept_ids=[cid])
        missing.append((ms, score))

    # Sắp theo điểm tăng dần (thiếu nhiều nhất lên trước)
    missing.sort(key=lambda item: item[1])
    return [item[0] for item in missing]


def build_career_matches(
    questions: list[dict[str, Any]],
    answers: list[dict[str, Any]],
    tracks: Sequence[dict[str, Any] | CareerTrack],
    concepts: list[dict[str, Any]],
    required_concepts_by_track: dict[str, list[str]],
    mastery: dict[str, Any],
    metrics: dict[str, Any] | None = None,
) -> list[CareerMatch]:
    """Chấm điểm và xếp hạng hướng nghề."""
    interest_scores = compute_interest_scores(questions, answers)
    mastery_scores = compute_mastery_scores(required_concepts_by_track, mastery, metrics)

    matches: list[CareerMatch] = []

    for tr in tracks:
        tid = tr.id if isinstance(tr, CareerTrack) else tr.get("id", "")
        tname = tr.name if isinstance(tr, CareerTrack) else tr.get("name", "")
        tdesc = tr.description if isinstance(tr, CareerTrack) else tr.get("description", "")
        demand = (
            tr.demand_level
            if isinstance(tr, CareerTrack)
            else tr.get("demand_level") or tr.get("demandLevel", "high")
        )
        color = (
            tr.color_hex
            if isinstance(tr, CareerTrack)
            else tr.get("color_hex") or tr.get("colorHex", "#2563eb")
        )
        icon = tr.icon if isinstance(tr, CareerTrack) else tr.get("icon", "briefcase")

        i_score = interest_scores.get(tid, 0)
        m_score = mastery_scores.get(tid, 0)
        fit = round(i_score * 0.45 + m_score * 0.55)

        reasons: list[str] = []
        if demand in ("very-high", "high"):
            reasons.append("Nhu cầu tuyển dụng trong ngành rất cao cho vị trí này.")
        if i_score >= 70:
            reasons.append(f"Khớp {i_score}% với sở thích và phong cách làm việc từ bài khảo sát.")
        if m_score >= 60:
            reasons.append(f"Bạn đã có nền tảng vững ({m_score}%) ở các khái niệm then chốt.")

        req_ids = required_concepts_by_track.get(tid, [])
        m_skills = missing_skills_for(req_ids, concepts, mastery)

        matches.append(
            CareerMatch(
                track_id=tid,
                track_name=tname,
                description=tdesc,
                fit_score=fit,
                interest_score=i_score,
                mastery_score=m_score,
                reasons=reasons,
                missing_skills=m_skills,
                color_hex=str(color or "#2563eb"),
                icon=str(icon or "briefcase"),
                demand_level=demand,
            )
        )

    # Sắp xếp theo điểm phù hợp giảm dần
    matches.sort(key=lambda m: m.fit_score, reverse=True)
    return matches


def top_match(matches: list[CareerMatch]) -> CareerMatch | None:
    return matches[0] if matches else None


def confidence_label(matches: list[CareerMatch]) -> Confidence:
    if not matches:
        return "low"
    first = matches[0].fit_score if matches else 0
    second = matches[1].fit_score if len(matches) > 1 else 0
    if first - second >= 15:
        return "high"
    if first >= 50:
        return "medium"
    return "low"
