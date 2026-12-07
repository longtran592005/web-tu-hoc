"""Kiểm tra an toàn tệp tải lên (magic bytes, chống thực thi, quota, SHA-256)."""

import hashlib
from typing import BinaryIO

from app.core.config import settings
from app.core.errors import APIError

# Các chữ ký tệp thực thi / nguy hiểm bị cấm tuyệt đối
EXECUTABLE_SIGNATURES: list[tuple[bytes, int, str]] = [
    (b"MZ", 0, "Windows Executable/DLL (PE)"),
    (b"\x7fELF", 0, "Linux ELF binary"),
    (b"\xca\xfe\xba\xbe", 0, "Mach-O Universal / Java class"),
    (b"\xce\xfa\xed\xfe", 0, "Mach-O 32-bit"),
    (b"\xcf\xfa\xed\xfe", 0, "Mach-O 64-bit"),
    (b"#!", 0, "Executable script"),
]

# Phần mở rộng nguy hiểm cấm
DISALLOWED_EXTENSIONS = {
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".ps1",
    ".dll",
    ".so",
    ".dylib",
    ".msi",
    ".vbs",
    ".js",
    ".vbe",
    ".wsf",
    ".scr",
    ".com",
    ".pif",
    ".jar",
    ".py",
    ".php",
    ".jsp",
    ".asp",
    ".aspx",
}


def calculate_sha256(data: bytes | BinaryIO) -> str:
    """Tính mã băm SHA-256 của nội dung tệp."""
    hasher = hashlib.sha256()
    if isinstance(data, bytes):
        hasher.update(data)
    else:
        current_pos = data.tell() if hasattr(data, "tell") else 0
        data.seek(0)
        while chunk := data.read(65536):
            hasher.update(chunk)
        data.seek(current_pos)
    return hasher.hexdigest()


def detect_mime_and_validate(filename: str, content: bytes, file_size: int) -> tuple[str, str]:
    """Kiểm tra an toàn, magic bytes và trả về (resource_type, mime_type)."""
    # 1. Kiểm tra kích thước tối đa
    if file_size > settings.max_upload_size_bytes:
        msg = f"Kích thước tệp ({file_size} bytes) vượt giới hạn {settings.max_upload_size_bytes}"
        raise APIError(status=413, code="FILE_TOO_LARGE", message=msg)

    # 2. Kiểm tra phần mở rộng tệp
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""
    if ext in DISALLOWED_EXTENSIONS:
        raise APIError(
            status=415,
            code="UNSUPPORTED_MEDIA_TYPE",
            message=f"Định dạng tệp {ext} bị cấm do nguy cơ bảo mật",
        )

    # 3. Quét chữ ký thực thi (magic bytes nguy hiểm)
    for sig, offset, desc in EXECUTABLE_SIGNATURES:
        if len(content) >= offset + len(sig) and content[offset : offset + len(sig)] == sig:
            raise APIError(
                status=415,
                code="MALICIOUS_FILE_DETECTED",
                message=f"Tệp chứa chữ ký thực thi bị cấm: {desc}",
            )

    # 4. Kiểm tra magic bytes theo từng loại tài liệu
    if ext == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise APIError(
                status=400,
                code="INVALID_FILE_FORMAT",
                message="Nội dung tệp không phải PDF hợp lệ (thiếu %PDF-)",
            )
        return "pdf", "application/pdf"

    if ext == ".docx":
        if not content.startswith(b"PK\x03\x04"):
            raise APIError(
                status=400,
                code="INVALID_FILE_FORMAT",
                message="Tệp Word DOCX không hợp lệ (thiếu ZIP/PK)",
            )
        return "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    if ext == ".pptx":
        if not content.startswith(b"PK\x03\x04"):
            raise APIError(
                status=400,
                code="INVALID_FILE_FORMAT",
                message="Tệp PowerPoint PPTX không hợp lệ (thiếu ZIP/PK)",
            )
        return "slide", "application/vnd.openxmlformats-officedocument.presentationml.presentation"

    if ext == ".mp4":
        return "video", "video/mp4"

    if ext == ".webm":
        return "video", "video/webm"

    if ext in (".srt", ".vtt"):
        try:
            text = content.decode("utf-8", errors="replace")
            if "-->" not in text:
                raise APIError(
                    status=400,
                    code="INVALID_SUBTITLE",
                    message="Phụ đề không có mốc thời gian (-->)",
                )
            return "subtitle", "text/vtt" if ext == ".vtt" else "application/x-subrip"
        except Exception as e:
            if isinstance(e, APIError):
                raise
            raise APIError(
                status=400,
                code="INVALID_SUBTITLE",
                message="Không thể giải mã văn bản phụ đề",
            ) from e

    raise APIError(
        status=415,
        code="UNSUPPORTED_FILE_TYPE",
        message=f"Hệ thống chưa hỗ trợ định dạng tệp: {ext}",
    )
