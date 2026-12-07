"""Dịch vụ phân tích lớp học (Class Analytics) - TEACH-1.

Hàm thuần phía backend tính toán tổng quan học tập, phổ điểm, khái niệm hay sai,
và gom cụm chủ đề hỏi đáp (hoàn toàn ẩn danh, không lộ nội dung chat).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.services.early_warning import (
    RiskLevel,
    StudentRiskMetrics,
    assess_student_risk,
)


@dataclass
class ScoreHistogramBin:
    range: str
    min: float
    max: float
    count: int
    percent: float


@dataclass
class MissedConceptMetric:
    concept_id: str
    concept_name: str
    wrong_count: int
    total_attempts: int
    wrong_rate: float


@dataclass
class AiQuestionCluster:
    cluster: str
    count: int


@dataclass
class CourseProgressMetric:
    course_id: str
    course_name: str
    average_progress: float
    enrolled_count: int


def _avg(values: list[float]) -> float:
    if not values:
        return 0.0
    return round(sum(values) / len(values), 1)


def build_score_histogram(scores: list[float]) -> list[ScoreHistogramBin]:
    """Tạo histogram phổ điểm 4 mức.

    Hỗ trợ cả thang 10 (<5.0, 5.0-6.4, 6.5-7.9, 8.0-10.0) và thang 100 (<50, 50-69, 70-84, 85-100).
    Nếu tất cả điểm <= 10 (thang 10), hiển thị nhãn thang 10.
    Nếu có điểm > 10 (thang 100), tự động quy đổi hoặc chia dải theo thang 100.
    """
    total = len(scores)
    # Xác định thang điểm: nếu max score > 10 thì thang 100
    is_100_scale = any(s > 10.0 for s in scores)

    if is_100_scale:
        bins_def = [
            ("< 50", 0.0, 49.0),
            ("50 - 69", 50.0, 69.0),
            ("70 - 84", 70.0, 84.0),
            ("85 - 100", 85.0, 100.0),
        ]
    else:
        bins_def = [
            ("< 5.0", 0.0, 4.9),
            ("5.0 - 6.4", 5.0, 6.4),
            ("6.5 - 7.9", 6.5, 7.9),
            ("8.0 - 10.0", 8.0, 10.0),
        ]

    result: list[ScoreHistogramBin] = []
    for label, b_min, b_max in bins_def:
        cnt = sum(1 for s in scores if b_min <= s <= b_max)
        pct = round((cnt / total) * 100, 1) if total > 0 else 0.0
        result.append(
            ScoreHistogramBin(
                range=label,
                min=b_min,
                max=b_max,
                count=cnt,
                percent=pct,
            )
        )
    return result


def rank_top_missed_concepts(
    mistakes: list[dict[str, Any]], min_sample: int = 3
) -> list[MissedConceptMetric]:
    """Xếp hạng khái niệm hay làm sai sót, có lọc ngưỡng số mẫu tối thiểu."""
    if not mistakes:
        return []

    grouped: dict[str, dict[str, Any]] = {}
    for item in mistakes:
        cid = str(item.get("concept_id") or item.get("conceptId") or "")
        cname = str(item.get("concept_name") or item.get("conceptName") or "Khái niệm")
        is_corr = bool(item.get("is_correct") if "is_correct" in item else item.get("isCorrect"))

        if cid not in grouped:
            grouped[cid] = {"concept_name": cname, "total": 0, "wrong": 0}
        grouped[cid]["total"] += 1
        if not is_corr:
            grouped[cid]["wrong"] += 1

    results: list[MissedConceptMetric] = []
    for cid, data in grouped.items():
        if data["total"] >= min_sample:
            wrong_rate = round((data["wrong"] / data["total"]) * 100, 1)
            results.append(
                MissedConceptMetric(
                    concept_id=cid,
                    concept_name=data["concept_name"],
                    wrong_count=data["wrong"],
                    total_attempts=data["total"],
                    wrong_rate=wrong_rate,
                )
            )

    results.sort(key=lambda x: (x.wrong_rate, x.wrong_count), reverse=True)
    return results


# Danh sách mẫu từ khóa phân cụm chủ đề
AI_CLUSTER_KEYWORDS: list[tuple[str, re.Pattern[str]]] = [
    (
        "Cơ sở dữ liệu & SQL",
        re.compile(
            r"(sql|csdl|database|select|join|khóa|khoá|table|bảng|quan hệ|transaction|acid)",
            re.IGNORECASE,
        ),
    ),
    (
        "Cấu trúc dữ liệu & Thuật toán",
        re.compile(
            r"(thuật toán|giải thuật|cây|tree|đồ thị|graph|sort|sắp xếp|search|tìm kiếm|stack|queue|ngăn xếp|hàng đợi|băm|hash)",
            re.IGNORECASE,
        ),
    ),
    (
        "Lập trình & Cú pháp",
        re.compile(
            r"(cú pháp|syntax|hàm|function|biến|con trỏ|pointer|class|lớp|oop|python|c\+\+|java|javascript|mảng|array)",
            re.IGNORECASE,
        ),
    ),
    (
        "Hệ điều hành & Mạng",
        re.compile(
            r"(hđh|hệ điều hành|tiến trình|process|thread|luồng|deadlock|mạng|network|tcp|ip|bộ nhớ|memory|phân trang)",
            re.IGNORECASE,
        ),
    ),
]


def cluster_ai_questions(logs: list[dict[str, Any]]) -> list[AiQuestionCluster]:
    """Gom cụm câu hỏi AI theo chủ đề.

    NGUYÊN TẮC BẢO MẬT: TUYỆT ĐỐI ẨN DANH, CHỈ TRẢ VỀ TÊN CỤM VÀ SỐ LƯỢNG.
    KHÔNG BAO GIỜ TRẢ NỘI DUNG VĂN BẢN HỘI THOẠI AI CHO GIẢNG VIÊN.
    """
    if not logs:
        return []

    cluster_counts: dict[str, int] = {name: 0 for name, _ in AI_CLUSTER_KEYWORDS}
    other_count = 0

    for log in logs:
        text = str(
            log.get("prompt_preview") or log.get("promptPreview") or log.get("question") or ""
        ).strip()
        if not text:
            continue

        matched = False
        for name, pattern in AI_CLUSTER_KEYWORDS:
            if pattern.search(text):
                cluster_counts[name] += 1
                matched = True
                break
        if not matched:
            other_count += 1

    result: list[AiQuestionCluster] = []
    for name, cnt in cluster_counts.items():
        if cnt > 0:
            result.append(AiQuestionCluster(cluster=name, count=cnt))

    if other_count > 0:
        result.append(AiQuestionCluster(cluster="Hỏi đáp chung & Khác", count=other_count))

    result.sort(key=lambda c: c.count, reverse=True)
    return result


def aggregate_course_progress(students: list[dict[str, Any]]) -> list[CourseProgressMetric]:
    """Tổng hợp tiến độ học phần theo danh sách sinh viên."""
    progress_map: dict[str, dict[str, Any]] = {}

    for st in students:
        cps = st.get("course_progress") or st.get("courseProgress") or []
        for cp in cps:
            cid = str(cp.get("course_id") or cp.get("courseId") or "")
            cname = str(cp.get("course_name") or cp.get("courseName") or "Học phần")
            prog = float(cp.get("completed_percent") or cp.get("completedPercent") or 0.0)

            if cid not in progress_map:
                progress_map[cid] = {"course_name": cname, "total": 0.0, "count": 0}
            progress_map[cid]["total"] += prog
            progress_map[cid]["count"] += 1

    result: list[CourseProgressMetric] = []
    for cid, val in progress_map.items():
        cnt = val["count"]
        avg_prog = round(val["total"] / cnt, 1) if cnt > 0 else 0.0
        result.append(
            CourseProgressMetric(
                course_id=cid,
                course_name=val["course_name"],
                average_progress=avg_prog,
                enrolled_count=cnt,
            )
        )

    result.sort(key=lambda x: x.enrolled_count, reverse=True)
    return result


def analyze_class_dashboard(
    students: list[dict[str, Any]],
    ai_logs: list[dict[str, Any]] | None = None,
    concept_mistakes: list[dict[str, Any]] | None = None,
    options: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Tổng hợp toàn bộ chỉ số dashboard lớp học."""
    ai_logs = ai_logs or []
    concept_mistakes = concept_mistakes or []
    opts = options or {}
    min_sample = opts.get("min_sample_for_concept", 3)

    if not students:
        return {
            "total_students": 0,
            "active_students_7d": 0,
            "active_students_14d": 0,
            "active_students_30d": 0,
            "average_minutes_7d": 0.0,
            "average_minutes_30d": 0.0,
            "average_quiz_score": None,
            "score_histogram": [
                {"range": b.range, "min": b.min, "max": b.max, "count": 0, "percent": 0.0}
                for b in build_score_histogram([])
            ],
            "course_progress": [],
            "top_missed_concepts": [],
            "ai_question_clusters": [],
            "at_risk_count": 0,
            "risk_by_level": {"none": 0, "low": 0, "medium": 0, "high": 0},
            "students": [],
        }

    risk_counts: dict[RiskLevel, int] = {"none": 0, "low": 0, "medium": 0, "high": 0}
    active_7d = 0
    active_14d = 0
    active_30d = 0
    quiz_scores: list[float] = []
    student_rows: list[dict[str, Any]] = []

    for st in students:
        m = st.get("metrics")
        if isinstance(m, dict):
            s_metrics = StudentRiskMetrics(
                active_days_14=m.get("active_days_14") or m.get("activeDays14") or 0,
                total_events=m.get("total_events") or m.get("totalEvents") or 0,
                days_since_last_active=m.get("days_since_last_active")
                if "days_since_last_active" in m
                else m.get("daysSinceLastActive"),
                minutes_7d=m.get("minutes_7d") or m.get("minutes7d") or 0,
                minutes_7d_before=m.get("minutes_7d_before") or m.get("minutes7dBefore") or 0,
                quiz_avg_5=m.get("quiz_avg_5") if "quiz_avg_5" in m else m.get("quizAvg5"),
                quiz_avg_5_before=m.get("quiz_avg_5_before")
                if "quiz_avg_5_before" in m
                else m.get("quizAvg5Before"),
                quiz_attempts_14=m.get("quiz_attempts_14") or m.get("quizAttempts14") or 0,
                code_submissions_14=m.get("code_submissions_14") or m.get("codeSubmissions14") or 0,
                overdue_count=m.get("overdue_count") or m.get("overdueCount") or 0,
            )
        elif isinstance(m, StudentRiskMetrics):
            s_metrics = m
        else:
            s_metrics = StudentRiskMetrics()

        assessment = assess_student_risk(s_metrics)
        risk_counts[assessment.risk_level] += 1

        last_active = s_metrics.days_since_last_active
        if s_metrics.minutes_7d > 0 or (last_active is not None and last_active <= 7):
            active_7d += 1
        if s_metrics.active_days_14 >= 3 or (last_active is not None and last_active <= 14):
            active_14d += 1
        if s_metrics.total_events > 0 and (last_active is None or last_active <= 30):
            active_30d += 1

        if s_metrics.quiz_avg_5 is not None:
            quiz_scores.append(float(s_metrics.quiz_avg_5))

        student_rows.append(
            {
                "user_id": str(st.get("user_id") or st.get("userId") or ""),
                "full_name": str(st.get("full_name") or st.get("fullName") or ""),
                "student_code": str(st.get("student_code") or st.get("studentCode") or ""),
                "class_name": str(st.get("class_name") or st.get("className") or ""),
                "minutes_7d": s_metrics.minutes_7d,
                "minutes_30d": s_metrics.minutes_7d + s_metrics.minutes_7d_before,
                "quiz_avg_5": s_metrics.quiz_avg_5,
                "active_days_14": s_metrics.active_days_14,
                "risk_level": assessment.risk_level,
                "risk_reasons": [
                    {
                        "code": r.code,
                        "label": r.label,
                        "detail": r.detail,
                        "weight": r.weight,
                    }
                    for r in assessment.reasons
                ],
            }
        )

    avg_minutes_7d = _avg(
        [
            float(
                st.get("metrics", {}).get("minutes_7d", 0)
                if isinstance(st.get("metrics"), dict)
                else getattr(st.get("metrics", None), "minutes_7d", 0)
            )
            for st in students
        ]
    )
    avg_minutes_30d = _avg(
        [
            float(
                (
                    st.get("metrics", {}).get("minutes_7d", 0)
                    + st.get("metrics", {}).get("minutes_7d_before", 0)
                )
                if isinstance(st.get("metrics"), dict)
                else (
                    getattr(st.get("metrics", None), "minutes_7d", 0)
                    + getattr(st.get("metrics", None), "minutes_7d_before", 0)
                )
            )
            for st in students
        ]
    )
    avg_quiz = _avg(quiz_scores) if quiz_scores else None

    histogram = build_score_histogram(quiz_scores)
    top_missed = rank_top_missed_concepts(concept_mistakes, min_sample)
    clusters = cluster_ai_questions(ai_logs)
    course_prog = aggregate_course_progress(students)

    return {
        "total_students": len(students),
        "active_students_7d": active_7d,
        "active_students_14d": active_14d,
        "active_students_30d": active_30d,
        "average_minutes_7d": avg_minutes_7d,
        "average_minutes_30d": avg_minutes_30d,
        "average_quiz_score": avg_quiz,
        "score_histogram": [
            {
                "range": b.range,
                "min": b.min,
                "max": b.max,
                "count": b.count,
                "percent": b.percent,
            }
            for b in histogram
        ],
        "course_progress": [
            {
                "course_id": p.course_id,
                "course_name": p.course_name,
                "average_progress": p.average_progress,
                "enrolled_count": p.enrolled_count,
            }
            for p in course_prog
        ],
        "top_missed_concepts": [
            {
                "concept_id": c.concept_id,
                "concept_name": c.concept_name,
                "wrong_count": c.wrong_count,
                "total_attempts": c.total_attempts,
                "wrong_rate": c.wrong_rate,
            }
            for c in top_missed
        ],
        "ai_question_clusters": [{"cluster": cl.cluster, "count": cl.count} for cl in clusters],
        "at_risk_count": risk_counts["high"] + risk_counts["medium"],
        "risk_by_level": dict(risk_counts),
        "students": student_rows,
    }
