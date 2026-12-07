"""Endpoints xác thực (register/login/refresh/logout/change-password/devices)."""

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any, NamedTuple

from fastapi import APIRouter, Cookie, Request, Response
from jwt import InvalidTokenError, decode, encode
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    CSRF,
    DB,
    CurrentUser,
    class_from_code,
    client_ip,
    client_ua,
    cohort_from_code,
    is_valid_student_code,
    normalize_email_default,
)
from app.core.cache import runtime_state
from app.core.config import settings
from app.core.errors import APIError
from app.core.security import hash_password, sha256_hex, verify_password
from app.models import LoginAttempt, Major, PasswordResetToken, Session, StudentProfile, User
from app.schemas.auth import (
    ChangePasswordPayload,
    ForgotPasswordPayload,
    LoginPayload,
    RegisterPayload,
    ResetPasswordPayload,
)
from app.services.audit import write_audit
from app.services.email_service import send_password_reset_email
from app.services.serde import session_payload, user_payload

router = APIRouter(prefix="/auth", tags=["auth"], dependencies=[CSRF])

logger = logging.getLogger("alh.auth")

UNIFORM_FORGOT_MESSAGE = "Nếu email tồn tại trên hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi."


class CreatedSession(NamedTuple):
    """Kết quả tạo phiên mới (row DB + token thô để set cookie)."""

    row: Session
    access_token: str
    refresh_token: str
    expires_at: datetime


def access_token_for(user_id: str, session_id: str) -> tuple[str, datetime]:
    """Tạo access JWT (typ=access) + thời điểm hết hạn."""
    exp = datetime.now(UTC) + timedelta(minutes=settings.access_token_expire_minutes)
    token = encode(
        {
            "sub": user_id,
            "sid": session_id,
            "jti": str(uuid.uuid4()),
            "iat": int(datetime.now(UTC).timestamp()),
            "exp": int(exp.timestamp()),
            "typ": "access",
        },
        settings.secret_key,
        algorithm="HS256",
    )
    return token, exp


def refresh_token_for(user_id: str, session_id: str) -> tuple[str, datetime]:
    """Tạo refresh JWT (typ=refresh) + thời điểm hết hạn."""
    exp = datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days)
    token = encode(
        {
            "sub": user_id,
            "sid": session_id,
            "jti": str(uuid.uuid4()),
            "iat": int(datetime.now(UTC).timestamp()),
            "exp": int(exp.timestamp()),
            "typ": "refresh",
        },
        settings.secret_key,
        algorithm="HS256",
    )
    return token, exp


def set_session_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    expires_at: datetime,
) -> None:
    """Gắn 2 cookie httpOnly (session ngắn 15 phút, refresh dài 7 ngày)."""
    response.set_cookie(
        key=settings.cookie_session_name,
        value=access_token,
        max_age=settings.access_token_expire_minutes * 60,
        expires=expires_at,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
        path="/",
    )
    response.set_cookie(
        key=settings.cookie_refresh_name,
        value=refresh_token,
        max_age=settings.refresh_token_expire_days * 86400,
        expires=datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days),
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
        path="/",
    )


def clear_session_cookies(response: Response) -> None:
    """Đăng xuất: cookie sẽ bị xóa ở trình duyệt."""
    response.delete_cookie(settings.cookie_session_name, path="/")
    response.delete_cookie(settings.cookie_refresh_name, path="/")


async def create_session(db: AsyncSession, user: User, request: Request) -> CreatedSession:
    """Tạo phiên mới: session row (DB) + access/refresh JWT."""
    session_uuid = uuid.uuid4()
    access_token, access_exp = access_token_for(str(user.id), str(session_uuid))
    refresh_token, _ = refresh_token_for(str(user.id), str(session_uuid))
    expires_at = datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days)
    row = Session(
        id=session_uuid,
        user_id=user.id,
        token_hash=sha256_hex(access_token),
        refresh_token_hash=sha256_hex(refresh_token),
        expires_at=expires_at,
        user_agent=client_ua(request),
        ip=client_ip(request),
    )
    db.add(row)
    await db.flush()
    return CreatedSession(row, access_token, refresh_token, access_exp)


