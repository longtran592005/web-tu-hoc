"""SSRF protection and safe URL fetching utility."""

import ipaddress
import logging
import socket
import urllib.parse
from html.parser import HTMLParser
from typing import Any

import httpx

from app.core.errors import APIError

logger = logging.getLogger(__name__)

# Cloud metadata addresses and forbidden subnets
METADATA_IPS = {
    "169.254.169.254",  # AWS / GCP / Azure metadata
    "fd00:ec2::254",  # AWS IPv6 metadata
    "100.100.100.200",  # Alibaba Cloud metadata
    "169.254.169.123",  # Link local time
}

FORBIDDEN_HOSTNAMES = {
    "localhost",
    "metadata.google.internal",
    "instance-data",
}


class SSRFValidationError(APIError):
    def __init__(self, message: str, code: str = "SSRF_DISALLOWED_URL") -> None:
        super().__init__(status=400, code=code, message=message)


def is_ip_disallowed(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Kiểm tra IP có thuộc dải mạng cấm (loopback, private, link-local, cloud metadata)."""
    # Check IPv4-mapped IPv6 (::ffff:127.0.0.1)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        return is_ip_disallowed(ip.ipv4_mapped)

    ip_str = str(ip)
    if ip_str in METADATA_IPS:
        return True

    return bool(
        ip.is_loopback
        or ip.is_private
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def validate_url_and_resolve_ips(
    url: str,
    dns_resolver: Any = None,
) -> tuple[urllib.parse.ParseResult, list[str]]:
    """Phân tích cú pháp URL, xác thực scheme và phân giải DNS để chặn SSRF."""
    if not url or not isinstance(url, str):
        raise SSRFValidationError("URL không được để trống.", "URL_REQUIRED")

    parsed = urllib.parse.urlparse(url.strip())
    scheme = parsed.scheme.lower()
    if scheme not in ("http", "https"):
        raise SSRFValidationError(
            f"Giao thức '{parsed.scheme}' không được hỗ trợ. Chỉ chấp nhận http hoặc https.",
            "INVALID_SCHEME",
        )

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise SSRFValidationError("URL thiếu hostname hợp lệ.", "INVALID_HOST")

    if hostname in FORBIDDEN_HOSTNAMES or hostname.endswith(".localhost"):
        raise SSRFValidationError(
            f"Hostname '{hostname}' bị cấm do nguy cơ SSRF.", "SSRF_HOST_FORBIDDEN"
        )

    port = parsed.port or (443 if scheme == "https" else 80)

    # Nếu hostname là dạng IP trực tiếp
    try:
        direct_ip = ipaddress.ip_address(hostname.strip("[]"))
        if is_ip_disallowed(direct_ip):
            raise SSRFValidationError(
                f"Địa chỉ IP {direct_ip} nằm trong dải mạng nội bộ hoặc nguy hiểm.",
                "SSRF_IP_BLOCKED",
            )
        return parsed, [str(direct_ip)]
    except ValueError:
        pass  # Không phải IP trực tiếp, chuyển sang phân giải DNS

    # Phân giải DNS
    try:
        if dns_resolver is not None:
            resolved_ips = dns_resolver(hostname, port)
        else:
            addr_info = socket.getaddrinfo(
                hostname,
                port,
                family=socket.AF_UNSPEC,
                type=socket.SOCK_STREAM,
            )
            resolved_ips = list({sa[4][0] for sa in addr_info})
    except socket.gaierror as exc:
        raise SSRFValidationError(
            f"Không thể phân giải tên miền '{hostname}': {exc}", "DNS_RESOLUTION_FAILED"
        ) from exc

    if not resolved_ips:
        raise SSRFValidationError(
            f"Không tìm thấy bản ghi DNS nào cho '{hostname}'.", "DNS_RESOLUTION_FAILED"
        )

    for ip_str in resolved_ips:
        try:
            ip = ipaddress.ip_address(ip_str.strip("[]"))
            if is_ip_disallowed(ip):
                raise SSRFValidationError(
                    f"Tên miền '{hostname}' phân giải về IP nội bộ {ip_str}.",
                    "SSRF_IP_BLOCKED",
                )
        except ValueError as err:
            raise SSRFValidationError(
                f"IP phân giải không hợp lệ: {ip_str}.", "INVALID_RESOLVED_IP"
            ) from err

    return parsed, resolved_ips


class TitleDescriptionParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_title = False
        self.title_parts: list[str] = []
        self.description: str = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        if tag_lower == "title":
            self.in_title = True
        elif tag_lower == "meta":
            attr_dict = {k.lower(): (v or "") for k, v in attrs}
            name = attr_dict.get("name", "").lower()
            prop = attr_dict.get("property", "").lower()
            if (
                name == "description" or prop in ("og:description", "twitter:description")
            ) and not self.description:
                self.description = attr_dict.get("content", "").strip()

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self.in_title = False

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)


async def safe_fetch_link_preview(
    url: str,
    max_redirects: int = 3,
    timeout_sec: float = 3.0,
    max_bytes: int = 512 * 1024,
    dns_resolver: Any = None,
    client: httpx.AsyncClient | None = None,
) -> dict[str, Any]:
    """Tải và trích xuất title, description an toàn có chống SSRF và kiểm tra chuyển hướng."""
    current_url = url
    hops = 0

    while True:
        parsed, _ = validate_url_and_resolve_ips(current_url, dns_resolver=dns_resolver)

        try:
            if client is not None:
                response = await client.get(current_url)
            else:
                async with httpx.AsyncClient(
                    follow_redirects=False,
                    timeout=timeout_sec,
                    headers={"User-Agent": "Mozilla/5.0 (compatible; AI-Learning-Hub-Bot/1.0)"},
                ) as default_client:
                    response = await default_client.get(current_url)
        except httpx.RequestError as exc:
            raise SSRFValidationError(f"Không thể kết nối tới URL: {exc}", "FETCH_FAILED") from exc

        # Xử lý redirect
        if response.status_code in (301, 302, 303, 307, 308):
            location = response.headers.get("location")
            if not location:
                break
            hops += 1
            if hops > max_redirects:
                raise SSRFValidationError(
                    "Vượt quá số lần chuyển hướng cho phép (max 3).", "TOO_MANY_REDIRECTS"
                )
            current_url = urllib.parse.urljoin(current_url, location)
            continue

        # Đã nhận phản hồi cuối cùng
        content = response.content[:max_bytes].decode("utf-8", errors="replace")
        parser = TitleDescriptionParser()
        parser.feed(content)
        parser.close()

        title = " ".join("".join(parser.title_parts).split())[:120]
        desc = " ".join(parser.description.split())[:250]

        if not title:
            title = parsed.hostname or "Tài liệu liên kết"
        if not desc:
            desc = f"Liên kết ngoài từ {parsed.hostname}"

        return {
            "url": current_url,
            "title": title,
            "description": desc,
            "icon": "",
        }

    raise SSRFValidationError("Không thể hoàn tất trích xuất URL.", "FETCH_FAILED")
