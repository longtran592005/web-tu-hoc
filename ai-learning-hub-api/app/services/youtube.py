"""Dịch vụ xử lý link YouTube, trích xuất dữ liệu và preview playlist với dữ liệu thật.

Hỗ trợ 3 tầng dữ liệu theo thứ tự ưu tiên:
1. YouTube Data API v3 (nếu có YOUTUBE_API_KEY): phân trang đầy đủ, batch videos.list lấy thời lượng chuẩn.
2. yt-dlp (nếu không có khóa API hoặc khóa gặp sự cố): trích xuất flat-playlist và dump-json không qua shell.
3. Fallback an toàn:
   - Video đơn: oEmbed lấy tiêu đề và kênh thật, thời lượng để None (duration_unverified).
   - Playlist: ném lỗi PLAYLIST_UNAVAILABLE có thông báo rõ ràng, tuyệt đối không bịa số hoặc danh sách giả.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from typing import Any

from app.core.config import settings

logger = logging.getLogger(__name__)

ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "music.youtube.com",
}

YOUTUBE_PATTERNS = [
    r"(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?(?:.*&)?v=([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?(?:www\.)?youtube\.com\/live\/([a-zA-Z0-9_-]{11})",
    r"^([a-zA-Z0-9_-]{11})$",
]

# Bộ nhớ đệm cục bộ với TTL 3600 giây (1 giờ)
_IN_MEMORY_PREVIEW_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 3600.0

# Thời điểm gọi API/yt-dlp thành công gần nhất
_STATUS_STATE: dict[str, str | None] = {"last_success_at": None}


class YouTubeError(Exception):
    """Lỗi xử lý YouTube với mã lỗi và thông điệp chuẩn hóa."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _mark_success() -> None:
    _STATUS_STATE["last_success_at"] = datetime.now(UTC).isoformat()


def validate_youtube_url_safety(url_or_id: str) -> None:
    """Xác thực URL YouTube an toàn, chặn mọi hình thức tấn công SSRF."""
    text = url_or_id.strip()
    if re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", text):
        return
    parsed = urllib.parse.urlparse(text)
    if parsed.scheme:
        if parsed.scheme.lower() not in ("http", "https"):
            raise ValueError(f"Giao thức '{parsed.scheme}' không hợp lệ cho YouTube.")
        host = (parsed.hostname or "").lower()
        if host not in ALLOWED_YOUTUBE_HOSTS:
            raise ValueError(f"Tên miền '{host}' không phải YouTube hợp lệ.")


def _parse_time_param(raw: str) -> int | None:
    """Chuyển tham số thời gian t hoặc start thành số giây."""
    text = raw.strip().lower()
    if not text:
        return None
    if text.isdigit():
        return int(text)
    match = re.match(r"^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$", text)
    if match and any(match.groups()):
        hours = int(match.group(1) or 0)
        minutes = int(match.group(2) or 0)
        seconds = int(match.group(3) or 0)
        return hours * 3600 + minutes * 60 + seconds
    return None


def parse_youtube_url_meta(url: str) -> dict[str, Any]:
    """Phân tích URL YouTube hỗ trợ đầy đủ 5 biến thể, trích xuất video_id, playlist_id và start_seconds."""
    validate_youtube_url_safety(url)
    text = url.strip()

    result: dict[str, Any] = {
        "video_id": None,
        "playlist_id": None,
        "start_seconds": None,
        "is_pure_playlist": False,
    }

    if re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", text):
        result["video_id"] = text
        return result

    if not text.startswith("http://") and not text.startswith("https://"):
        text = f"https://{text}"

    parsed = urllib.parse.urlparse(text)
    query_params = urllib.parse.parse_qs(parsed.query)

    time_val = query_params.get("t", [None])[0] or query_params.get("start", [None])[0]
    if time_val:
        result["start_seconds"] = _parse_time_param(time_val)

    list_val = query_params.get("list", [None])[0]
    if list_val and re.fullmatch(r"^[a-zA-Z0-9_-]+$", list_val):
        result["playlist_id"] = list_val

    host = (parsed.hostname or "").lower()
    if host == "youtu.be":
        clean_path = parsed.path.lstrip("/").split("/")[0]
        if clean_path and re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", clean_path):
            result["video_id"] = clean_path
    elif parsed.path == "/playlist":
        result["is_pure_playlist"] = True
    else:
        v_param = query_params.get("v", [None])[0]
        if v_param and re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", v_param):
            result["video_id"] = v_param
        else:
            path_parts = [p for p in parsed.path.split("/") if p]
            if len(path_parts) >= 2 and path_parts[0] in ("embed", "shorts", "live", "v"):
                candidate = path_parts[1]
                if re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", candidate):
                    result["video_id"] = candidate

    return result


