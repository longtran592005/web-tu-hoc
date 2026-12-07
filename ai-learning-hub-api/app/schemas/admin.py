"""Schemas phân hệ admin (import CSV, đổi vai trò, cấu hình AI)."""

from pydantic import BaseModel, ConfigDict, Field

VALID_ROLES: frozenset[str] = frozenset({"student", "teacher", "admin"})


class ImportCsvPayload(BaseModel):
    """Nội dung CSV người dùng (được gửi từ dialog Nhập CSV)."""

    model_config = ConfigDict(populate_by_name=True)

    file_content: str = Field(alias="fileContent")


class UserRolePayload(BaseModel):
    """Đổi vai trò user."""

    role: str

    @property
    def is_valid(self) -> bool:
        """Role phải là 1 trong student/teacher/admin."""
        return self.role in VALID_ROLES


class AssignPayload(BaseModel):
    """Gán lớp cho giảng viên (mệnh chồng CC bao chưa dùng)."""

    course_ids: list[str] = Field(default_factory=list, alias="courseIds")
    class_ids: list[str] = Field(default_factory=list, alias="classIds")
