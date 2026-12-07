"""Unit tests for SMTP email service with mock SMTP and dev outbox mode."""

import json
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from app.core.config import settings
from app.services.email_service import (
    render_deadline_reminder_template,
    render_password_reset_template,
    send_deadline_reminder_email,
    send_email,
    send_password_reset_email,
)


def test_render_password_reset_template() -> None:
    html = render_password_reset_template("Nguyễn Văn A", "ALH-A1B2C3D4")
    assert "Nguyễn Văn A" in html
    assert "ALH-A1B2C3D4" in html
    assert "Đặt lại mật khẩu" in html
    assert "Tuyệt đối không chia sẻ mã này" in html


def test_render_deadline_reminder_template() -> None:
    html = render_deadline_reminder_template(
        "Trần Thị B", "Bài tập Lập trình Python #1", "2026-11-25 23:59:59"
    )
    assert "Trần Thị B" in html
    assert "Bài tập Lập trình Python #1" in html
    assert "2026-11-25 23:59:59" in html
    assert "THÔNG BÁO HẠN CHÓT NỘP BÀI" in html


@pytest.mark.asyncio
async def test_send_email_dev_outbox_mode(tmp_path: Path) -> None:
    with (
        patch.object(settings, "mail_dev_mode", True),
        patch.object(settings, "mail_outbox_dir", str(tmp_path)),
    ):
        success = await send_password_reset_email(
            "student@tuhoc.edu.vn", "Sinh Viên Test", "ALH-99887766"
        )
        assert success is True

        # Check outbox contents
        json_files = list(tmp_path.glob("*.json"))
        html_files = list(tmp_path.glob("*.html"))
        assert len(json_files) == 1
        assert len(html_files) == 1

        meta = json.loads(json_files[0].read_text(encoding="utf-8"))
        assert meta["to"] == "student@tuhoc.edu.vn"
        assert "ALH-99887766" in meta["subject"]

        html_content = html_files[0].read_text(encoding="utf-8")
        assert "ALH-99887766" in html_content


@pytest.mark.asyncio
async def test_send_email_production_mock_smtp() -> None:
    mock_smtp_instance = MagicMock()

    with (
        patch.object(settings, "mail_dev_mode", False),
        patch("smtplib.SMTP", return_value=mock_smtp_instance),
    ):
        mock_smtp_instance.__enter__.return_value = mock_smtp_instance

        success = await send_deadline_reminder_email(
            "student2@tuhoc.edu.vn",
            "Sinh Viên 2",
            "Đồ án tốt nghiệp",
            "2026-12-31",
        )
        assert success is True

        # Verify SMTP server calls
        mock_smtp_instance.ehlo.assert_called()
        mock_smtp_instance.sendmail.assert_called_once()
        args, _ = mock_smtp_instance.sendmail.call_args
        assert args[0] == settings.smtp_from_email
        assert args[1] == ["student2@tuhoc.edu.vn"]
        assert len(args[2]) > 0


@pytest.mark.asyncio
async def test_send_email_smtp_failure_falls_back_to_outbox(tmp_path: Path) -> None:
    with (
        patch.object(settings, "mail_dev_mode", False),
        patch.object(settings, "mail_outbox_dir", str(tmp_path)),
        patch("smtplib.SMTP", side_effect=OSError("SMTP server unreachable")),
    ):
        success = await send_email(
            to_email="fallback@tuhoc.edu.vn",
            subject="Thử nghiệm lỗi",
            html_content="<p>Lỗi kết nối</p>",
        )
        # Returns False because SMTP failed, but safely saves to outbox without crashing
        assert success is False
        assert len(list(tmp_path.glob("*.json"))) == 1