def extract_youtube_id(url_or_id: str) -> str | None:
    """Trích xuất ID video YouTube 11 ký tự từ URL hoặc chuỗi."""
    try:
        meta = parse_youtube_url_meta(url_or_id)
        return meta.get("video_id")
    except ValueError:
        return None


def extract_youtube_playlist_id(url_or_id: str) -> str | None:
    """Trích xuất playlist ID từ URL YouTube."""
    try:
        meta = parse_youtube_url_meta(url_or_id)
        return meta.get("playlist_id")
    except ValueError:
        return None


def parse_iso8601_duration(duration_str: str) -> int:
    """Chuyển chuỗi ISO 8601 duration (ví dụ: PT1H2M10S, PT7M53S, PT45S, P0D) thành số giây."""
    if not duration_str:
        return 0
    pattern = r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$"
    match = re.match(pattern, duration_str)
    if not match:
        return 0
    days = int(match.group(1) or 0)
    hours = int(match.group(2) or 0)
    minutes = int(match.group(3) or 0)
    seconds = int(match.group(4) or 0)
    return days * 86400 + hours * 3600 + minutes * 60 + seconds


def check_ytdlp_available() -> bool:
    """Kiểm tra yt-dlp có sẵn trong môi trường thực thi."""
    try:
        res = subprocess.run(  # nosec B603
            [sys.executable, "-m", "yt_dlp", "--version"],
            capture_output=True,
            timeout=5,
            check=False,
        )
        return res.returncode == 0
    except Exception:
        return False


def get_youtube_status() -> dict[str, Any]:
    """Trả thông tin trạng thái tích hợp YouTube (tuyệt đối không lộ khóa)."""
    return {
        "apiKeyConfigured": bool(settings.youtube_api_key),
        "ytDlpAvailable": check_ytdlp_available(),
        "lastSuccessAt": _STATUS_STATE["last_success_at"],
    }


# =====================================================================
# TẦNG 1: YOUTUBE DATA API V3
# =====================================================================

def _handle_api_http_error(err: urllib.error.HTTPError, resource_name: str) -> None:
    """Xử lý lỗi HTTP từ Google API và chuẩn hóa mã lỗi."""
    try:
        body = json.loads(err.read().decode("utf-8"))
        errors = body.get("error", {}).get("errors", [])
        reasons = [e.get("reason", "") for e in errors]
        msg = body.get("error", {}).get("message", "")
        if "keyInvalid" in reasons or "API key not valid" in msg:
            raise YouTubeError(
                "YOUTUBE_API_KEY_INVALID",
                "Khóa YouTube API không hợp lệ hoặc đã bị vô hiệu hóa.",
                status_code=400,
            )
        if "quotaExceeded" in reasons or "dailyLimitExceeded" in reasons:
            raise YouTubeError(
                "YOUTUBE_QUOTA_EXCEEDED",
                "Đã vượt quá hạn ngạch YouTube Data API trong ngày.",
                status_code=429,
            )
    except (json.JSONDecodeError, UnicodeDecodeError):
        pass

    if err.code == 403:
        raise YouTubeError("YOUTUBE_QUOTA_EXCEEDED", "Lỗi phân quyền hoặc hạn ngạch YouTube Data API.", 403)
    if err.code == 400:
        raise YouTubeError("YOUTUBE_API_KEY_INVALID", "Yêu cầu YouTube API không hợp lệ hoặc khóa sai.", 400)
    logger.warning("YouTube API error (%d) for %s: %s", err.code, resource_name, err.reason)


