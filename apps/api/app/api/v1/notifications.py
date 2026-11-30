from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import get_current_user
from app.models.models import Notification, User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    FR-NOT-01, FR-NOT-02:
    Returns paginated in-app notifications for the current user and unread badge count.
    """
    stmt = select(Notification).where(Notification.user_id == current_user.user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))

    total = db.execute(
        select(func.count()).select_from(stmt.subquery())
    ).scalar_one()

    unread_count = db.execute(
        select(func.count(Notification.notification_id)).where(
            Notification.user_id == current_user.user_id,
            Notification.is_read.is_(False),
        )
    ).scalar_one()

    rows = db.execute(
        stmt.order_by(Notification.created_at.desc(), Notification.notification_id.desc())
        .limit(limit)
        .offset(offset)
    ).scalars().all()

    items = [
        {
            "notification_id": n.notification_id,
            "type": n.type,
            "title": n.title,
            "body": n.body,
            "ref_log_id": n.ref_log_id,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]

    return {
        "items": items,
        "total": total,
        "unread_count": unread_count,
        "limit": limit,
        "offset": offset,
    }


@router.post("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    FR-NOT-03:
    Marks a single notification belonging to the current user as read.
    """
    notif = db.execute(
        select(Notification).where(
            Notification.notification_id == notification_id,
            Notification.user_id == current_user.user_id,
        )
    ).scalar_one_or_none()

    if not notif:
        raise ProblemException(
            status_code=404,
            code="NOTIFICATION_NOT_FOUND",
            title="Notification Not Found",
            detail=f"Notification {notification_id} does not exist.",
        )

    notif.is_read = True
    db.commit()
    return {"notification_id": notif.notification_id, "is_read": notif.is_read}


@router.post("/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    FR-NOT-03:
    Marks all unread notifications belonging to the current user as read.
    """
    res = db.execute(
        update(Notification)
        .where(
            Notification.user_id == current_user.user_id,
            Notification.is_read.is_(False),
        )
        .values(is_read=True)
    )
    db.commit()
    return {"updated_count": res.rowcount}