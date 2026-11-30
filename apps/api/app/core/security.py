import hashlib
import hmac
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends, Request, status
from fastapi.security import OAuth2PasswordBearer
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.models.models import OfficerSection, User, UserRole

# FR-AUTH-03: Argon2id primary hasher, with bcrypt compatibility for seeded accounts
pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login",
    auto_error=False,
)

# FR-AUTH-03: Common password denylist
COMMON_PASSWORDS: set[str] = {
    "password",
    "password1",
    "12345678",
    "123456789",
    "1234567890",
    "qwertyuiop",
    "qwerty123",
    "admin123",
    "letmein123",
    "welcome123",
    "iloveyou",
    "greencampus",
}


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def validate_password_policy(username: str, new_password: str) -> None:
    """
    FR-AUTH-03: Require minimum length of 8 characters, reject passwords equal
    to the username, and reject passwords found in a common-password list.
    """
    if len(new_password) < 8:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at least 8 characters long.",
            code="WEAK_PASSWORD",
        )
    if new_password.strip().lower() == username.strip().lower():
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password cannot be identical to your username.",
            code="PASSWORD_EQUALS_USERNAME",
        )
    if new_password.strip().lower() in COMMON_PASSWORDS:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password is too common. Please choose a stronger password.",
            code="COMMON_PASSWORD",
        )


def create_access_token(user_id: uuid.UUID | str, role: UserRole) -> str:
    """FR-AUTH-04: Issue a JWT access token valid for 15 minutes."""
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role.value,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )


def generate_refresh_token() -> tuple[str, str, datetime]:
    """
    FR-AUTH-04: Generate a high-entropy refresh token, its SHA-256 hash for DB
    storage, and its 7-day expiration timestamp.
    """
    raw_token = secrets.token_urlsafe(48)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(timezone.utc) + timedelta(
        days=settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    return raw_token, token_hash, expires_at


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


# ==============================================================================
# SIGNED PHOTO URL HELPERS (FR-VER-03 & 4.8.5)
# ==============================================================================
def create_signed_photo_params(log_id: int) -> tuple[int, str]:
    """Generate expiration timestamp and HMAC signature for a private photo URL."""
    expires = int(time.time()) + settings.SIGNED_URL_EXPIRE_SECONDS
    msg = f"{log_id}:{expires}".encode("utf-8")
    sig = hmac.new(
        settings.JWT_SECRET_KEY.encode("utf-8"), msg, hashlib.sha256
    ).hexdigest()
    return expires, sig


def verify_signed_photo_params(log_id: int, expires: int, sig: str) -> bool:
    if int(time.time()) > expires:
        return False
    msg = f"{log_id}:{expires}".encode("utf-8")
    expected = hmac.new(
        settings.JWT_SECRET_KEY.encode("utf-8"), msg, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, sig)


# ==============================================================================
# AUTHENTICATION & AUTHORIZATION DEPENDENCIES (FR-AUTH-06)
# ==============================================================================
def get_current_user_allow_pw_change(
    request: Request,
    db: Session = Depends(get_db),
    token: str | None = Depends(oauth2_scheme),
) -> User:
    """
    Authenticate the caller via Bearer JWT OR HttpOnly cookie (`gce_access_token`).
    Allows users with `must_change_password=True` so they can access
    `/auth/change-password`, `/auth/logout`, and `/auth/me`.
    """
    raw_token = token or request.cookies.get("gce_access_token")
    if not raw_token:
        raise ProblemException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            code="UNAUTHENTICATED",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = jwt.decode(
            raw_token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        sub: str | None = payload.get("sub")
        if not sub:
            raise ValueError("Missing sub")
        user_uuid = uuid.UUID(sub)
    except (jwt.PyJWTError, ValueError):
        raise ProblemException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            code="INVALID_TOKEN",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.scalars(select(User).where(User.user_id == user_uuid)).first()
    if not user:
        raise ProblemException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
            code="UNAUTHENTICATED",
        )
    if not user.is_active:
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
            code="ACCOUNT_DEACTIVATED",
        )
    return user


def require_roles(*allowed_roles: UserRole):
    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise ProblemException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="INSUFFICIENT_ROLE",
                detail=f"Role '{current_user.role.value}' is not permitted to perform this action.",
            )
        return current_user

    return _role_checker


def get_current_user(
    user: User = Depends(get_current_user_allow_pw_change),
) -> User:
    """
    FR-AUTH-03: A first-time user shall be required to replace the temporary
    password before any other action.
    """
    if user.must_change_password:
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must change your temporary password before performing this action.",
            code="PASSWORD_CHANGE_REQUIRED",
        )
    return user


def get_current_learner(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.LEARNER:
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Learner role required.",
            code="FORBIDDEN",
        )
    return current_user


def get_current_officer(current_user: User = Depends(get_current_user)) -> User:
    """Strictly requires OFFICER role (for approve/reject per Capability Matrix 3.3)."""
    if current_user.role != UserRole.OFFICER:
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Officer role required.",
            code="FORBIDDEN",
        )
    return current_user


def get_current_officer_or_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    """Allows OFFICER or ADMIN (for read-only queue inspection & section views)."""
    if current_user.role not in (UserRole.OFFICER, UserRole.ADMIN):
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Officer or Administrator role required.",
            code="FORBIDDEN",
        )
    return current_user


def get_current_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN:
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator role required.",
            code="FORBIDDEN",
        )
    return current_user


def get_officer_section_ids(db: Session, user: User) -> set[int]:
    """Return the set of section_ids assigned to an Officer via `officer_sections`."""
    rows = db.scalars(
        select(OfficerSection.section_id).where(
            OfficerSection.user_id == user.user_id
        )
    ).all()
    section_ids = set(rows)
    if user.section_id is not None:
        section_ids.add(user.section_id)
    return section_ids

def require_roles(*allowed_roles: UserRole):
    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise ProblemException(
                status_code=403,
                code="INSUFFICIENT_ROLE",
                title="Forbidden",
                detail=f"Role '{current_user.role.value}' is not permitted to perform this action.",
            )
        return current_user

    return _role_checker