def fetch_youtube_api_video(
    video_id: str, api_key: str, timeout_seconds: float = 6.0
) -> dict[str, Any] | None:
    """Gọi YouTube Data API v3 videos.list để lấy dữ liệu thực và duration chính xác."""
    if not api_key:
        return None
    url = f"https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id={video_id}&key={api_key}"
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 (compatible; AI-Learning-Hub/1.0)"},
        )
        with urllib.request.urlopen(req, timeout=timeout_seconds) as response:  # nosec B310
            if response.status == 200:
                payload = json.loads(response.read().decode("utf-8"))
                items = payload.get("items", [])
                if not items:
                    return None
                item = items[0]
                snippet = item.get("snippet", {})
                content = item.get("contentDetails", {})
                status = item.get("status", {})
                duration_sec = parse_iso8601_duration(content.get("duration", ""))
                channel = snippet.get("channelTitle", "")
                thumbs = snippet.get("thumbnails", {})
                thumb_url = (
                    thumbs.get("high", {}).get("url")
                    or thumbs.get("medium", {}).get("url")
                    or thumbs.get("default", {}).get("url")
                    or f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"
                )
                _mark_success()
                return {
                    "videoId": video_id,
                    "title": snippet.get("title", ""),
                    "channelTitle": channel,
                    "authorName": channel,
                    "authorUrl": f"https://www.youtube.com/channel/{snippet.get('channelId', '')}" if snippet.get("channelId") else "",
                    "thumbnailUrl": thumb_url,
                    "durationSeconds": duration_sec if duration_sec > 0 else None,
                    "description": snippet.get("description", ""),
                    "publishedAt": snippet.get("publishedAt", ""),
                    "embeddable": status.get("embeddable", True),
                    "isPlaylist": False,
                    "items": [],
                }
    except urllib.error.HTTPError as err:
        _handle_api_http_error(err, f"video:{video_id}")
    except Exception as exc:
        logger.warning("YouTube Data API videos.list error for %s: %s", video_id, exc)
    return None


