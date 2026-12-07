"""SMTP Email Service with standalone HTML templates and dev outbox fallback.

Scope: C3 - Gửi email thông báo thật qua SMTP cấu hình được (quên mật khẩu, deadline).
- Chế độ dev: ghi log + file vào data/outbox/.
- Chế độ production: kết nối SMTP với TLS/auth.
- Mẫu HTML thuần, tự chứa, không phụ thuộc tài nguyên ngoài.
"""

from __future__ import annotations

import asyncio
import json
import logging
import smtplib
import uuid
from datetime import UTC, datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

from app.core.config import settings

logger = logging.getLogger("alh.email")


def render_password_reset_template(recipient_name: str, reset_token: str) -> str:
    """HTML template thuần cho email đặt lại mật khẩu."""
    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đặt lại mật khẩu - Tự Học ALH</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }}
    .container {{ max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; }}
    .header {{ background: linear-gradient(135deg, #1d4ed8, #2563eb); color: #ffffff; padding: 32px 24px; text-align: center; }}
    .header h1 {{ margin: 0; font-size: 22px; font-weight: 700; }}
    .content {{ padding: 32px 24px; }}
    .greeting {{ font-size: 16px; font-weight: 600; margin-bottom: 16px; }}
    .token-box {{ background-color: #eff6ff; border: 2px dashed #3b82f6; border-radius: 8px; padding: 18px; text-align: center; margin: 24px 0; }}
    .token-code {{ font-size: 28px; font-weight: 800; letter-spacing: 4px; color: #1e40af; font-family: monospace; }}
    .token-hint {{ font-size: 13px; color: #64748b; margin-top: 8px; }}
    .footer {{ background: #f1f5f9; padding: 20px 24px; font-size: 12px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; }}
    .warning {{ font-size: 13px; color: #b45309; background: #fef3c7; padding: 12px; border-radius: 6px; margin-top: 20px; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>HỆ THỐNG TỰ HỌC THÔNG MINH (ALH)</h1>
    </div>
    <div class="content">
      <div class="greeting">Xin chào {recipient_name},</div>
      <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản học tập của bạn.</p>
      <p>Vui lòng sử dụng mã xác thực bảo mật một lần (OTP) bên dưới để hoàn tất việc đổi mật khẩu:</p>
      
      <div class="token-box">
        <div class="token-code">{reset_token}</div>
        <div class="token-hint">Mã có hiệu lực trong vòng {settings.reset_token_expire_minutes} phút</div>
      </div>

      <div class="warning">
        <strong>Lưu ý bảo mật:</strong> Tuyệt đối không chia sẻ mã này với bất kỳ ai. Nếu bạn không gửi yêu cầu này, vui lòng bỏ qua thư hoặc thông báo ngay cho ban quản trị.
      </div>
    </div>
    <div class="footer">
      <p>© {datetime.now(UTC).year} Hệ thống Tự học ALH. Thư được gửi tự động, vui lòng không phản hồi.</p>
    </div>
  </div>
</body>
</html>"""


def render_deadline_reminder_template(
    recipient_name: str, assignment_title: str, due_date_str: str
) -> str:
    """HTML template thuần cho thông báo hạn chót nộp bài."""
    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Nhắc nhở hạn nộp bài - Tự Học ALH</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }}
    .container {{ max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; }}
    .header {{ background: linear-gradient(135deg, #b45309, #d97706); color: #ffffff; padding: 28px 24px; text-align: center; }}
    .header h1 {{ margin: 0; font-size: 20px; font-weight: 700; }}
    .content {{ padding: 28px 24px; }}
    .badge {{ display: inline-block; background: #fee2e2; color: #991b1b; padding: 4px 10px; border-radius: 9999px; font-size: 12px; font-weight: 700; text-transform: uppercase; }}
    .due-box {{ background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; padding: 16px; margin: 20px 0; }}
    .due-title {{ font-size: 16px; font-weight: 700; color: #92400e; }}
    .due-time {{ font-size: 14px; color: #b45309; margin-top: 6px; font-weight: 600; }}
    .footer {{ background: #f1f5f9; padding: 18px 24px; font-size: 12px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>THÔNG BÁO HẠN CHÓT NỘP BÀI</h1>
    </div>
    <div class="content">
      <div class="badge">Sắp đến hạn</div>
      <p style="margin-top: 14px;">Xin chào <strong>{recipient_name}</strong>,</p>
      <p>Bạn có bài tập sắp đến hạn nộp trên hệ thống học tập:</p>
      
      <div class="due-box">
        <div class="due-title">📝 {assignment_title}</div>
        <div class="due-time">⏰ Hạn nộp: {due_date_str} (Giờ Việt Nam UTC+7)</div>
      </div>

      <p>Hãy truy cập cổng học tập để kiểm tra yêu cầu và nộp bài trước thời hạn quy định.</p>
    </div>
    <div class="footer">
      <p>© {datetime.now(UTC).year} Hệ thống Tự học ALH. Thư được gửi tự động, vui lòng không phản hồi.</p>
    </div>
  </div>
</body>
</html>"""


def _save_to_outbox(
    to_email: str, subject: str, html_content: str, text_content: str | None = None
) -> Path:
    """Ghi email ra thư mục outbox trong chế độ development hoặc khi không có SMTP."""
    outbox_dir = Path(settings.mail_outbox_dir)
    outbox_dir.mkdir(parents=True, exist_ok=True)

    ts = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
    msg_id = uuid.uuid4().hex[:8]
    filename = f"{ts}_{msg_id}"

    meta_file = outbox_dir / f"{filename}.json"
    html_file = outbox_dir / f"{filename}.html"

    meta_payload = {
        "id": msg_id,
        "to": to_email,
        "from": f"{settings.smtp_from_name} <{settings.smtp_from_email}>",
        "subject": subject,
        "sentAt": datetime.now(UTC).isoformat(),
        "textContent": text_content or "",
    }
    meta_file.write_text(json.dumps(meta_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    html_file.write_text(html_content, encoding="utf-8")

    logger.info("Email đã lưu vào outbox: %s (tới: %s)", meta_file, to_email)
    return meta_file


def _send_smtp_blocking(to_email: str, subject: str, html_content: str, text_content: str) -> None:
    """Thực thi gửi SMTP đồng bộ qua thư viện smtplib."""
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
    msg["To"] = to_email

    msg.attach(MIMEText(text_content, "plain", "utf-8"))
    msg.attach(MIMEText(html_content, "html", "utf-8"))

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
        server.ehlo()
        if settings.smtp_use_tls:
            server.starttls()
            server.ehlo()
        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user, settings.smtp_password)
        server.sendmail(settings.smtp_from_email, [to_email], msg.as_string())


async def send_email(
    to_email: str,
    subject: str,
    html_content: str,
    text_content: str | None = None,
) -> bool:
    """Gửi email qua SMTP hoặc lưu outbox nếu ở chế độ dev."""
    plain_text = text_content or f"{subject}\n\nVui lòng xem phiên bản HTML để đọc nội dung đầy đủ."

    if settings.mail_dev_mode:
        _save_to_outbox(to_email, subject, html_content, plain_text)
        return True

    # Production mode: Thử gửi SMTP thật
    try:
        await asyncio.to_thread(_send_smtp_blocking, to_email, subject, html_content, plain_text)
        logger.info("Đã gửi email thành công tới %s (Subject: %s)", to_email, subject)
        return True
    except Exception as exc:
        logger.warning(
            "Gửi email qua SMTP thất bại (%s): %s. Đang lưu dự phòng vào outbox.",
            settings.smtp_host,
            exc,
        )
        _save_to_outbox(to_email, subject, html_content, plain_text)
        return False


async def send_password_reset_email(to_email: str, recipient_name: str, reset_token: str) -> bool:
    """Gửi email mã đặt lại mật khẩu."""
    subject = f"[{reset_token}] Mã đặt lại mật khẩu - Hệ thống Tự học ALH"
    html = render_password_reset_template(recipient_name, reset_token)
    text = (
        f"Xin chào {recipient_name},\n\n"
        f"Mã đặt lại mật khẩu một lần của bạn là: {reset_token}\n"
        f"Mã có hiệu lực trong vòng {settings.reset_token_expire_minutes} phút.\n"
        "Tuyệt đối không chia sẻ mã này với người khác."
    )
    return await send_email(to_email, subject, html, text)


async def send_deadline_reminder_email(
    to_email: str, recipient_name: str, assignment_title: str, due_date_str: str
) -> bool:
    """Gửi email nhắc nhở hạn chót nộp bài."""
    subject = f"⏰ Nhắc nhở hạn nộp: {assignment_title} - Tự học ALH"
    html = render_deadline_reminder_template(recipient_name, assignment_title, due_date_str)
    text = (
        f"Xin chào {recipient_name},\n\n"
        f"Bài tập '{assignment_title}' sắp đến hạn nộp vào: {due_date_str} (Giờ VN).\n"
        "Vui lòng hoàn thành và nộp bài đúng hạn."
    )
    return await send_email(to_email, subject, html, text)
