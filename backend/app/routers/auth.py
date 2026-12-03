"""Authentication endpoints: login, register, logout, and current profile."""

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import User
from app.db.session import get_db
from app.routers import client_ip, write_audit_log
from app.schemas import LoginRequest, RegisterRequest, UserProfile
from app.security.passwords import hash_password, verify_password
from app.security.sessions import (
    clear_auth_cookies,
    create_session,
    get_current_user,
    revoke_session_by_token,
    set_auth_cookies,
    verify_csrf,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=UserProfile)
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> UserProfile:
    """Authenticate user with Argon2id and issue HttpOnly session + XSRF-TOKEN cookies."""
    user = db.scalar(select(User).where(User.email == body.email))
    if user is None or not user.is_active or not verify_password(body.password, user.password_hash):
        write_audit_log(
            db,
            actor=None,
            actor_email=body.email,
            action="LOGIN_FAILED",
            target_type="user",
            target_id=body.email,
            details={"reason": "invalid_credentials"},
            ip_address=client_ip(request),
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    raw_token, csrf_token, _ = create_session(
        db,
        user=user,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip(request),
    )
    set_auth_cookies(response, raw_token, csrf_token)

    write_audit_log(
        db,
        actor=user,
        action="LOGIN",
        target_type="user",
        target_id=user.id,
        details={"role": user.role},
        ip_address=client_ip(request),
    )
    db.commit()
    return UserProfile.model_validate(user)


@router.post("/register", response_model=UserProfile, status_code=status.HTTP_201_CREATED)
def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> UserProfile:
    """Register a new student account (public self-registration cannot grant FACULTY_ADMIN)."""
    if body.role != "STUDENT":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration is restricted to STUDENT accounts",
        )

    if db.scalar(select(User).where(User.email == body.email)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    roll_clean = body.roll_number.strip() if body.roll_number else None
    if roll_clean and db.scalar(select(User).where(User.roll_number == roll_clean)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this roll number already exists",
        )

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        full_name=body.full_name.strip(),
        role="STUDENT",
        roll_number=roll_clean,
        phase=body.phase,
        is_active=True,
    )
    db.add(user)
    db.flush()

    write_audit_log(
        db,
        actor=user,
        action="REGISTER",
        target_type="user",
        target_id=user.id,
        details={"role": user.role, "phase": user.phase},
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(user)

    raw_token, csrf_token, _ = create_session(
        db,
        user=user,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip(request),
    )
    set_auth_cookies(response, raw_token, csrf_token)
    return UserProfile.model_validate(user)


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(get_current_user), Depends(verify_csrf)],
)
def logout(
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Revoke active session token and clear authentication cookies."""
    revoke_session_by_token(db, request)
    clear_auth_cookies(response)
    write_audit_log(
        db,
        actor=current_user,
        action="LOGOUT",
        target_type="user",
        target_id=current_user.id,
        details={},
        ip_address=client_ip(request),
    )
    db.commit()
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=UserProfile)
def me(current_user: User = Depends(get_current_user)) -> UserProfile:
    """Return currently authenticated user profile."""
    return UserProfile.model_validate(current_user)
