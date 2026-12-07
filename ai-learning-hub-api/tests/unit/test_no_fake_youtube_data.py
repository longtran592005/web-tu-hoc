"""Test bảo vệ: Đảm bảo không còn bất kỳ hàm tính thời lượng băm, số lượng video bịa hoặc chuỗi mặc định giả nào trong mã chạy thật (app/)."""

from pathlib import Path

from app.services.youtube import parse_iso8601_duration

APP_DIR = Path(__file__).resolve().parent.parent.parent / "app"


def test_no_calculate_server_duration_in_app() -> None:
    """Không được có hàm hoặc lời gọi calculate_server_duration trong toàn bộ app/."""
    for py_file in APP_DIR.rglob("*.py"):
        content = py_file.read_text(encoding="utf-8")
        assert "calculate_server_duration" not in content, (
            f"Tìm thấy calculate_server_duration trong {py_file}"
        )


def test_no_ord_hash_in_youtube_service() -> None:
    """Không được dùng ord() để băm thời lượng trong app/services/youtube.py."""
    youtube_service_file = APP_DIR / "services" / "youtube.py"
    assert youtube_service_file.exists()
    content = youtube_service_file.read_text(encoding="utf-8")
    assert "ord(" not in content, "Tìm thấy ord() trong app/services/youtube.py"


def test_no_fake_youtube_creator_or_playlist_defaults() -> None:
    """Không được dùng các chuỗi bịa 'YouTube Creator' hoặc danh sách cố định range(3)."""
    youtube_service_file = APP_DIR / "services" / "youtube.py"
    content = youtube_service_file.read_text(encoding="utf-8")
    assert "YouTube Creator" not in content, "Tìm thấy 'YouTube Creator' trong app/services/youtube.py"
    assert "range(3)" not in content, "Tìm thấy range(3) trong app/services/youtube.py"


def test_youtube_iso8601_parser_real_cases() -> None:
    """Kiểm tra parser ISO 8601 với các định dạng thực tế."""
    assert parse_iso8601_duration("PT7M53S") == 473
    assert parse_iso8601_duration("PT1H2M3S") == 3723
    assert parse_iso8601_duration("PT45S") == 45
    assert parse_iso8601_duration("P0D") == 0
    assert parse_iso8601_duration("P1DT2H") == 86400 + 7200
    assert parse_iso8601_duration("") == 0