def fetch_youtube_api_playlist(
    playlist_id: str,
    api_key: str,
    max_items: int = 300,
    timeout_seconds: float = 8.0,
) -> dict[str, Any] | None:
    """Lấy danh sách video thật từ YouTube Data API v3 có phân trang đầy đủ tới trần max_items."""
    if not api_key:
        return None

    # 1. Lấy thông tin tổng quan playlist
    pl_url = f"https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&id={playlist_id}&key={api_key}"
    playlist_title = ""
    channel_title = ""
    thumb_url = ""
    try:
        req = urllib.request.Request(
            pl_url,
            headers={"User-Agent": "Mozilla/5.0 (compatible; AI-Learning-Hub/1.0)"},
        )
        with urllib.request.urlopen(req, timeout=timeout_seconds) as response:  # nosec B310
            if response.status == 200:
                pl_data = json.loads(response.read().decode("utf-8"))
                pl_items = pl_data.get("items", [])
                if not pl_items:
                    return None
                snippet = pl_items[0].get("snippet", {})
                playlist_title = snippet.get("title", "")
                channel_title = snippet.get("channelTitle", "")
                thumbs = snippet.get("thumbnails", {})
                thumb_url = (
                    thumbs.get("high", {}).get("url")
                    or thumbs.get("medium", {}).get("url")
                    or thumbs.get("default", {}).get("url")
                    or ""
                )
    except urllib.error.HTTPError as err:
        _handle_api_http_error(err, f"playlist:{playlist_id}")
        return None
    except Exception as exc:
        logger.warning("YouTube Data API playlists.list error for %s: %s", playlist_id, exc)
        return None

    # 2. Phân trang playlistItems.list tới hết hoặc trần max_items
    raw_items: list[dict[str, Any]] = []
    page_token: str | None = None

    while len(raw_items) < max_items:
        page_size = min(50, max_items - len(raw_items))
        items_url = (
            f"https://www.googleapis.com/youtube/v3/playlistItems"
            f"?part=snippet,contentDetails&playlistId={playlist_id}&maxResults={page_size}&key={api_key}"
        )
        if page_token:
            items_url += f"&pageToken={page_token}"

        try:
            req = urllib.request.Request(
                items_url,
                headers={"User-Agent": "Mozilla/5.0 (compatible; AI-Learning-Hub/1.0)"},
            )
            with urllib.request.urlopen(req, timeout=timeout_seconds) as response:  # nosec B310
                if response.status == 200:
                    data = json.loads(response.read().decode("utf-8"))
                    new_items = data.get("items", [])
                    if not new_items:
                        break
                    raw_items.extend(new_items)
                    page_token = data.get("nextPageToken")
                    if not page_token:
                        break
                else:
                    break
        except urllib.error.HTTPError as err:
            _handle_api_http_error(err, f"playlistItems:{playlist_id}")
            break
        except Exception as exc:
            logger.warning("YouTube Data API playlistItems error for %s: %s", playlist_id, exc)
            break

    if not raw_items:
        return None

    # 3. Lọc ID video thật (bỏ video riêng tư / đã xóa)
    valid_raw_items: list[dict[str, Any]] = []
    video_ids: list[str] = []
    for it in raw_items:
        snip = it.get("snippet", {})
        title = snip.get("title", "")
        if title in ("Private video", "Deleted video"):
            continue
        v_id = (
            it.get("contentDetails", {}).get("videoId")
            or snip.get("resourceId", {}).get("videoId")
        )
        if v_id and re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", v_id):
            valid_raw_items.append(it)
            video_ids.append(v_id)

    # 4. Batch query videos.list theo từng lô 50 để lấy duration và trạng thái embeddable
    durations_map: dict[str, int] = {}
    embeddable_map: dict[str, bool] = {}

    for i in range(0, len(video_ids), 50):
        batch = video_ids[i : i + 50]
        batch_ids = ",".join(batch)
        batch_url = (
            f"https://www.googleapis.com/youtube/v3/videos"
            f"?part=contentDetails,status&id={batch_ids}&key={api_key}"
        )
        try:
            req = urllib.request.Request(
                batch_url,
                headers={"User-Agent": "Mozilla/5.0 (compatible; AI-Learning-Hub/1.0)"},
            )
            with urllib.request.urlopen(req, timeout=timeout_seconds) as response:  # nosec B310
                if response.status == 200:
                    v_data = json.loads(response.read().decode("utf-8"))
                    for v_item in v_data.get("items", []):
                        vid = v_item.get("id")
                        dur_str = v_item.get("contentDetails", {}).get("duration", "")
                        durations_map[vid] = parse_iso8601_duration(dur_str)
                        embeddable_map[vid] = v_item.get("status", {}).get("embeddable", True)
        except Exception as exc:
            logger.warning("Batch videos.list error for chunk %d: %s", i, exc)

    items: list[dict[str, Any]] = []
    for it in valid_raw_items:
        snip = it.get("snippet", {})
        v_id = (
            it.get("contentDetails", {}).get("videoId")
            or snip.get("resourceId", {}).get("videoId")
        )
        item_title = snip.get("title", "")
        thumbs = snip.get("thumbnails", {})
        item_thumb = (
            thumbs.get("high", {}).get("url")
            or thumbs.get("medium", {}).get("url")
            or thumbs.get("default", {}).get("url")
            or f"https://img.youtube.com/vi/{v_id}/hqdefault.jpg"
        )
        dur = durations_map.get(v_id, 0)
        items.append(
            {
                "videoId": v_id,
                "title": item_title,
                "thumbnailUrl": item_thumb,
                "durationSeconds": dur if dur > 0 else None,
                "embeddable": embeddable_map.get(v_id, True),
            }
        )

    first_vid = items[0]["videoId"] if items else None
    first_thumb = items[0]["thumbnailUrl"] if items else thumb_url
    first_dur = items[0]["durationSeconds"] if items else None

    _mark_success()
    return {
        "videoId": first_vid,
        "title": playlist_title,
        "channelTitle": channel_title,
        "authorName": channel_title,
        "authorUrl": "",
        "thumbnailUrl": first_thumb,
        "durationSeconds": first_dur,
        "description": "",
        "publishedAt": "",
        "isPlaylist": True,
        "playlistId": playlist_id,
        "playlistTitle": playlist_title,
        "items": items,
    }


