"""Calendar service: RFC 5545 .ics generation and deadline summary calculation."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta, timezone
from typing import Any

VIETNAM_TZ = timezone(timedelta(hours=7))


def escape_ics_text(text: str) -> str:
    """Escape text according to RFC 5545 section 3.3.11."""
    if not text:
        return ""
    # Backslash must be escaped first
    text = text.replace("\\", "\\\\")
    text = text.replace(";", "\\;")
    text = text.replace(",", "\\,")
    return text.replace("\r\n", "\\n").replace("\n", "\\n")


def fold_line(line: str, max_octets: int = 75) -> str:
    """Fold lines longer than 75 octets per RFC 5545 section 3.1."""
    encoded = line.encode("utf-8")
    if len(encoded) <= max_octets:
        return line

    chunks: list[bytes] = []
    # First chunk can be up to max_octets
    limit = max_octets
    remaining = encoded

    first = True
    while remaining:
        if len(remaining) <= limit:
            chunks.append(remaining)
            break
        # Find safe UTF-8 split boundary <= limit
        split_point = limit
        while split_point > 0 and (remaining[split_point] & 0xC0) == 0x80:
            split_point -= 1
        if split_point == 0:
            split_point = limit
        chunks.append(remaining[:split_point])
        remaining = remaining[split_point:]
        if first:
            limit = max_octets - 1  # Subsequent folded lines start with a single whitespace
            first = False

    result_parts = [chunks[0].decode("utf-8")]
    for ch in chunks[1:]:
        result_parts.append(" " + ch.decode("utf-8"))
    return "\r\n".join(result_parts)


def format_ics_datetime(dt: datetime) -> str:
    """Format datetime to RFC 5545 local datetime string YYYYMMDDTHHMMSS."""
    dt_vn = dt.astimezone(VIETNAM_TZ) if dt.tzinfo is not None else dt
    return dt_vn.strftime("%Y%m%dT%H%M%S")


def generate_ics_calendar(
    events: list[dict[str, Any]], calendar_name: str = "Lịch học AI Learning Hub"
) -> str:
    """Generate RFC 5545 standard .ics file with Asia/Ho_Chi_Minh VTIMEZONE."""
    lines: list[str] = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//AI Learning Hub//Calendar 1.0//VI",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        fold_line(f"X-WR-CALNAME:{escape_ics_text(calendar_name)}"),
        "X-WR-TIMEZONE:Asia/Ho_Chi_Minh",
        "BEGIN:VTIMEZONE",
        "TZID:Asia/Ho_Chi_Minh",
        "BEGIN:STANDARD",
        "DTSTART:19700101T000000",
        "TZOFFSETFROM:+0700",
        "TZOFFSETTO:+0700",
        "TZNAME:+07",
        "END:STANDARD",
        "END:VTIMEZONE",
    ]

    now_str = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")

    for ev in events:
        event_id = str(ev.get("id", "event"))
        uid = f"{event_id}@tuhoc.edu.vn"
        title = escape_ics_text(str(ev.get("title", "")))
        desc = escape_ics_text(str(ev.get("description", "") or ""))
        loc = escape_ics_text(str(ev.get("location", "") or ""))

        start_dt: datetime = ev["start_at"]
        end_dt: datetime = ev["end_at"]

        lines.append("BEGIN:VEVENT")
        lines.append(fold_line(f"UID:{uid}"))
        lines.append(f"DTSTAMP:{now_str}")

        if ev.get("all_day"):
            # Date-only format
            lines.append(f"DTSTART;VALUE=DATE:{start_dt.strftime('%Y%m%d')}")
            lines.append(f"DTEND;VALUE=DATE:{end_dt.strftime('%Y%m%d')}")
        else:
            lines.append(f"DTSTART;TZID=Asia/Ho_Chi_Minh:{format_ics_datetime(start_dt)}")
            lines.append(f"DTEND;TZID=Asia/Ho_Chi_Minh:{format_ics_datetime(end_dt)}")

        lines.append(fold_line(f"SUMMARY:{title}"))
        if desc:
            lines.append(fold_line(f"DESCRIPTION:{desc}"))
        if loc:
            lines.append(fold_line(f"LOCATION:{loc}"))
        if ev.get("priority"):
            prio_val = (
                "1" if ev["priority"] == "urgent" else "3" if ev["priority"] == "high" else "5"
            )
            lines.append(f"PRIORITY:{prio_val}")
        lines.append("STATUS:CONFIRMED")
        lines.append("END:VEVENT")

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def compute_deadline_summary(
    events: list[dict[str, Any]], now: datetime | None = None
) -> dict[str, list[dict[str, Any]]]:
    """Classify events into today, tomorrow, thisWeek, overdue based on Vietnam time."""
    if now is None:
        now = datetime.now(UTC)

    now_vn = now.astimezone(VIETNAM_TZ)
    today_start = now_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = today_start + timedelta(days=1)
    tomorrow_end = today_end + timedelta(days=1)
    # End of current week (Sunday end)
    days_to_sunday = (6 - today_start.weekday()) % 7
    week_end = today_start + timedelta(days=days_to_sunday + 1)

    today_items: list[dict[str, Any]] = []
    tomorrow_items: list[dict[str, Any]] = []
    this_week_items: list[dict[str, Any]] = []
    overdue_items: list[dict[str, Any]] = []

    for ev in events:
        start_at: datetime = ev["start_at"]
        ev_vn = (
            start_at.astimezone(VIETNAM_TZ)
            if start_at.tzinfo
            else start_at.replace(tzinfo=VIETNAM_TZ)
        )
        is_completed = ev.get("completed", False)

        if ev_vn < today_start:
            if not is_completed:
                overdue_items.append(ev)
        elif today_start <= ev_vn < today_end:
            today_items.append(ev)
        elif today_end <= ev_vn < tomorrow_end:
            tomorrow_items.append(ev)
        elif tomorrow_end <= ev_vn < week_end:
            this_week_items.append(ev)

    return {
        "today": today_items,
        "tomorrow": tomorrow_items,
        "thisWeek": this_week_items,
        "overdue": overdue_items,
    }
