import uuid
from typing import Any
from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from typing import Optional

from app.models.models import AuditLog, Notification, SystemSetting


def get_client_ip(request: Request | None) -> str | None:
    if request is None:
        return None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        # TestClient uses "testclient" which is not a valid PostgreSQL INET literal
        host = request.client.host
        return host if host != "testclient" else "127.0.0.1"
    return None


def record_audit(
    db: Session,
    action: str,
    actor_id: uuid.UUID | None = None,
    entity_type: str | None = None,
    entity_id: str | int | None = None,
    detail: dict[str, Any] | None = None,
    request: Request | None = None,
) -> AuditLog:
    """FR-AUD-01: Append an immutable entry to `audit_logs`."""
    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        detail=detail or {},
        ip_address=get_client_ip(request),
    )
    db.add(entry)
    return entry


def create_notification(
    db: Session,
    user_id: uuid.UUID,
    notif_type: str,
    payload: dict[str, Any],
) -> Notification:
    """FR-NOT-02: Create an in-app notification for a user."""
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        payload=payload,
        is_read=False,
    )
    db.add(notif)
    return notif


def get_setting(db: Session, key: str, default: Any) -> Any:
    """FR-ADM-04: Read a configurable setting from `system_settings`."""
    row = db.scalars(
        select(SystemSetting).where(SystemSetting.setting_key == key)
    ).first()
    if row is None:
        return default

    value = row.setting_value
    # Settings are stored in a {"value": ...} envelope (see database/seed.sql and
    # the admin settings endpoint); unwrap it so callers receive the plain value.
    if isinstance(value, dict) and set(value.keys()) == {"value"}:
        return value["value"]
    return value

def log_audit_event(
    db: Session,
    *,
    action: str,
    actor_id=None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    details: dict | None = None,
    request: Request | None = None,
) -> AuditLog:
    return record_audit(
        db,
        action=action,
        actor_id=actor_id,
        entity_type=entity_type,
        entity_id=entity_id,
        detail=details or {},
        request=request,
    )