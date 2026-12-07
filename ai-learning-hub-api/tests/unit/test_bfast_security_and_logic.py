"""Unit tests for B-FAST security protections, SM-2, and business rules."""

import ipaddress

import httpx
import pytest

from app.api.v1.flashcards import desanitize_csv_cell, sanitize_csv_cell
from app.services.markdown import sanitize_html
from app.services.ssrf import (
    SSRFValidationError,
    is_ip_disallowed,
    safe_fetch_link_preview,
    validate_url_and_resolve_ips,
)

SSRF_PARAMETRIZED_CASES = [
    ("localhost", "http://localhost/admin", ("SSRF_HOST_FORBIDDEN", "SSRF_IP_BLOCKED")),
    ("127.0.0.1", "http://127.0.0.1:8080/metrics", ("SSRF_IP_BLOCKED",)),
    ("10.x", "http://10.1.2.3/secret", ("SSRF_IP_BLOCKED",)),
    ("192.168.x", "http://192.168.1.1/config", ("SSRF_IP_BLOCKED",)),
    ("169.254.169.254", "http://169.254.169.254/latest/meta-data/", ("SSRF_IP_BLOCKED",)),
    ("file_scheme", "file:///etc/passwd", ("INVALID_SCHEME",)),
    ("gopher_scheme", "gopher://127.0.0.1:6379/_", ("INVALID_SCHEME",)),
    ("ipv6_loopback", "http://[::1]:8080/", ("SSRF_IP_BLOCKED",)),
    (
        "oembed_playlist_internal",
        "http://127.0.0.1:8080/api/oembed?url=internal",
        ("SSRF_IP_BLOCKED",),
    ),
    (
        "oembed_playlist_rfc1918",
        "http://192.168.1.50:8000/stream/playlist.m3u8",
        ("SSRF_IP_BLOCKED",),
    ),
]


@pytest.mark.parametrize(
    "attack_name,attack_url,expected_codes",
    SSRF_PARAMETRIZED_CASES,
    ids=[c[0] for c in SSRF_PARAMETRIZED_CASES],
)
def test_ssrf_attack_vector(
    attack_name: str,
    attack_url: str,
    expected_codes: tuple[str, ...],
) -> None:
    """SSRF: Chặn riêng biệt từng URL tấn công theo từng vector độc lập."""
    with pytest.raises(SSRFValidationError) as exc:
        validate_url_and_resolve_ips(attack_url)
    assert exc.value.code in expected_codes, (
        f"Case {attack_name}: got code {exc.value.code}, expected one of {expected_codes}"
    )


def test_ssrf_blocked_raw_ips() -> None:
    """SSRF: Kiểm tra trực tiếp các dải IP cấm (loopback, private, link-local, cloud metadata)."""
    blocked_ips = [
        "127.0.0.1",
        "10.0.0.1",
        "10.254.254.254",
        "172.16.0.1",
        "192.168.1.1",
        "192.168.0.254",
        "169.254.169.254",
        "169.254.169.123",
        "::1",
        "::ffff:127.0.0.1",
        "fe80::1",
        "fc00::1",
    ]
    for ip_str in blocked_ips:
        ip = ipaddress.ip_address(ip_str)
        assert is_ip_disallowed(ip) is True, f"IP {ip_str} must be disallowed"


@pytest.mark.asyncio
async def test_ssrf_internal_redirect() -> None:
    """SSRF: Redirect về IP nội bộ bị chặn ngay lập tức tại bước kiểm tra hop tiếp theo."""

    class RedirectTransport(httpx.AsyncBaseTransport):
        def __init__(self) -> None:
            self.step = 0

        async def handle_async_request(self, _request: httpx.Request) -> httpx.Response:
            self.step += 1
            if self.step == 1:
                return httpx.Response(
                    302,
                    headers={"Location": "http://127.0.0.1:8080/internal-secret"},
                )
            return httpx.Response(200, text="Secret")

    client = httpx.AsyncClient(transport=RedirectTransport())
    with pytest.raises(SSRFValidationError) as exc:
        await safe_fetch_link_preview(
            "http://public-test.example.com/redirect",
            client=client,
            dns_resolver=lambda _h, _p: ["93.184.216.34"],
        )
    assert exc.value.code in ("SSRF_IP_BLOCKED", "SSRF_HOST_FORBIDDEN")


def test_ssrf_dns_rebinding_simulation() -> None:
    """SSRF: Giả lập DNS rebinding - phân giải trả về IP nội bộ bị chặn ngay lập tức."""
    calls = 0

    def rebinding_resolver(_host: str, _port: int) -> list[str]:
        nonlocal calls
        calls += 1
        if calls == 1:
            return ["93.184.216.34"]  # Public IP (example.com)
        return ["127.0.0.1"]  # Rebound to loopback

    # Lần 1: Public IP -> hợp lệ
    _parsed, ips = validate_url_and_resolve_ips(
        "http://evil-rebind.com",
        dns_resolver=rebinding_resolver,
    )
    assert ips == ["93.184.216.34"]

    # Lần 2: DNS rebinding trỏ về 127.0.0.1 -> Ném ngoại lệ SSRF_IP_BLOCKED
    with pytest.raises(SSRFValidationError) as exc:
        validate_url_and_resolve_ips("http://evil-rebind.com", dns_resolver=rebinding_resolver)
    assert exc.value.code == "SSRF_IP_BLOCKED"


def test_csv_formula_injection_prevention() -> None:
    """CSV: Chống formula injection với các tiền tố =, +, -, @, tab, cr."""
    dangerous_inputs = [
        "=cmd|'/C calc'!A0",
        "+1+2",
        "-5+10",
        "@SUM(A1:A10)",
        "\t=2+5",
        "\r=cmd",
    ]
    for formula in dangerous_inputs:
        sanitized = sanitize_csv_cell(formula)
        assert sanitized.startswith("'"), f"Formula '{formula}' must be escaped with single quote"

    # Gỡ an toàn khi import
    assert desanitize_csv_cell("'=cmd|'/C calc'!A0") == "=cmd|'/C calc'!A0"
    assert desanitize_csv_cell("Normal text") == "Normal text"


def test_markdown_xss_sanitization() -> None:
    """Markdown: nh3 lọc sạch script, onerror, iframe, javascript:, svg chứa script."""
    xss_payloads = [
        '<script>alert("xss")</script>',
        '<img src="x" onerror="alert(1)">',
        '<a href="javascript:alert(1)">Click me</a>',
        '<iframe src="https://evil.com"></iframe>',
        '<svg><script>alert("svg")</script></svg>',
        "<style>body { display: none; }</style>",
    ]
    for payload in xss_payloads:
        clean = sanitize_html(payload)
        assert "<script" not in clean.lower()
        assert "onerror" not in clean.lower()
        assert "javascript:" not in clean.lower()
        assert "<iframe" not in clean.lower()
        assert "<style" not in clean.lower()
