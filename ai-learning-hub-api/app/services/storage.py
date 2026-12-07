"""Dịch vụ lưu trữ tệp (Storage layer) với bảo vệ path traversal và HTTP Range."""

import contextlib
import uuid
from abc import ABC, abstractmethod
from pathlib import Path
from typing import BinaryIO

from app.core.config import settings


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


storage = LocalStorageBackend()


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
