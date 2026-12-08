import importlib
import io
from unittest.mock import MagicMock, patch

import pytest
from botocore.exceptions import ClientError  # type: ignore[import-untyped]

from app.core.config import settings
from app.services.storage import S3StorageBackend


def _backend(client: MagicMock) -> S3StorageBackend:
    return S3StorageBackend(
        bucket="private-test-bucket",
        region_name="us-east-1",
        access_key_id="test-access-key",
        secret_access_key="test-secret-key",
        endpoint_url="https://objects.example.test",
        client=client,
    )


def test_s3_backend_round_trips_bytes_and_ranges() -> None:
    payload = b"private essay bytes"
    client = MagicMock()
    client.get_object.side_effect = [
        {"Body": io.BytesIO(payload)},
        {"Body": io.BytesIO(payload[2:7])},
    ]
    client.head_object.return_value = {"ContentLength": len(payload)}
    backend = _backend(client)

    storage_key, relative_path, size = backend.save(payload, "essay.pdf", "essays")

    assert storage_key == relative_path
    assert storage_key.startswith("essays/")
    assert storage_key.endswith(".pdf")
    assert not storage_key.startswith(("http://", "https://"))
    assert size == len(payload)
    client.put_object.assert_called_once_with(
        Bucket="private-test-bucket",
        Key=storage_key,
        Body=payload,
    )
    assert backend.load(storage_key) == payload
    assert backend.read_range(storage_key, 2, 6) == payload[2:7]
    client.get_object.assert_any_call(Bucket="private-test-bucket", Key=storage_key)
    client.get_object.assert_any_call(
        Bucket="private-test-bucket",
        Key=storage_key,
        Range="bytes=2-6",
    )


def test_s3_backend_rejects_missing_object() -> None:
    client = MagicMock()
    client.get_object.side_effect = ClientError(
        {"Error": {"Code": "NoSuchKey", "Message": "Missing"}},
        "GetObject",
    )

    with pytest.raises(FileNotFoundError):
        _backend(client).load("essays/missing.pdf")


def test_s3_backend_requires_explicit_credentials() -> None:
    with pytest.raises(ValueError, match="STORAGE_S3_ACCESS_KEY_ID"):
        S3StorageBackend(
            bucket="private-test-bucket",
            region_name="us-east-1",
            access_key_id="",
            secret_access_key="test-secret-key",
            endpoint_url="https://objects.example.test",
            client=MagicMock(),
        )


def test_s3_backend_rejects_unsafe_storage_keys() -> None:
    backend = _backend(MagicMock())

    with pytest.raises(ValueError, match="Unsafe storage key"):
        backend.load("../outside.pdf")


def test_s3_backend_presence_size_and_delete() -> None:
    client = MagicMock()
    client.head_object.return_value = {"ContentLength": 19}
    backend = _backend(client)

    assert backend.exists("essays/existing.pdf")
    assert backend.get_size("essays/existing.pdf") == 19
    assert backend.delete("essays/existing.pdf")
    client.delete_object.assert_called_once_with(
        Bucket="private-test-bucket",
        Key="essays/existing.pdf",
    )


def test_s3_backend_missing_object_is_not_present_or_deletable() -> None:
    client = MagicMock()
    client.head_object.side_effect = ClientError(
        {"Error": {"Code": "404", "Message": "Missing"}},
        "HeadObject",
    )
    backend = _backend(client)

    assert not backend.exists("essays/missing.pdf")
    assert not backend.delete("essays/missing.pdf")
    client.delete_object.assert_not_called()


def test_production_storage_selection_requires_object_storage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    storage_module = importlib.import_module("app.services.storage")
    sentinel = object()
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(storage_module, "S3StorageBackend", lambda **_kwargs: sentinel)

    assert storage_module.create_storage_backend() is sentinel


def test_production_storage_misconfiguration_does_not_fall_back_to_local(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    storage_module = importlib.import_module("app.services.storage")
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "storage_s3_bucket", "")

    with pytest.raises(ValueError, match="STORAGE_S3_BUCKET"):
        storage_module.create_storage_backend()


def test_s3_backend_configures_endpoint_and_region() -> None:
    with patch("app.services.storage.boto3.client") as client_factory:
        S3StorageBackend(
            bucket="private-test-bucket",
            region_name="test-region-1",
            access_key_id="test-access-key",
            secret_access_key="test-secret-key",
            endpoint_url="https://objects.example.test",
        )

    client_factory.assert_called_once_with(
        "s3",
        endpoint_url="https://objects.example.test",
        region_name="test-region-1",
        aws_access_key_id="test-access-key",
        aws_secret_access_key="test-secret-key",
    )
