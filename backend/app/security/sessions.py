"""DB-backed HttpOnly session authentication, RBAC guards, and double-submit CSRF protection."""

import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import User, UserSession, utcnow
from app.db.session import get_db
from app.security.crypto import sha256_hex

CSRF_COOKIE_NAME = "XSRF-TOKEN"
CSRF_HEADER_NAME = "X-XSRF-TOKEN"
CSRF_EXEMPT_PATHS = {"/api/v1/auth/login", "/api/v1/auth/register"}
MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _as_utc(dt: datetime) -> datetime:
    """Normalize naive SQLite datetimes to UTC for safe comparison."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def create_session(
    db: Session,
    user: User,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> tuple[str, str, UserSession]:
    """Create and persist a new DB-backed session, returning (raw_session_token, csrf_token, record)."""
    settings = get_settings()
    raw_token = secrets.token_urlsafe(32)
    csrf_token = secrets.token_urlsafe(24)
    token_hash = sha256_hex(raw_token)
    expires_at = utcnow() + timedelta(hours=settings.SESSION_TTL_HOURS)

    session_row = UserSession(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
        revoked=False,
        user_agent=user_agent[:255] if user_agent else None,
        ip_address=ip_address[:64] if ip_address else None,
    )
    db.add(session_row)
    db.commit()
    db.refresh(session_row)
    return raw_token, csrf_token, session_row


def set_auth_cookies(response: Response, raw_token: str, csrf_token: str) -> None:
    """Set HttpOnly session cookie and readable XSRF-TOKEN cookie."""
    settings = get_settings()
    max_age = settings.SESSION_TTL_HOURS * 3600

    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        path="/",
        max_age=max_age,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        path="/",
        max_age=max_age,
    )


def clear_auth_cookies(response: Response) -> None:
    """Clear session and CSRF cookies on logout."""
    settings = get_settings()
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/")


def _extract_session_token(request: Request) -> str | None:
    """Extract session cookie using configured cookie name with fallback."""
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name)
    if token:
        return token
    fallback = "medcbme_session" if settings.COOKIE_SECURE else "__Host-session"
    return request.cookies.get(fallback)


def revoke_session_by_token(db: Session, request: Request) -> None:
    """Revoke active session row matching request cookie, if present."""
    raw_token = _extract_session_token(request)
    if not raw_token:
        return
    token_hash = sha256_hex(raw_token)
    session_row = db.scalar(
        select(UserSession).where(UserSession.token_hash == token_hash)
    )
    if session_row and not session_row.revoked:
        session_row.revoked = True
        db.commit()


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Authenticate request via DB-backed HttpOnly session cookie."""
    raw_token = _extract_session_token(request)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    token_hash = sha256_hex(raw_token)
    session_row = db.scalar(
        select(UserSession).where(UserSession.token_hash == token_hash)
    )
    if (
        session_row is None
        or session_row.revoked
        or _as_utc(session_row.expires_at) <= utcnow()
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or revoked",
        )

    user = db.get(User, session_row.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account inactive or missing",
        )
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Enforce FACULTY_ADMIN role; returns 403 for students."""
    if current_user.role != "FACULTY_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty admin privileges required",
        )
    return current_user


def verify_csrf(request: Request) -> None:
    """Verify double-submit XSRF-TOKEN cookie against X-XSRF-TOKEN header on mutations."""
    if request.method not in MUTATING_METHODS:
        return
    if request.url.path in CSRF_EXEMPT_PATHS:
        return

    cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
    header_token = request.headers.get(CSRF_HEADER_NAME)
    if not cookie_token or not header_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing CSRF token",
        )
    if not hmac.compare_digest(cookie_token, header_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid CSRF token",
        )
