"""Dịch vụ lưu trữ tệp (Storage layer) với bảo vệ path traversal và HTTP Range."""

import contextlib
import os
import uuid
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, BinaryIO, cast
from urllib.parse import urlsplit

import boto3  # type: ignore[import-untyped]
from botocore.exceptions import ClientError  # type: ignore[import-untyped]

from app.core.config import Settings, settings


class StorageBackend(ABC):
    """Giao diện trừu tượng cho kho lưu trữ tệp."""

    @abstractmethod
    def save(
        self, data: bytes | BinaryIO, original_filename: str, subfolder: str = ""
    ) -> tuple[str, str, int]:
        """Lưu tệp, trả về (storage_key, relative_path, file_size)."""

    @abstractmethod
    def load(self, storage_path: str) -> bytes:
        """Đọc toàn bộ nội dung tệp."""

    @abstractmethod
    def read_range(self, storage_path: str, start: int, end: int) -> bytes:
        """Đọc một phần (byte range) của tệp phục vụ HTTP Range (206)."""

    @abstractmethod
    def delete(self, storage_path: str) -> bool:
        """Xoá tệp khỏi kho lưu trữ."""

    @abstractmethod
    def exists(self, storage_path: str) -> bool:
        """Kiểm tra tệp có tồn tại."""

    @abstractmethod
    def get_size(self, storage_path: str) -> int:
        """Lấy kích thước tệp tính bằng bytes."""


class LocalStorageBackend(StorageBackend):
    """Kho lưu trữ tệp cục bộ trên đĩa (ngoài web root), chống path traversal."""

    def __init__(self, base_dir: str | Path | None = None) -> None:
        raw_dir = base_dir or settings.storage_dir
        self.root_path = Path(raw_dir).resolve()
        # Tránh crash lúc import khi filesystem ở chế độ chỉ đọc (vd Vercel /var/task)
        with contextlib.suppress(OSError):
            self.root_path.mkdir(parents=True, exist_ok=True)

    def _sanitize_extension(self, filename: str) -> str:
        """Trích xuất và làm sạch phần mở rộng."""
        ext = Path(filename).suffix.lower()
        clean_ext = "".join(c for c in ext if c.isalnum() or c == ".")
        return clean_ext if clean_ext.startswith(".") else f".{clean_ext}"

    def _resolve_safe_path(self, relative_or_key: str) -> Path:
        """Giải quyết đường dẫn an toàn tuyệt đối, ngăn chặn directory traversal."""
        cleaned = relative_or_key.replace("\x00", "").strip()
        if ".." in cleaned or cleaned.startswith("/") or cleaned.startswith("\\"):
            cleaned = Path(cleaned).name

        target = (self.root_path / cleaned).resolve()
        try:
            target.relative_to(self.root_path)
        except ValueError as err:
            raise ValueError(f"Path traversal detected: {relative_or_key}") from err
        return target

    def save(
        self, data: bytes | BinaryIO, original_filename: str, subfolder: str = ""
    ) -> tuple[str, str, int]:
        """Lưu tệp an toàn với tên ngẫu nhiên UUID + safe extension."""
        safe_ext = self._sanitize_extension(original_filename)
        storage_key = f"{uuid.uuid4().hex}{safe_ext}"

        sub_clean = Path(subfolder).name if subfolder else ""
        target_dir = (self.root_path / sub_clean).resolve()
        target_dir.mkdir(parents=True, exist_ok=True)

        target_file = target_dir / storage_key
        try:
            target_file.relative_to(self.root_path)
        except ValueError as err:
            raise ValueError("Target path escapes storage root") from err

        if isinstance(data, bytes):
            target_file.write_bytes(data)
            size = len(data)
        else:
            size = 0
            with target_file.open("wb") as f:
                while chunk := data.read(65536):
                    f.write(chunk)
                    size += len(chunk)

        rel_path = str(target_file.relative_to(self.root_path)).replace("\\", "/")
        return storage_key, rel_path, size

    def load(self, storage_path: str) -> bytes:
        """Đọc toàn bộ nội dung tệp."""
        file_path = self._resolve_safe_path(storage_path)
        if not file_path.is_file():
            raise FileNotFoundError(f"File not found: {storage_path}")
        return file_path.read_bytes()

    def read_range(self, storage_path: str, start: int, end: int) -> bytes:
        """Đọc một phần (byte range [start, end]) của tệp."""
        file_path = self._resolve_safe_path(storage_path)
        if not file_path.is_file():
            raise FileNotFoundError(f"File not found: {storage_path}")

        file_size = file_path.stat().st_size
        if start < 0 or start >= file_size:
            raise ValueError(f"Invalid start byte: {start}")
        if end < start:
            raise ValueError(f"Invalid range: {start}-{end}")

        end = min(end, file_size - 1)
        length = end - start + 1

        with file_path.open("rb") as f:
            f.seek(start)
            return f.read(length)

    def delete(self, storage_path: str) -> bool:
        """Xoá tệp khỏi kho lưu trữ."""
        try:
            file_path = self._resolve_safe_path(storage_path)
            if file_path.is_file():
                file_path.unlink()
                return True
            return False
        except Exception:
            return False

    def exists(self, storage_path: str) -> bool:
        """Kiểm tra tệp có tồn tại."""
        try:
            file_path = self._resolve_safe_path(storage_path)
            return file_path.is_file()
        except Exception:
            return False

    def get_size(self, storage_path: str) -> int:
        """Lấy kích thước tệp tính bằng bytes."""
        file_path = self._resolve_safe_path(storage_path)
        if not file_path.is_file():
            raise FileNotFoundError(f"File not found: {storage_path}")
        return file_path.stat().st_size


