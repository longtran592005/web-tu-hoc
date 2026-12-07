"""Unit test for HTTPS proxy configuration validation (C4)."""

from pathlib import Path

from scripts.validate_proxy_config import validate_caddyfile, validate_nginx_conf


def test_caddyfile_production_security() -> None:
    caddy_path = Path("deploy/Caddyfile")
    assert caddy_path.exists(), "deploy/Caddyfile must exist"
    errors = validate_caddyfile(caddy_path)
    assert not errors, f"Caddyfile validation failed: {errors}"


def test_nginx_production_security() -> None:
    nginx_path = Path("deploy/nginx.conf")
    assert nginx_path.exists(), "deploy/nginx.conf must exist"
    errors = validate_nginx_conf(nginx_path)
    assert not errors, f"Nginx validation failed: {errors}"