# =====================================================================
# TẦNG 2: YT-DLP SUBPROCESS KHÔNG QUA SHELL
# =====================================================================

def fetch_youtube_ytdlp_video(url: str, timeout_seconds: float = 25.0) -> dict[str, Any] | None:
    """Lấy thông tin video thật bằng yt-dlp subprocess không qua shell."""
    try:
        cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "--dump-json",
            "--no-warnings",
            "--no-playlist",
            url,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_seconds, check=False)  # nosec B603
        if res.returncode != 0 or not res.stdout.strip():
            logger.warning("yt-dlp video error (%d): %s", res.returncode, res.stderr[:200])
            return None
        data = json.loads(res.stdout.strip())
        video_id = data.get("id") or extract_youtube_id(url)
        duration = data.get("duration")
        duration_sec = int(duration) if duration and duration > 0 else None
        channel = data.get("uploader") or data.get("channel") or ""
        _mark_success()
        return {
            "videoId": video_id,
            "title": data.get("title", ""),
            "channelTitle": channel,
            "authorName": channel,
            "authorUrl": data.get("uploader_url", ""),
            "thumbnailUrl": data.get("thumbnail") or (f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg" if video_id else ""),
            "durationSeconds": duration_sec,
            "description": data.get("description", ""),
            "publishedAt": data.get("upload_date", ""),
            "embeddable": True,
            "isPlaylist": False,
            "items": [],
        }
    except Exception as exc:
        logger.warning("yt-dlp video extraction error for %s: %s", url, exc)
        return None


def fetch_youtube_ytdlp_playlist(
    url: str,
    playlist_id: str,
    max_items: int = 300,
    timeout_seconds: float = 35.0,
) -> dict[str, Any] | None:
    """Lấy danh sách video thật của playlist bằng yt-dlp flat-playlist không qua shell."""
    clean_pl_url = url if "playlist?list=" in url else f"https://www.youtube.com/playlist?list={playlist_id}"
    try:
        cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "--flat-playlist",
            "--dump-json",
            "--no-warnings",
            "--playlist-end",
            str(max_items),
            clean_pl_url,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_seconds, check=False)  # nosec B603
        if res.returncode != 0 or not res.stdout.strip():
            logger.warning("yt-dlp playlist error (%d): %s", res.returncode, res.stderr[:200])
            return None

        lines = [line.strip() for line in res.stdout.strip().split("\n") if line.strip()]
        if not lines:
            return None

        items: list[dict[str, Any]] = []
        playlist_title = ""
        channel_title = ""

        for line in lines:
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue

            v_id = entry.get("id")
            if not v_id or not re.fullmatch(r"^[a-zA-Z0-9_-]{11}$", v_id):
                continue

            title = entry.get("title", "")
            if title in ("Private video", "Deleted video"):
                continue

            if not playlist_title and entry.get("playlist_title"):
                playlist_title = entry["playlist_title"]
            if not channel_title and (entry.get("playlist_uploader") or entry.get("uploader")):
                channel_title = entry.get("playlist_uploader") or entry.get("uploader") or ""

            dur = entry.get("duration")
            dur_sec = int(dur) if dur and dur > 0 else None

            thumbs = entry.get("thumbnails", [])
            thumb = thumbs[-1].get("url") if thumbs else f"https://img.youtube.com/vi/{v_id}/hqdefault.jpg"

            items.append(
                {
                    "videoId": v_id,
                    "title": title,
                    "thumbnailUrl": thumb,
                    "durationSeconds": dur_sec,
                    "embeddable": True,
                }
            )

        if not items:
            return None

        first_vid = items[0]["videoId"]
        first_thumb = items[0]["thumbnailUrl"]
        first_dur = items[0]["durationSeconds"]

        _mark_success()
        return {
            "videoId": first_vid,
            "title": playlist_title or items[0]["title"],
            "channelTitle": channel_title or "YouTube",
            "authorName": channel_title or "YouTube",
            "authorUrl": "",
            "thumbnailUrl": first_thumb,
            "durationSeconds": first_dur,
            "description": "",
            "publishedAt": "",
            "isPlaylist": True,
            "playlistId": playlist_id,
            "playlistTitle": playlist_title or items[0]["title"],
            "items": items,
        }
    except Exception as exc:
        logger.warning("yt-dlp playlist extraction error for %s: %s", clean_pl_url, exc)
        return None


