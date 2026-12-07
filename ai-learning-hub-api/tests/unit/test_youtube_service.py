"""Unit tests cho module app.services.youtube (YT-FIX)."""

import json
import re
import urllib.error
from io import BytesIO

import pytest

from app.services.youtube import (
    YouTubeError,
    extract_youtube_id,
    extract_youtube_playlist_id,
    fetch_youtube_api_playlist,
    fetch_youtube_api_video,
    fetch_youtube_preview,
    get_youtube_status,
    parse_iso8601_duration,
    parse_youtube_url_meta,
    validate_youtube_url_safety,
)


def test_parse_iso8601_duration() -> None:
    """Kiểm tra parser thời lượng ISO 8601 sang giây."""
    assert parse_iso8601_duration("PT1H2M3S") == 3723
    assert parse_iso8601_duration("PT15M33S") == 933
    assert parse_iso8601_duration("PT45S") == 45
    assert parse_iso8601_duration("PT3M15S") == 195
    assert parse_iso8601_duration("PT1H") == 3600
    assert parse_iso8601_duration("PT2M") == 120
    assert parse_iso8601_duration("P1DT2H") == 93600
    assert parse_iso8601_duration("") == 0
    assert parse_iso8601_duration("invalid") == 0


def test_parse_youtube_url_meta_variants() -> None:
    """Kiểm tra trích xuất metadata từ >= 10 dạng URL YouTube khác nhau."""
    # 1. Standard watch
    meta1 = parse_youtube_url_meta("https://www.youtube.com/watch?v=zOjov-2OZ0E")
    assert meta1["video_id"] == "zOjov-2OZ0E"
    assert meta1["playlist_id"] is None
    assert meta1["start_seconds"] is None

    # 2. Short youtu.be
    meta2 = parse_youtube_url_meta("https://youtu.be/zOjov-2OZ0E")
    assert meta2["video_id"] == "zOjov-2OZ0E"
    assert meta2["playlist_id"] is None

    # 3. Embed with time
    meta3 = parse_youtube_url_meta("https://www.youtube.com/embed/zOjov-2OZ0E?t=90s")
    assert meta3["video_id"] == "zOjov-2OZ0E"
    assert meta3["start_seconds"] == 90

    # 4. Pure playlist
    meta4 = parse_youtube_url_meta("https://www.youtube.com/playlist?list=PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz")
    assert meta4["video_id"] is None
    assert meta4["playlist_id"] == "PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz"

    # 5. Video in playlist
    meta5 = parse_youtube_url_meta(
        "https://www.youtube.com/watch?v=zOjov-2OZ0E&list=PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz"
    )
    assert meta5["video_id"] == "zOjov-2OZ0E"
    assert meta5["playlist_id"] == "PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz"

    # 6. Shorts
    meta6 = parse_youtube_url_meta("https://www.youtube.com/shorts/zOjov-2OZ0E")
    assert meta6["video_id"] == "zOjov-2OZ0E"

    # 7. Live
    meta7 = parse_youtube_url_meta("https://www.youtube.com/live/zOjov-2OZ0E")
    assert meta7["video_id"] == "zOjov-2OZ0E"

    # 8. Time formats (1m30s, 1h2m3s, raw numbers)
    meta8a = parse_youtube_url_meta("https://www.youtube.com/watch?v=zOjov-2OZ0E&t=1m30s")
    assert meta8a["start_seconds"] == 90
    meta8b = parse_youtube_url_meta("https://www.youtube.com/watch?v=zOjov-2OZ0E&start=120")
    assert meta8b["start_seconds"] == 120
    meta8c = parse_youtube_url_meta("https://www.youtube.com/watch?v=zOjov-2OZ0E&t=1h2m3s")
    assert meta8c["start_seconds"] == 3723

    # 9. Raw 11-char ID
    meta9 = parse_youtube_url_meta("zOjov-2OZ0E")
    assert meta9["video_id"] == "zOjov-2OZ0E"

    # 10. Mobile and music domains
    meta10 = parse_youtube_url_meta("https://m.youtube.com/watch?v=zOjov-2OZ0E")
    assert meta10["video_id"] == "zOjov-2OZ0E"


def test_ssrf_validation() -> None:
    """Kiểm tra chặn URL SSRF độc hại."""
    invalid_urls = [
        "http://127.0.0.1:8080/watch?v=12345678901",
        "http://169.254.169.254/watch?v=12345678901",
        "file:///etc/passwd",
        "gopher://127.0.0.1:6379/_",
        "http://evil-youtube.com/watch?v=12345678901",
        "https://notyoutube.com/watch?v=12345678901",
    ]
    for url in invalid_urls:
        with pytest.raises(ValueError):
            validate_youtube_url_safety(url)


def test_extract_helpers_compatibility() -> None:
    """Kiểm tra các hàm extract_youtube_id và extract_youtube_playlist_id giữ tương thích."""
    assert extract_youtube_id("https://www.youtube.com/watch?v=zOjov-2OZ0E") == "zOjov-2OZ0E"
    assert extract_youtube_playlist_id("https://www.youtube.com/playlist?list=PL1234567890") == "PL1234567890"
    assert extract_youtube_id("http://attacker.com/watch?v=zOjov-2OZ0E") is None
    assert extract_youtube_playlist_id("http://attacker.com/playlist?list=PL1234567890") is None