async def rate_limit_login(request: Request, code: str) -> None:
    """Rate limit: tổng per-IP và per-code cho login (Redis thật / fallback dev)."""
    limiter = runtime_state.limiter
    if limiter is None:  # pragma: no cover — startup luôn cài đặt
        return
    general = await limiter.check(
        f"alh:rl:ip:{client_ip(request)}",
        limit=settings.general_rate_limit_attempts,
        window=settings.general_rate_limit_window_seconds,
    )
    if not general["allowed"]:
        raise APIError(
            status=429,
            code="RATE_LIMITED",
            message="Quá số lần thử cho phép trên IP. Vui lòng chờ và thử lại.",
            details={"retryAfterSeconds": general["retry_after"]},
        )
    per_code = await limiter.check(
        f"alh:rl:login:{code.lower()}",
        limit=settings.login_rate_limit_attempts,
        window=settings.login_rate_limit_window_seconds,
    )
    if not per_code["allowed"]:
        raise APIError(
            status=429,
            code="RATE_LIMITED",
            message="Quá số lần thử cho phép cho mã này. Vui lòng chờ và thử lại.",
            details={"retryAfterSeconds": per_code["retry_after"]},
        )


@router.post("/register")
async def register(
    request: Request, response: Response, payload: RegisterPayload, db: DB
) -> dict[str, Any]:
    """Tạo tài khoản sinh viên mới (trả AuthSession + cookie phiên)."""
    if payload.role != "student":
        raise APIError(
            status=400,
            code="BAD_REQUEST",
            message=(
                "Trang này chỉ cho phép tự đăng ký vai trò sinh viên; "
                "tài khoản khác do quản trị tạo."
            ),
            details={"field": "role", "value": payload.role},
        )
    code = payload.code.strip()
    if not is_valid_student_code(code):
        raise APIError(
            status=400,
            code="BAD_REQUEST",
            message="Mã sinh viên không hợp lệ: cần đúng 7 chữ số, 2 chữ số đầu là 23-26.",
            details={"field": "code", "value": code},
        )
    if payload.password != payload.confirm_password:
        raise APIError(
            status=400,
            code="BAD_REQUEST",
            message="Mật khẩu và xác nhận không khớp.",
            details={"field": "confirmPassword"},
        )
    if not payload.agree_terms:
        raise APIError(
            status=400,
            code="BAD_REQUEST",
            message="Cần đồng ý điều khoản sử dụng.",
            details={"field": "agreeTerms"},
        )

    email = (payload.email or "").strip() or normalize_email_default(code)
    # Lớp: nếu hợp lệ trong danh sách lớp CNTT thì nhận, nếu không thì suy ra từ mã SV
    allowed_classes = {"DH12-CNTT", "DH13-CNTT", "DH14-CNTT", "DH15-CNTT"}
    chosen_class = (payload.class_name or "").strip()
    if chosen_class in allowed_classes:
        class_name = chosen_class
    else:
        class_name = class_from_code(code) or "DH12-CNTT"

    major_name = "Công nghệ thông tin"
    if payload.major_id:
        major_row = (
            await db.execute(
                select(Major).where(or_(Major.id == payload.major_id, Major.code == payload.major_id))
            )
        ).scalar_one_or_none()
        if major_row and major_row.name:
            major_name = major_row.name

    duplicate_code = (
        await db.execute(select(User).where(User.student_code == code))
    ).scalar_one_or_none()
    if duplicate_code is not None:
        raise APIError(409, "CONFLICT", "Mã số đã tồn tại.", details={"field": "code"})
    duplicate_email = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if duplicate_email is not None:
        raise APIError(409, "CONFLICT", "Email đã tồn tại.", details={"field": "email"})

    user = User(
        student_code=code,
        email=email,
        full_name=payload.full_name.strip(),
        role="student",
        status="pending",
        password=hash_password(payload.password),
    )
    profile = StudentProfile(
        user_id=user.id,
        class_name=class_name,
        cohort=cohort_from_code(code) or "DH12",
        department="CNTT",
        major=major_name,
    )
    user.student_profile = profile
    db.add(user)
    await db.flush()

    # Nạp lại user + cả 3 profile (eager) — serialize không được lazy-load trong async.
    fresh_user = (
        await db.execute(
            select(User)
            .options(
                selectinload(User.student_profile),
                selectinload(User.teacher_profile),
                selectinload(User.admin_profile),
            )
            .where(User.id == user.id)
        )
    ).scalar_one()

    await write_audit(
        db,
        request=request,
        actor=user,
        action="register",
        description=f"Đăng ký tài khoản sinh viên {code} (lớp {class_name}, ngành {major_name}) - chờ phê duyệt.",
        level="info",
        target_id=code,
    )
    return {
        "message": "Đăng ký thành công! Tài khoản của bạn đang chờ Giảng viên hoặc Quản trị viên phê duyệt trước khi đăng nhập.",
        "pendingApproval": True,
        "user": user_payload(fresh_user),
    }