# =====================================================================
# TẦNG 3: OEMBED CHO VIDEO ĐƠN (TIÊU ĐỀ/KÊNH THẬT, THỜI LƯỢNG NULL)
# =====================================================================

def fetch_youtube_oembed(video_id: str, timeout_seconds: float = 4.0) -> dict[str, Any] | None:
    """Gọi oEmbed chính thức từ YouTube để lấy tiêu đề và kênh thật khi không có khóa hay yt-dlp."""
    clean_url = f"https://www.youtube.com/watch?v={video_id}"
    oembed_url = f"https://www.youtube.com/oembed?url={urllib.parse.quote(clean_url)}&format=json"
    try:
        req = urllib.request.Request(
            oembed_url,
            headers={"User-Agent": "Mozilla/5.0 (compatible; AI-Learning-Hub/1.0)"},
        )
        with urllib.request.urlopen(req, timeout=timeout_seconds) as response:  # nosec B310
            if response.status == 200:
                data = json.loads(response.read().decode("utf-8"))
                author = data.get("author_name", "")
                _mark_success()
                return {
                    "videoId": video_id,
                    "title": data.get("title", ""),
                    "channelTitle": author,
                    "authorName": author,
                    "authorUrl": data.get("author_url", ""),
                    "thumbnailUrl": data.get("thumbnail_url") or f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg",
                    "durationSeconds": None,
                    "duration_unverified": True,
                    "description": "",
                    "publishedAt": "",
                    "embeddable": True,
                    "isPlaylist": False,
                    "items": [],
                }
    except Exception as exc:
        logger.warning("YouTube oEmbed unavailable for %s: %s", video_id, exc)
    return None


# =====================================================================
# HÀM PREVIEW & DURATION CHÍNH
# =====================================================================