def test_fetch_youtube_api_playlist_pagination_and_filtering(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fixture JSON Data API kiểm tra: phân trang > 50 video, lọc video riêng tư/xóa, và trạng thái embeddable."""
    # Tạo 60 items qua 2 trang (trang 1: 50 items, trang 2: 10 items)
    page1_items = [
        {
            "snippet": {
                "title": f"Video {i}" if i != 5 else "Private video",
                "resourceId": {"videoId": f"vid_{i:07d}"},
            },
            "contentDetails": {"videoId": f"vid_{i:07d}"},
        }
        for i in range(50)
    ]
    page2_items = [
        {
            "snippet": {
                "title": f"Video {i}" if i != 55 else "Deleted video",
                "resourceId": {"videoId": f"vid_{i:07d}"},
            },
            "contentDetails": {"videoId": f"vid_{i:07d}"},
        }
        for i in range(50, 60)
    ]

    class MockResp:
        def __init__(self, data: dict):
            self.data = data
            self.status = 200

        def read(self) -> bytes:
            return json.dumps(self.data).encode("utf-8")

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

    def mock_urlopen(req, *args, **kwargs):
        url = req.full_url if hasattr(req, "full_url") else str(req)
        if "playlists?" in url:
            body = {
                "items": [
                    {
                        "snippet": {"title": "Khóa học Test", "channelTitle": "Kênh Chuẩn"},
                        "contentDetails": {"itemCount": 60},
                    }
                ]
            }
        elif "playlistItems?" in url:
            if "pageToken=token_page_2" in url:
                body = {"items": page2_items}
            else:
                body = {"items": page1_items, "nextPageToken": "token_page_2"}
        elif "videos?" in url:
            ids_match = re.search(r"id=([^&]+)", url)
            ids = ids_match.group(1).split(",") if ids_match else []
            body = {
                "items": [
                    {
                        "id": vid,
                        "contentDetails": {"duration": "PT5M30S"},
                        "status": {"embeddable": vid != "vid_0000002"},
                    }
                    for vid in ids
                ]
            }
        else:
            body = {}
        return MockResp(body)

    monkeypatch.setattr("urllib.request.urlopen", mock_urlopen)

    res = fetch_youtube_api_playlist("PL_test_pagination", api_key="AIzaTestKeyMockValid", max_items=100)
    assert res is not None
    assert res["isPlaylist"] is True
    assert res["title"] == "Khóa học Test"
    assert res["channelTitle"] == "Kênh Chuẩn"
    # Tổng 60 items - 2 video bị lọc (1 Private video, 1 Deleted video) = 58 items
    assert len(res["items"]) == 58
    assert res["items"][0]["durationSeconds"] == 330
    # Video 2 không cho nhúng
    item2 = next(it for it in res["items"] if it["videoId"] == "vid_0000002")
    assert item2["embeddable"] is False


def test_youtube_error_on_bad_key_and_quota(monkeypatch: pytest.MonkeyPatch) -> None:
    """Kiểm tra xử lý lỗi API: khóa sai (YOUTUBE_API_KEY_INVALID) và hết quota (YOUTUBE_QUOTA_EXCEEDED)."""
    # 1. Khóa sai -> 400 keyInvalid
    def mock_bad_key(req, *args, **kwargs):
        err_body = json.dumps({
            "error": {"errors": [{"reason": "keyInvalid"}], "message": "API key not valid"}
        }).encode("utf-8")
        raise urllib.error.HTTPError(
            req.full_url, 400, "Bad Request", {}, BytesIO(err_body)
        )

    monkeypatch.setattr("urllib.request.urlopen", mock_bad_key)
    with pytest.raises(YouTubeError) as exc_info:
        fetch_youtube_api_video("dQw4w9WgXcQ", "bad_key")
    assert exc_info.value.code == "YOUTUBE_API_KEY_INVALID"

    # 2. Hết quota -> 403 quotaExceeded
    def mock_quota(req, *args, **kwargs):
        err_body = json.dumps({
            "error": {"errors": [{"reason": "quotaExceeded"}], "message": "Quota exceeded"}
        }).encode("utf-8")
        raise urllib.error.HTTPError(
            req.full_url, 403, "Forbidden", {}, BytesIO(err_body)
        )

    monkeypatch.setattr("urllib.request.urlopen", mock_quota)
    with pytest.raises(YouTubeError) as exc_info2:
        fetch_youtube_api_video("dQw4w9WgXcQ", "valid_key_exceeded")
    assert exc_info2.value.code == "YOUTUBE_QUOTA_EXCEEDED"


def test_playlist_unavailable_when_both_sources_fail(monkeypatch: pytest.MonkeyPatch) -> None:
    """Khi cả API v3 và yt-dlp đều không lấy được danh sách playlist -> ném PLAYLIST_UNAVAILABLE."""
    monkeypatch.setattr("app.core.config.settings.youtube_api_key", "")
    monkeypatch.setattr("app.services.youtube.fetch_youtube_ytdlp_playlist", lambda *args, **kwargs: None)

    with pytest.raises(YouTubeError) as exc:
        fetch_youtube_preview("https://www.youtube.com/playlist?list=PL_non_existent_pl")
    assert exc.value.code == "PLAYLIST_UNAVAILABLE"


def test_youtube_status_endpoint_structure() -> None:
    """Kiểm tra cấu trúc và bảo mật của hàm get_youtube_status()."""
    status = get_youtube_status()
    assert "apiKeyConfigured" in status
    assert "ytDlpAvailable" in status
    assert "lastSuccessAt" in status
    # Tuyệt đối không có trường key nào
    assert "key" not in status
    assert "apiKey" not in status
