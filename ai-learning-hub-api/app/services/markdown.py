"""Server-side markdown rendering and strict HTML sanitization with nh3."""

import urllib.parse

import nh3
from markdown_it import MarkdownIt

md = MarkdownIt("commonmark", {"html": True})

ALLOWED_TAGS = {
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "strong",
    "em",
    "b",
    "i",
    "ul",
    "ol",
    "li",
    "code",
    "pre",
    "blockquote",
    "a",
    "hr",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "br",
    "img",
}

ALLOWED_ATTRIBUTES: dict[str, set[str]] = {
    "a": {"href", "title", "target", "rel"},
    "th": {"align"},
    "td": {"align"},
    "img": {"src", "alt", "title"},
}

ALLOWED_URL_SCHEMES = {"http", "https", "mailto"}
CLEAN_CONTENT_TAGS = {"script", "style", "iframe", "object", "embed", "svg"}

ALLOWED_SYSTEM_HOSTS = {
    "cdn.alh.edu.vn",
    "storage.alh.edu.vn",
    "api.alh.edu.vn",
    "localhost",
    "127.0.0.1",
}


def _attribute_filter(tag: str, attr: str, value: str) -> str | None:
    if tag == "img" and attr == "src":
        val = value.strip()
        # Chỉ cho phép ảnh từ kho lưu trữ hệ thống:
        # 1. Đường dẫn tương đối bắt đầu bằng /api/v1/storage, /storage, /uploads
        if val.startswith(("/api/v1/storage/", "/storage/", "/uploads/")):
            return val
        # 2. Hoặc domain kho lưu trữ của hệ thống
        parsed = urllib.parse.urlparse(val)
        if parsed.scheme in ("http", "https"):
            host = (parsed.hostname or "").lower()
            if host in ALLOWED_SYSTEM_HOSTS and parsed.path.startswith(
                ("/api/v1/storage/", "/storage/", "/uploads/")
            ):
                return val
        # Mọi URL khác (evil.com, data:, blob:, file:, javascript:) đều bị loại bỏ
        return None

    if tag == "a" and attr == "href":
        parsed = urllib.parse.urlparse(value.strip())
        if parsed.scheme and parsed.scheme.lower() not in ALLOWED_URL_SCHEMES:
            return None
        return value

    return value


def sanitize_html(raw_html: str) -> str:
    """Sanitize HTML sử dụng nh3 allowlist nghiêm ngặt, chặn mọi biến thể XSS."""
    return str(
        nh3.clean(
            raw_html,
            tags=ALLOWED_TAGS,
            attributes=ALLOWED_ATTRIBUTES,
            url_schemes=ALLOWED_URL_SCHEMES,
            clean_content_tags=CLEAN_CONTENT_TAGS,
            attribute_filter=_attribute_filter,
            link_rel=None,
        )
    )


def render_markdown(markdown_text: str) -> str:
    """Chuyển markdown sang HTML an toàn."""
    raw_html = md.render(markdown_text)
    return sanitize_html(raw_html)
