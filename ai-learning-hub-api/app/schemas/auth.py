"""Schemas phân hệ xác thực (LoginPayload, RegisterPayload)."""

from pydantic import BaseModel, ConfigDict, Field, field_validator


class LoginPayload(BaseModel):
    """Payload đăng nhập (code = mã sinh viên/cán bộ)."""

    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool | None = Field(default=None, alias="rememberMe")


class RegisterPayload(BaseModel):
    """Payload đăng ký (frontend gửi camelCase)."""

    model_config = ConfigDict(populate_by_name=True)

    full_name: str = Field(alias="fullName", min_length=1, max_length=255)
    code: str = Field(min_length=1, max_length=32)
    email: str | None = Field(default=None, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    confirm_password: str = Field(alias="confirmPassword", min_length=6, max_length=128)
    role: str = "student"
    major_id: str | None = Field(default=None, alias="majorId", max_length=64)
    class_name: str | None = Field(default=None, alias="className", max_length=20)
    agree_terms: bool = Field(default=False, alias="agreeTerms")

    @field_validator("email", mode="before")
    @classmethod
    def _empty_email_to_none(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return value


class ChangePasswordPayload(BaseModel):
    """Đổi mật khẩu; confirmPassword do frontend gửi."""

    model_config = ConfigDict(populate_by_name=True)

    current_password: str = Field(alias="currentPassword", min_length=8, max_length=128)
    new_password: str = Field(alias="newPassword", min_length=8, max_length=128)
    confirm_password: str = Field(alias="confirmPassword", min_length=8, max_length=128)


class ForgotPasswordPayload(BaseModel):
    """Payload quên mật khẩu (email đăng ký)."""

    email: str = Field(min_length=5, max_length=255)


class ResetPasswordPayload(BaseModel):
    """Đặt lại mật khẩu bằng token một lần (email-gateway là scope B2+)."""

    model_config = ConfigDict(populate_by_name=True)

    token: str = Field(min_length=6, max_length=128)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(alias="confirmPassword", min_length=8, max_length=128)