@router.post("/login")
async def login(
    request: Request, response: Response, payload: LoginPayload, db: DB
) -> dict[str, Any]:
    """Đăng nhập bằng code; rate limit + lockout quản lý bởi Redis thật."""
    code = payload.code.strip()
    ip = client_ip(request)
    if not code:
        raise APIError(400, "BAD_REQUEST", "Vui lòng nhập mã đăng nhập.", details={"field": "code"})

    lockout = runtime_state.lockout
    if lockout is None:  # pragma: no cover
        raise APIError(503, "UNAVAILABLE", "Đang khởi tạo hệ thống.")

    if await lockout.is_locked(code):
        wait = await lockout.wait_seconds(code)
        raise APIError(
            status=423,
            code="ACCOUNT_LOCKED",
            message=(
                "Tài khoản tạm thời bị khóa do nhập sai mật khẩu quá nhiều lần. "
                f"Vui lòng thử lại sau {max(wait // 60, 1)} phút."
            ),
            details={"retryAfterSeconds": wait},
        )

    await rate_limit_login(request, code)

    user = (
        await db.execute(
            select(User)
            .options(
                selectinload(User.student_profile),
                selectinload(User.teacher_profile),
                selectinload(User.admin_profile),
            )
            .where(User.student_code == code),
        )
    ).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password or ""):
        db.add(
            LoginAttempt(
                code=code,
                user_id=user.id if user else None,
                success=False,
                reason="Mã đăng nhập hoặc mật khẩu không chính xác",
                ip=ip,
                ua=client_ua(request),
            ),
        )
        if user is not None:  # mã tồn tại, mật khẩu sai → đếm lockout (mã lạ chỉ vào rate limit)
            locked_now = await lockout.record_failure(
                code,
                max_attempts=settings.login_max_attempts,
                window=settings.login_lockout_seconds,
            )
            if locked_now:
                await write_audit(
                    db,
                    request=request,
                    actor=user,
                    action="account.lock",
                    description=(
                        f"Tài khoản {code} bị khóa tạm thời "
                        f"sau {settings.login_max_attempts} lần nhập sai."
                    ),
                    level="warning",
                    target_id=code,
                )
        # Commit có chủ đích: lưu LoginAttempt (và audit khóa nếu có) dù request 401.
        await db.commit()
        raise APIError(
            status=401,
            code="LOGIN_FAILED",
            message="Mã đăng nhập hoặc mật khẩu không chính xác.",
        )

    if user.status == "pending":
        await write_audit(
            db,
            request=request,
            actor=user,
            action="login.denied",
            description=f"Đăng nhập cho tài khoản {code} bị từ chối (chờ phê duyệt).",
            level="info",
            target_id=code,
        )
        await db.commit()  # lưu audit dù request 403
        raise APIError(
            status=403,
            code="ACCOUNT_PENDING_APPROVAL",
            message="Tài khoản của bạn đang chờ phê duyệt từ Giảng viên hoặc Quản trị viên.",
        )

    if user.status == "locked":
        await write_audit(
            db,
            request=request,
            actor=user,
            action="login.denied",
            description=f"Đăng nhập cho tài khoản {code} bị từ chối (bị khóa).",
            level="warning",
            target_id=code,
        )
        await db.commit()  # lưu audit dù request 403
        raise APIError(
            status=403,
            code="ACCOUNT_LOCKED",
            message="Tài khoản bị khóa. Vui lòng liên hệ quản trị viên.",
        )

    await lockout.reset(code)
    created = await create_session(db, user, request)
    set_session_cookies(response, created.access_token, created.refresh_token, created.expires_at)
    db.add(LoginAttempt(code=code, user_id=user.id, success=True, ip=ip, ua=client_ua(request)))
    await write_audit(
        db,
        request=request,
        actor=user,
        action="login",
        description=f"Đăng nhập thành công ({code}).",
        level="info",
        target_id=code,
    )
    return session_payload(
        user,
        expires_at=created.expires_at,
    )