def fetch_youtube_preview(url: str, timeout_seconds: float = 8.0) -> dict[str, Any]:
    """Xem trước video hoặc playlist YouTube với dữ liệu THẬT.

    Tuyệt đối không trả dữ liệu bịa. Khi không lấy được danh sách video của playlist,
    ném ngoại lệ PLAYLIST_UNAVAILABLE để client thông báo và chặn thêm.
    """
    validate_youtube_url_safety(url)
    meta = parse_youtube_url_meta(url)
    video_id = meta.get("video_id")
    playlist_id = meta.get("playlist_id")

    if not video_id and not playlist_id:
        raise ValueError("URL YouTube không hợp lệ.")

    # 1. Kiểm tra cache
    cache_key = hashlib.sha256(url.strip().encode("utf-8")).hexdigest()
    cached = _IN_MEMORY_PREVIEW_CACHE.get(cache_key)
    if cached and (time.time() - cached[0] < _CACHE_TTL_SECONDS):
        return cached[1]

    api_key = settings.youtube_api_key

    # -------------------------------------------------------------
    # NHÁNH A: CÓ PLAYLIST ID
    # -------------------------------------------------------------
    if playlist_id:
        # Ưu tiên 1: YouTube Data API v3
        if api_key:
            api_pl = fetch_youtube_api_playlist(playlist_id, api_key, timeout_seconds=timeout_seconds)
            if api_pl and api_pl.get("items"):
                _IN_MEMORY_PREVIEW_CACHE[cache_key] = (time.time(), api_pl)
                return api_pl

        # Ưu tiên 2: yt-dlp
        ytdlp_pl = fetch_youtube_ytdlp_playlist(url, playlist_id, timeout_seconds=timeout_seconds * 2.5)
        if ytdlp_pl and ytdlp_pl.get("items"):
            _IN_MEMORY_PREVIEW_CACHE[cache_key] = (time.time(), ytdlp_pl)
            return ytdlp_pl

        # Cả 2 nguồn thất bại đối với playlist -> Ném lỗi rõ ràng
        raise YouTubeError(
            "PLAYLIST_UNAVAILABLE",
            "Không lấy được danh sách video từ YouTube, kiểm tra kết nối hoặc cấu hình khóa API.",
            status_code=400,
        )

    # -------------------------------------------------------------
    # NHÁNH B: VIDEO ĐƠN (KHÔNG CÓ PLAYLIST)
    # -------------------------------------------------------------
    assert video_id is not None  # nosec B101

    # Ưu tiên 1: YouTube Data API v3
    if api_key:
        api_vid = fetch_youtube_api_video(video_id, api_key, timeout_seconds=timeout_seconds)
        if api_vid:
            _IN_MEMORY_PREVIEW_CACHE[cache_key] = (time.time(), api_vid)
            return api_vid

    # Ưu tiên 2: yt-dlp
    ytdlp_vid = fetch_youtube_ytdlp_video(url, timeout_seconds=timeout_seconds * 2.0)
    if ytdlp_vid:
        _IN_MEMORY_PREVIEW_CACHE[cache_key] = (time.time(), ytdlp_vid)
        return ytdlp_vid

    # Ưu tiên 3: oEmbed (tiêu đề và tác giả thật, thời lượng để None)
    oembed_vid = fetch_youtube_oembed(video_id, timeout_seconds=timeout_seconds)
    if oembed_vid:
        _IN_MEMORY_PREVIEW_CACHE[cache_key] = (time.time(), oembed_vid)
        return oembed_vid

    raise YouTubeError(
        "VIDEO_UNAVAILABLE",
        "Không thể lấy thông tin video YouTube từ các nguồn kiểm chứng.",
        status_code=400,
    )


def get_verified_youtube_duration(video_id: str) -> int | None:
    """Lấy thời lượng thật của video YouTube từ API v3 hoặc yt-dlp.

    Trả về số giây thật nếu kiểm chứng được, hoặc None nếu không xác định.
    Tuyệt đối không dùng hàm băm bịa số.
    """
    if not video_id:
        return None

    # 1. Thử qua YouTube Data API v3 nếu có khóa
    if settings.youtube_api_key:
        try:
            info = fetch_youtube_api_video(video_id, settings.youtube_api_key)
            if info and info.get("durationSeconds"):
                return int(info["durationSeconds"])
        except Exception:
            pass

    # 2. Thử qua yt-dlp
    try:
        url = f"https://www.youtube.com/watch?v={video_id}"
        ytdlp_info = fetch_youtube_ytdlp_video(url)
        if ytdlp_info and ytdlp_info.get("durationSeconds"):
            return int(ytdlp_info["durationSeconds"])
    except Exception:
        pass

    return None
