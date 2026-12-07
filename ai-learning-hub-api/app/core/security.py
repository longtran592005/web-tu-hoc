"""Hàm băm + token helpers."""

import hashlib
import hmac
import secrets

_PBKDF2_ITERATIONS = 100_000


def hash_password(password: str) -> str:
    """Trả về chuỗi dạng `pbkdf2_sha256$<iterations>$<salt-b64>$<key-hex>`."""
    salt = secrets.token_bytes(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _PBKDF2_ITERATIONS)
    salt_b64 = salt.hex()
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${salt_b64}${key.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    """So sánh an toàn hằng thời gian; không để lộ thông tin qua timing."""
    if not stored:
        return False
    try:
        algorithm, iterations_s, salt_hex, key_hex = stored.split("$", maxsplit=3)
        if algorithm != "pbkdf2_sha256":
            return False
        iterations = int(iterations_s)
        key = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), iterations)
        return hmac.compare_digest(key.hex(), key_hex)
    except (ValueError, TypeError):
        return False


def sha256_hex(value: str) -> str:
    """Băm SHA-256 hex (dùng cho token nhập kho)."""
    return hashlib.sha256(value.encode()).hexdigest()


def new_token(length: int = 32) -> str:
    """Token ngẫu nhiên an toàn mật mã học (thành token client)."""
    return secrets.token_hex(length)
