"""Unit test cho PBKDF2 hashing, verify, sha256 và new_token (app.core.security)."""

from app.core.security import hash_password, new_token, sha256_hex, verify_password


def test_hash_password_format() -> None:
    """Định dạng: pbkdf2_sha256$<iterations>$<salt-hex>$<key-hex>."""
    stored = hash_password("123456")
    parts = stored.split("$")
    assert parts[0] == "pbkdf2_sha256"
    assert parts[1] == "100000"
    assert len(bytes.fromhex(parts[2])) == 16  # salt 16 byte
    assert len(bytes.fromhex(parts[3])) == 32  # key sha256 32 byte


def test_verify_password_ok_and_wrong() -> None:
    """verify_password: đúng mật khẩu → True; sai → False."""
    stored = hash_password("123456")
    assert verify_password("123456", stored)
    assert not verify_password("654321", stored)


def test_verify_password_none_or_empty_stored() -> None:
    """Stored rỗng/None → False (không ném exception)."""
    assert not verify_password("123456", None)
    assert not verify_password("123456", "")


def test_sha256_hex_deterministic() -> None:
    """sha256_hex: hex 64 ký tự, cùng input → cùng output."""
    a = sha256_hex("abc")
    b = sha256_hex("abc")
    c = sha256_hex("abd")
    assert a == b
    assert a != c
    assert len(a) == 64


def test_new_token_uniqueness_and_length() -> None:
    """new_token: độ dài 2x byte hex và không trùng nhau."""
    a = new_token(8)
    b = new_token(8)
    assert len(a) == 16
    assert len(b) == 16
    assert a != b
