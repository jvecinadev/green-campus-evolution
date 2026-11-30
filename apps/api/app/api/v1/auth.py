from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, Depends, Request, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    get_current_user_allow_pw_change,
    get_officer_section_ids,
    get_password_hash,
    hash_refresh_token,
    validate_password_policy,
    verify_password,
)
from app.models.models import RefreshToken, SectionGarden, User
from app.schemas.schemas import (
    ChangePasswordRequest,
    MeResponse,
    TokenResponse,
)
from app.services.audit_service import record_audit

router = APIRouter(tags=["Authentication"])

ACCESS_COOKIE_NAME = "gce_access_token"
REFRESH_COOKIE_NAME = "gce_refresh_token"


def _set_access_cookie(response: Response, access_token: str) -> None:
    """FR-AUTH-04: Deliver 15-minute access token in HttpOnly, Secure, SameSite=Lax cookie."""
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    """FR-AUTH-04: Deliver 7-day refresh token in HttpOnly, Secure, SameSite=Lax cookie."""
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_token,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path=f"{settings.API_V1_STR}/auth",
    )


async def _extract_login_credentials(request: Request) -> tuple[str, str]:
    """Accepts either JSON or application/x-www-form-urlencoded (OAuth2 Swagger form)."""
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        body = await request.json()
        username = str(body.get("username", "")).strip()
        password = str(body.get("password", ""))
    else:
        form = await request.form()
        username = str(form.get("username", "")).strip()
        password = str(form.get("password", ""))

    if not username or not password:
        raise ProblemException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username and password are required.",
            code="MALFORMED_INPUT",
        )
    return username, password


@router.post("/auth/login", response_model=TokenResponse)
async def login(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """
    FR-AUTH-02, FR-AUTH-04, FR-AUTH-05:
    Authenticate by username and password, enforce 5-attempt 15-min lockout,
    issue 15-min JWT access token (in body + HttpOnly cookie) and 7-day rotating
    HttpOnly refresh token cookie.
    """
    username, password = await _extract_login_credentials(request)
    now = datetime.now(timezone.utc)

    user = db.scalars(
        select(User).where(func.lower(User.username) == username.lower())
    ).first()

    generic_error = ProblemException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid username or password.",
        code="INVALID_CREDENTIALS",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not user:
        record_audit(
            db,
            action="AUTH_LOGIN_FAILED",
            detail={"username": username, "reason": "unknown_user"},
            request=request,
        )
        db.commit()
        raise generic_error

    if not user.is_active:
        record_audit(
            db,
            action="AUTH_LOGIN_FAILED",
            actor_id=user.user_id,
            entity_type="user",
            entity_id=user.user_id,
            detail={"reason": "inactive_account"},
            request=request,
        )
        db.commit()
        raise generic_error

    if user.locked_until and user.locked_until > now:
        raise ProblemException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Account is temporarily locked due to multiple failed sign-in attempts. Please try again in 15 minutes.",
            code="ACCOUNT_LOCKED",
        )

    if not verify_password(password, user.password_hash):
        user.failed_login_count += 1
        user.updated_at = now
        if user.failed_login_count >= settings.MAX_FAILED_LOGIN_ATTEMPTS:
            user.locked_until = now + timedelta(
                minutes=settings.LOCKOUT_DURATION_MINUTES
            )
            record_audit(
                db,
                action="AUTH_ACCOUNT_LOCKED",
                actor_id=user.user_id,
                entity_type="user",
                entity_id=user.user_id,
                detail={
                    "failed_attempts": user.failed_login_count,
                    "locked_until": user.locked_until.isoformat(),
                },
                request=request,
            )
        else:
            record_audit(
                db,
                action="AUTH_LOGIN_FAILED",
                actor_id=user.user_id,
                entity_type="user",
                entity_id=user.user_id,
                detail={"failed_attempts": user.failed_login_count},
                request=request,
            )
        db.commit()
        raise generic_error

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    user.updated_at = now

    raw_refresh, refresh_hash, expires_at = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.user_id,
            token_hash=refresh_hash,
            expires_at=expires_at,
        )
    )

    record_audit(
        db,
        action="AUTH_LOGIN_SUCCESS",
        actor_id=user.user_id,
        entity_type="user",
        entity_id=user.user_id,
        detail={"role": user.role.value},
        request=request,
    )
    db.commit()

    access_token = create_access_token(user_id=user.user_id, role=user.role)
    _set_access_cookie(response, access_token)
    _set_refresh_cookie(response, raw_refresh)

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        must_change_password=user.must_change_password,
        role=user.role,
    )


