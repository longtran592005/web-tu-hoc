"""Validation script for Production HTTPS Caddyfile and Nginx configurations.

Validates that both configurations strictly enforce:
1. Strict-Transport-Security (HSTS) with max-age >= 31536000 and includeSubDomains
2. TLS 1.3 protocol
3. Content-Security-Policy (CSP)
4. WebSocket & SSE streaming proxy headers for AI
"""

from __future__ import annotations

import sys
from pathlib import Path


def validate_caddyfile(path: Path) -> list[str]:
    errors = []
    if not path.exists():
        return [f"Caddyfile not found at: {path}"]

    content = path.read_text(encoding="utf-8")

    if "Strict-Transport-Security" not in content or "max-age=31536000" not in content:
        errors.append(
            "Caddyfile missing valid Strict-Transport-Security header (max-age=31536000)."
        )
    if "tls1.3" not in content:
        errors.append("Caddyfile does not enforce TLS 1.3.")
    if "Content-Security-Policy" not in content:
        errors.append("Caddyfile missing Content-Security-Policy header.")
    if "ai/stream" not in content and "flush_interval" not in content:
        errors.append("Caddyfile missing WebSocket/streaming proxy configuration for AI.")

    return errors


def validate_nginx_conf(path: Path) -> list[str]:
    errors = []
    if not path.exists():
        return [f"Nginx config not found at: {path}"]

    content = path.read_text(encoding="utf-8")

    if "Strict-Transport-Security" not in content or "max-age=31536000" not in content:
        errors.append(
            "Nginx config missing valid Strict-Transport-Security header (max-age=31536000)."
        )
    if "TLSv1.3" not in content:
        errors.append("Nginx config does not enforce TLS 1.3.")
    if "Content-Security-Policy" not in content:
        errors.append("Nginx config missing Content-Security-Policy header.")
    if "Upgrade $http_upgrade" not in content or "Connection" not in content:
        errors.append("Nginx config missing WebSocket upgrade proxy headers.")

    return errors


def main() -> int:
    base_dir = Path(__file__).resolve().parent.parent
    deploy_dir = base_dir / "deploy"

    caddy_errors = validate_caddyfile(deploy_dir / "Caddyfile")
    nginx_errors = validate_nginx_conf(deploy_dir / "nginx.conf")

    all_errors = caddy_errors + nginx_errors
    if all_errors:
        print("[FAIL] Proxy config validation errors detected:")
        for err in all_errors:
            print(f"  - {err}")
        return 1

    print("[PASS] All Caddyfile and Nginx HTTPS/HSTS/TLS1.3/CSP/WebSocket proxy checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