class S3StorageBackend(StorageBackend):
    """Private S3-compatible object storage using opaque relative object keys."""

    def __init__(
        self,
        bucket: str | None,
        *,
        region_name: str | None,
        access_key_id: str | None,
        secret_access_key: str | None,
        endpoint_url: str | None = None,
        client: Any | None = None,
    ) -> None:
        missing = [
            name
            for name, value in (
                ("STORAGE_S3_BUCKET", bucket),
                ("STORAGE_S3_REGION", region_name),
                ("STORAGE_S3_ACCESS_KEY_ID", access_key_id),
                ("STORAGE_S3_SECRET_ACCESS_KEY", secret_access_key),
            )
            if not value or not value.strip()
        ]
        if missing:
            raise ValueError(f"Missing required object storage configuration: {', '.join(missing)}")
        if endpoint_url:
            parsed_endpoint = urlsplit(endpoint_url)
            if parsed_endpoint.scheme not in {"http", "https"} or not parsed_endpoint.netloc:
                raise ValueError("STORAGE_S3_ENDPOINT_URL must be an HTTP(S) URL.")

        assert bucket is not None
        self.bucket = bucket.strip()
        self.client = (
            client
            if client is not None
            else boto3.client(
                "s3",
                endpoint_url=endpoint_url,
                region_name=region_name,
                aws_access_key_id=access_key_id,
                aws_secret_access_key=secret_access_key,
            )
        )

    @staticmethod
    def _safe_key(storage_path: str) -> str:
        if (
            not storage_path
            or "\x00" in storage_path
            or "\\" in storage_path
            or storage_path.startswith("/")
            or any(part in {"", ".", ".."} for part in storage_path.split("/"))
        ):
            raise ValueError(f"Unsafe storage key: {storage_path}")
        return storage_path

    @staticmethod
    def _is_missing_object(error: ClientError) -> bool:
        response = error.response
        code = str(response.get("Error", {}).get("Code", ""))
        status_code = response.get("ResponseMetadata", {}).get("HTTPStatusCode")
        return code in {"404", "NoSuchKey", "NotFound"} or status_code == 404

    @staticmethod
    def _sanitize_extension(filename: str) -> str:
        ext = Path(filename).suffix.lower()
        clean_ext = "".join(char for char in ext if char.isalnum() or char == ".")
        return clean_ext if clean_ext.startswith(".") else f".{clean_ext}"

    def save(
        self, data: bytes | BinaryIO, original_filename: str, subfolder: str = ""
    ) -> tuple[str, str, int]:
        safe_ext = self._sanitize_extension(original_filename)
        subfolder_name = Path(subfolder).name if subfolder else ""
        if subfolder_name in {".", ".."}:
            raise ValueError(f"Unsafe storage subfolder: {subfolder}")
        storage_key = f"{subfolder_name}/{uuid.uuid4().hex}{safe_ext}" if subfolder_name else (
            f"{uuid.uuid4().hex}{safe_ext}"
        )
        content = data if isinstance(data, bytes) else data.read()
        if not isinstance(content, bytes):
            raise TypeError("Storage uploads must provide bytes.")
        self.client.put_object(Bucket=self.bucket, Key=storage_key, Body=content)
        return storage_key, storage_key, len(content)

    def load(self, storage_path: str) -> bytes:
        key = self._safe_key(storage_path)
        try:
            body = self.client.get_object(Bucket=self.bucket, Key=key)["Body"]
        except ClientError as error:
            if self._is_missing_object(error):
                raise FileNotFoundError(f"File not found: {storage_path}") from error
            raise
        try:
            return cast(bytes, body.read())
        finally:
            with contextlib.suppress(Exception):
                body.close()

    def read_range(self, storage_path: str, start: int, end: int) -> bytes:
        key = self._safe_key(storage_path)
        file_size = self.get_size(key)
        if start < 0 or start >= file_size:
            raise ValueError(f"Invalid start byte: {start}")
        if end < start:
            raise ValueError(f"Invalid range: {start}-{end}")
        end = min(end, file_size - 1)
        try:
            body = self.client.get_object(
                Bucket=self.bucket,
                Key=key,
                Range=f"bytes={start}-{end}",
            )["Body"]
        except ClientError as error:
            if self._is_missing_object(error):
                raise FileNotFoundError(f"File not found: {storage_path}") from error
            raise
        try:
            return cast(bytes, body.read())
        finally:
            with contextlib.suppress(Exception):
                body.close()

    def delete(self, storage_path: str) -> bool:
        try:
            key = self._safe_key(storage_path)
        except ValueError:
            return False
        if not self.exists(key):
            return False
        self.client.delete_object(Bucket=self.bucket, Key=key)
        return True

    def exists(self, storage_path: str) -> bool:
        try:
            key = self._safe_key(storage_path)
        except ValueError:
            return False
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
        except ClientError as error:
            if self._is_missing_object(error):
                return False
            raise
        return True

    def get_size(self, storage_path: str) -> int:
        key = self._safe_key(storage_path)
        try:
            response = self.client.head_object(Bucket=self.bucket, Key=key)
        except ClientError as error:
            if self._is_missing_object(error):
                raise FileNotFoundError(f"File not found: {storage_path}") from error
            raise
        return int(response["ContentLength"])