@router.post("/auth/refresh", response_model=TokenResponse)
def refresh_access_token(
    request: Request,
    response: Response,
    gce_refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
) -> TokenResponse:
    """FR-AUTH-04: Rotate the refresh token and issue a new 15-minute access token."""
    if not gce_refresh_token:
        raise ProblemException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token cookie is missing.",
            code="MISSING_REFRESH_TOKEN",
        )

    now = datetime.now(timezone.utc)
    token_hash = hash_refresh_token(gce_refresh_token)
    stored_token = db.scalars(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    ).first()

    if (
        not stored_token
        or stored_token.revoked_at is not None
        or stored_token.expires_at <= now
    ):
        raise ProblemException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token is invalid, expired, or already rotated.",
            code="INVALID_REFRESH_TOKEN",
        )

    user = db.scalars(
        select(User).where(User.user_id == stored_token.user_id)
    ).first()
    if not user or not user.is_active:
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
            code="ACCOUNT_DEACTIVATED",
        )

    stored_token.revoked_at = now
    new_raw_refresh, new_hash, new_expires = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.user_id,
            token_hash=new_hash,
            expires_at=new_expires,
        )
    )
    db.commit()

    access_token = create_access_token(user_id=user.user_id, role=user.role)
    _set_access_cookie(response, access_token)
    _set_refresh_cookie(response, new_raw_refresh)

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        must_change_password=user.must_change_password,
        role=user.role,
    )


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    gce_refresh_token: str | None = Cookie(default=None),
    current_user: User = Depends(get_current_user_allow_pw_change),
    db: Session = Depends(get_db),
) -> Response:
    """FR-AUTH-04: Revoke refresh token on sign-out and clear cookies."""
    now = datetime.now(timezone.utc)
    if gce_refresh_token:
        token_hash = hash_refresh_token(gce_refresh_token)
        db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.token_hash == token_hash,
                RefreshToken.user_id == current_user.user_id,
            )
            .values(revoked_at=now)
        )

    record_audit(
        db,
        action="AUTH_LOGOUT",
        actor_id=current_user.user_id,
        entity_type="user",
        entity_id=current_user.user_id,
        request=request,
    )
    db.commit()
    response.delete_cookie(key=ACCESS_COOKIE_NAME, path="/")
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path=f"{settings.API_V1_STR}/auth")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/auth/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user_allow_pw_change),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """
    FR-AUTH-03 & FR-AUTH-04:
    Validate current password, enforce Argon2id & password policy, clear
    `must_change_password`, and revoke all active refresh tokens for this user.
    """
    if not verify_password(payload.current_password, current_user.password_hash):
        raise ProblemException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
            code="INVALID_CURRENT_PASSWORD",
        )

    validate_password_policy(current_user.username, payload.new_password)

    now = datetime.now(timezone.utc)
    current_user.password_hash = get_password_hash(payload.new_password)
    current_user.must_change_password = False
    current_user.updated_at = now

    db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.user_id == current_user.user_id,
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )

    record_audit(
        db,
        action="AUTH_PASSWORD_CHANGED",
        actor_id=current_user.user_id,
        entity_type="user",
        entity_id=current_user.user_id,
        request=request,
    )
    db.commit()
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path=f"{settings.API_V1_STR}/auth")
    return {"message": "Password updated successfully."}


@router.get("/me", response_model=MeResponse)
@router.get("/auth/me", response_model=MeResponse, include_in_schema=False)
def get_me(
    current_user: User = Depends(get_current_user_allow_pw_change),
    db: Session = Depends(get_db),
) -> MeResponse:
    """Appendix A: GET /api/v1/me - Current user, role, and section scope."""
    section_name: str | None = None
    if current_user.section_id is not None:
        sec = db.scalars(
            select(SectionGarden).where(
                SectionGarden.section_id == current_user.section_id
            )
        ).first()
        if sec:
            section_name = sec.section_name

    assigned_ids = sorted(get_officer_section_ids(db, current_user))
    return MeResponse(
        user_id=current_user.user_id,
        username=current_user.username,
        full_name=current_user.full_name,
        role=current_user.role,
        section_id=current_user.section_id,
        section_name=section_name,
        assigned_section_ids=assigned_ids,
        is_active=current_user.is_active,
        must_change_password=current_user.must_change_password,
        last_login_at=current_user.last_login_at,
        created_at=current_user.created_at,
    )