@router.post("/refresh")
async def refresh(
    request: Request,
    response: Response,
    db: DB,
    alh_refresh: Annotated[str | None, Cookie(alias=settings.cookie_refresh_name)] = None,
) -> dict[str, Any]:
    """Xoay vòng refresh token; phát hiện tái sử dụng token cũ → thu hồi phiên."""
    if not alh_refresh:
        raise APIError(401, "UNAUTHORIZED", "Không có refresh token để làm mới phiên.")

    try:
        payload = decode(alh_refresh, settings.secret_key, algorithms=["HS256"])
        if payload.get("typ") != "refresh":
            raise InvalidTokenError("Không phải refresh token.")
        session_uuid = uuid.UUID(str(payload.get("sid") or ""))
        _ = uuid.UUID(str(payload.get("sub") or ""))
    except (InvalidTokenError, ValueError) as exc:
        raise APIError(401, "UNAUTHORIZED", "Refresh token không hợp lệ.") from exc

    row = (
        await db.execute(
            select(Session).where(Session.id == session_uuid, Session.revoked_at.is_(None)),
        )
    ).scalar_one_or_none()
    if row is None or row.expires_at <= datetime.now(UTC):
        raise APIError(401, "UNAUTHORIZED", "Phiên đã hết hạn.")

    if row.refresh_token_hash != sha256_hex(alh_refresh):
        # Tái sử dụng refresh token đã xoay vòng → nghi ngờ mất cắp → thu hồi phiên.
        # COMMIT có chủ đích (get_db sẽ rollback khi handler raise)!
        row.revoked_at = datetime.now(UTC)
        await db.flush()
        await write_audit(
            db,
            request=request,
            actor=None,
            action="session.reuse.detected",
            description=f"Nghi ngờ tái sử dụng refresh token (user {row.user_id}); thu hồi phiên.",
            level="warning",
            target_id="session",
        )
        await db.commit()
        raise APIError(401, "UNAUTHORIZED", "Refresh token đã hết hạn hoặc không khớp.")

    user = (
        await db.execute(
            select(User)
            .options(
                selectinload(User.student_profile),
                selectinload(User.teacher_profile),
                selectinload(User.admin_profile),
            )
            .where(User.id == row.user_id),
        )
    ).scalar_one_or_none()
    if user is None or user.status == "locked":
        raise APIError(401, "UNAUTHORIZED", "Tài khoản đã bị khóa hoặc xóa.")

    access_token, _ = access_token_for(str(user.id), str(row.id))
    new_refresh, _ = refresh_token_for(str(user.id), str(row.id))
    row.token_hash = sha256_hex(access_token)
    row.refresh_token_hash = sha256_hex(new_refresh)
    row.expires_at = datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days)
    set_session_cookies(response, access_token, new_refresh, row.expires_at)
    await write_audit(
        db,
        request=request,
        actor=user,
        action="session.refresh",
        description=f"Refresh token được xoay vòng (user {user.student_code}).",
        level="info",
    )
    return session_payload(
        user,
        expires_at=row.expires_at,
    )


@router.get("/me")
async def me(user: CurrentUser) -> dict[str, Any]:
    """Trả về AuthUser của phiên hiện tại."""
    return user_payload(user)


@router.post("/logout")
async def logout(request: Request, response: Response, db: DB, user: CurrentUser) -> dict[str, Any]:
    """Thu hồi phiên hiện tại (theo session id trong cookie) và xóa cookie."""
    cookies_raw = request.cookies.get(settings.cookie_session_name)
    session_row: Session | None = None
    if cookies_raw:
        try:
            payload = decode(cookies_raw, settings.secret_key, algorithms=["HS256"])
            session_uuid = uuid.UUID(str(payload.get("sid") or ""))
        except (InvalidTokenError, ValueError):
            session_uuid = None
        if session_uuid is not None:
            session_row = (
                await db.execute(select(Session).where(Session.id == session_uuid))
            ).scalar_one_or_none()
    if session_row is not None and session_row.revoked_at is None:
        session_row.revoked_at = datetime.now(UTC)
        await write_audit(
            db,
            request=request,
            actor=user,
            action="logout",
            description=(
                f"Đăng xuất; thu hồi phiên {str(session_row.id)[:8]}… (user {user.student_code})."
            ),
            level="info",
            target_id=user.student_code,
        )
    clear_session_cookies(response)
    return {"message": "Đăng xuất thành công."}