def create_storage_backend(config: Settings = settings) -> StorageBackend:
    """Use private object storage in production/Vercel and local files elsewhere."""
    if config.is_production or os.environ.get("VERCEL"):
        return S3StorageBackend(
            bucket=config.storage_s3_bucket,
            endpoint_url=config.storage_s3_endpoint_url,
            region_name=config.storage_s3_region,
            access_key_id=config.storage_s3_access_key_id,
            secret_access_key=config.storage_s3_secret_access_key,
        )
    return LocalStorageBackend()


class _LazyStorageProxy(StorageBackend):
    """Khởi tạo backend lưu trữ khi dùng lần đầu để không làm sập import app nếu thiếu cấu hình S3."""

    def __init__(self) -> None:
        self._backend: StorageBackend | None = None

    def _get_backend(self) -> StorageBackend:
        if self._backend is None:
            self._backend = create_storage_backend()
        return self._backend

    def save(
        self, data: bytes | BinaryIO, original_filename: str, subfolder: str = ""
    ) -> tuple[str, str, int]:
        return self._get_backend().save(data, original_filename, subfolder)

    def load(self, storage_path: str) -> bytes:
        return self._get_backend().load(storage_path)

    def read_range(self, storage_path: str, start: int, end: int) -> bytes:
        return self._get_backend().read_range(storage_path, start, end)

    def delete(self, storage_path: str) -> bool:
        return self._get_backend().delete(storage_path)

    def exists(self, storage_path: str) -> bool:
        return self._get_backend().exists(storage_path)

    def get_size(self, storage_path: str) -> int:
        return self._get_backend().get_size(storage_path)

    def __getattr__(self, name: str) -> Any:
        return getattr(self._get_backend(), name)


storage: StorageBackend = _LazyStorageProxy()


def parse_range_header(range_header: str | None, file_size: int) -> tuple[int, int] | None:
    """Phân tích header Range (ví dụ: 'bytes=0-1023' hoặc 'bytes=1024-')."""
    if not range_header or not range_header.startswith("bytes="):
        return None

    range_val = range_header[len("bytes=") :].strip()
    if "," in range_val:
        range_val = range_val.split(",")[0].strip()

    parts = range_val.split("-")
    if len(parts) != 2:
        return None

    try:
        start_str, end_str = parts[0].strip(), parts[1].strip()
        if start_str and end_str:
            start, end = int(start_str), int(end_str)
        elif start_str:
            start, end = int(start_str), file_size - 1
        elif end_str:
            start, end = max(0, file_size - int(end_str)), file_size - 1
        else:
            return None

        if start < file_size:
            return max(0, start), min(end, file_size - 1)
        return None
    except ValueError:
        return None