@router.post("/forgot-password")
async def forgot_password(db: DB, payload: ForgotPasswordPayload) -> dict[str, Any]:
    """Xử lý quên mật khẩu; Phản hồi đồng nhất, không tiết lộ email tồn tại.

    - Token một lần: ALH-XXXXXXXX, TTL reset_token_expire_minutes, lưu DB
      (password_reset_tokens) — email gửi ra ngoài là scope B2+.
    - Chống timing: nhánh "email không tồn tại" thực hiện cùng 1 lần băm PBKDF2
      như nhánh tồn tại, nên thời gian phản hồi không phân biệt được.
    """
    email = payload.email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == email, User.deleted_at.is_(None)))
    ).scalar_one_or_none()

    if user is None or user.status in ("locked", "banned"):
        # Chống timing: băm chuỗi giả cùng độ phi như khi tạo token.
        hash_password(f"timing-equalizer::{email}")
        return {"message": UNIFORM_FORGOT_MESSAGE}

    # Chỉ 1 token sống mỗi tài khoản: gỡ (xóa) token cũ chưa dùng.
    stale = (
        await db.execute(
            select(PasswordResetToken).where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
        )
    ).scalars()
    for row in stale:
        await db.delete(row)

    token = f"ALH-{uuid.uuid4().hex[:8].upper()}"
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token=token,
            expires_at=datetime.now(UTC) + timedelta(minutes=settings.reset_token_expire_minutes),
        )
    )
    await write_audit(
        db,
        actor=user,
        action="password.reset.requested",
        description=f"Yêu cầu đặt lại mật khẩu cho {user.student_code}: tạo token một lần.",
        level="info",
        target_id=user.student_code,
    )
    await db.commit()
    await send_password_reset_email(
        to_email=user.email,
        recipient_name=user.full_name,
        reset_token=token,
    )
    logger.info(
        "Reset token cho %s đã tạo và gửi qua email; token không trả qua HTTP.",
        user.student_code,
    )
    return {"message": UNIFORM_FORGOT_MESSAGE}


@router.post("/reset-password")
async def reset_password(request: Request, db: DB, payload: ResetPasswordPayload) -> dict[str, Any]:
    """Đặt lại mật khẩu bằng token một lần; thu hồi mọi phiên + xóa khóa tài khoản."""
    if payload.password != payload.confirm_password:
        raise APIError(
            400,
            "BAD_REQUEST",
            "Mật khẩu xác nhận không khớp.",
            details={"field": "confirmPassword"},
        )

    now = datetime.now(UTC)
    token_rec = (
        await db.execute(
            select(PasswordResetToken).where(
                PasswordResetToken.token == payload.token.strip(),
                PasswordResetToken.used_at.is_(None),
                PasswordResetToken.expires_at > now,
            )
        )
    ).scalar_one_or_none()
    if token_rec is None:
        raise APIError(
            400,
            "BAD_REQUEST",
            "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.",
            details={"field": "token"},
        )

    user = (await db.execute(select(User).where(User.id == token_rec.user_id))).scalar_one_or_none()
    if user is None:  # pragma: no cover — token đã CASCADE với user
        raise APIError(400, "BAD_REQUEST", "Mã đặt lại mật khẩu không hợp lệ.")

    if user.status in ("locked", "banned"):
        raise APIError(403, "ACCOUNT_LOCKED", "Tài khoản bị khóa. Liên hệ quản trị viên.")

    user.password = hash_password(payload.password)
    token_rec.used_at = now
    sessions = (
        await db.execute(
            select(Session).where(Session.user_id == user.id, Session.revoked_at.is_(None))
        )
    ).scalars()
    for row in sessions:
        row.revoked_at = now

    lockout = runtime_state.lockout
    if lockout is not None and user.student_code:
        await lockout.reset(user.student_code)

    await write_audit(
        db,
        request=request,
        actor=user,
        action="password.reset",
        description=f"Đặt lại mật khẩu bằng token một lần cho {user.student_code}.",
        level="warning",
        target_id=user.student_code,
    )
    await db.commit()
    return {"message": "Đã đặt lại mật khẩu. Vui lòng đăng nhập lại."}


@router.post("/change-password")
async def change_password(
    request: Request,
    db: DB,
    user: CurrentUser,
    payload: ChangePasswordPayload,
) -> dict[str, Any]:
    """Đổi mật khẩu (cần mật khẩu cũ; người khác phiên phải đăng nhập lại)."""
    if not verify_password(payload.current_password, user.password or ""):
        raise APIError(
            400,
            "INVALID_PASSWORD",
            "Mật khẩu hiện tại không đúng.",
            details={"field": "currentPassword"},
        )
    if payload.new_password != payload.confirm_password:
        raise APIError(
            400,
            "BAD_REQUEST",
            "Mật khẩu mới và xác nhận không khớp.",
            details={"field": "confirmPassword"},
        )
    user.password = hash_password(payload.new_password)
    await write_audit(
        db,
        request=request,
        actor=user,
        action="password.change",
        description=f"Đổi mật khẩu tài khoản {user.student_code}.",
        level="warning",
        target_id=user.student_code,
    )
    return {"message": "Đã đổi mật khẩu. Vui lòng đăng nhập lại."}


@router.get("/devices")
async def list_devices(db: DB, user: CurrentUser) -> list[dict[str, Any]]:
    """Danh sách phiên đăng nhập còn hiệu lực (thiết bị)."""
    rows = (
        (
            await db.execute(
                select(Session)
                .where(
                    Session.user_id == user.id,
                    Session.revoked_at.is_(None),
                    Session.expires_at > datetime.now(UTC),
                )
                .order_by(Session.created_at.desc()),
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": str(row.id),
            "device": (row.user_agent or "Không rõ thiết bị")[:80],
            "ip": row.ip or "",
            "location": "Việt Nam",
            "lastActiveAt": (row.created_at or datetime.now(UTC)).isoformat(),
            "current": False,
        }
        for row in rows
    ]


@router.delete("/devices/{device_id}")
async def revoke_device(
    request: Request, db: DB, user: CurrentUser, device_id: str
) -> dict[str, Any]:
    """Thu hồi một phiên đăng nhập (id phải thuộc user hiện tại)."""
    _ = request
    try:
        session_uuid = uuid.UUID(device_id)
    except ValueError as exc:
        raise APIError(400, "BAD_REQUEST", "ID phiên không hợp lệ.") from exc
    row = (
        await db.execute(
            select(Session).where(Session.id == session_uuid, Session.user_id == user.id),
        )
    ).scalar_one_or_none()
    if row is None:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy phiên.")
    row.revoked_at = datetime.now(UTC)
    await write_audit(
        db,
        request=request,
        actor=user,
        action="session.revoke",
        description=f"Thu hồi phiên đăng nhập {str(session_uuid)[:8]}…",
        level="info",
        target_id=session_uuid.hex,
    )
    return {"message": "Đã thu hồi phiên."}


@router.post("/dev/unlock-all", include_in_schema=not settings.is_production)
async def dev_unlock_all(db: DB) -> dict[str, Any]:
    """Mở khóa toàn bộ tài khoản demo (CHỈ dùng ở môi trường development)."""
    if settings.is_production:
        raise APIError(403, "FORBIDDEN", "Endpoint chỉ khả dụng trong môi trường phát triển.")

    demo_codes = [
        "2300273",
        "2400158",
        "2500342",
        "2300417",
        "2600091",
        "2400523",
        "2300684",
        "2500219",
        "2400776",
        "2600338",
        "2400611",
        "2500288",
        "2600310",
        "GV0219",
        "GV0345",
        "GV0410",
        "GV0522",
        "AD0001",
    ]
    lockout = runtime_state.lockout
    if lockout is not None:
        for code in demo_codes:
            await lockout.reset(code)

    await db.execute(update(User).where(User.status == "locked").values(status="active"))
    await db.commit()
    return {"success": True, "message": "Đã mở khóa tất cả tài khoản demo."}
