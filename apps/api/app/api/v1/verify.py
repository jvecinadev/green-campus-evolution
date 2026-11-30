from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import (
    get_current_officer,
    get_current_officer_or_admin,
    get_officer_section_ids,
)
from app.models.models import (
    PRESET_REJECTION_REASONS,
    ActivityType,
    EcoLog,
    LogStatus,
    Notification,
    SectionGarden,
    SystemSetting,
    User,
    UserRole,
)
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/verification", tags=["Verification Queue"])


class RejectPayload(BaseModel):
    reason: str = Field(..., description="One of the preset rejection reasons (FR-VER-06)")
    note: Optional[str] = Field(default=None, max_length=255)


class BulkApprovePayload(BaseModel):
    log_ids: list[int] = Field(..., min_length=1, max_length=100)


def _get_ai_thresholds(db: Session) -> tuple[Decimal, Decimal]:
    rows = db.execute(
        select(SystemSetting).where(
            SystemSetting.setting_key.in_(["ai_high_threshold", "ai_review_threshold"])
        )
    ).scalars().all()
    mapping = {r.setting_key: str(r.setting_value) for r in rows}
    high = Decimal(mapping.get("ai_high_threshold", "0.750"))
    review = Decimal(mapping.get("ai_review_threshold", "0.400"))
    return high, review


def _resolve_ai_band(
    ai_status: str,
    ai_confidence: Optional[Decimal],
    high_threshold: Decimal,
    review_threshold: Decimal,
) -> str:
    if ai_status != "COMPLETED" or ai_confidence is None:
        return "UNAVAILABLE"
    if ai_confidence >= high_threshold:
        return "HIGH"
    if ai_confidence >= review_threshold:
        return "REVIEW"
    return "LOW"


def _is_cross_learner_duplicate(db: Session, log: EcoLog) -> bool:
    dup_count = db.execute(
        select(func.count(EcoLog.log_id)).where(
            EcoLog.photo_sha256 == log.photo_sha256,
            EcoLog.user_id != log.user_id,
            EcoLog.status != LogStatus.REJECTED,
        )
    ).scalar_one()
    return dup_count > 0


@router.get("/queue")
def get_verification_queue(
    section_id: Optional[int] = Query(default=None),
    activity_type: Optional[ActivityType] = Query(default=None),
    ai_band: Optional[str] = Query(default=None, pattern="^(HIGH|REVIEW|LOW|UNAVAILABLE)$"),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    status: LogStatus = Query(default=LogStatus.PENDING),
    sort_by: str = Query(default="created_at", pattern="^(created_at|ai_confidence)$"),
    sort_order: str = Query(default="asc", pattern="^(asc|desc)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_officer_or_admin),
    db: Session = Depends(get_db),
):
    high_thresh, review_thresh = _get_ai_thresholds(db)

    stmt = (
        select(EcoLog, User.full_name, User.username, SectionGarden.section_name)
        .join(User, User.user_id == EcoLog.user_id)
        .join(SectionGarden, SectionGarden.section_id == EcoLog.section_id)
        .where(EcoLog.status == status)
    )

    if current_user.role == UserRole.OFFICER:
        assigned_ids = get_officer_section_ids(db, current_user)
        if not assigned_ids:
            return {"items": [], "total": 0, "limit": limit, "offset": offset}
        if section_id is not None and section_id not in assigned_ids:
            raise ProblemException(
                status_code=403,
                code="FORBIDDEN_SECTION",
                detail="You are not assigned to this section.",
            )
        stmt = stmt.where(EcoLog.section_id.in_(assigned_ids))

    if section_id is not None:
        stmt = stmt.where(EcoLog.section_id == section_id)
    if activity_type is not None:
        stmt = stmt.where(EcoLog.activity_type == activity_type)
    if date_from is not None:
        stmt = stmt.where(EcoLog.activity_date >= date_from)
    if date_to is not None:
        stmt = stmt.where(EcoLog.activity_date <= date_to)

    if ai_band == "UNAVAILABLE":
        stmt = stmt.where(
            (EcoLog.ai_status != "COMPLETED") | (EcoLog.ai_confidence.is_(None))
        )
    elif ai_band == "HIGH":
        stmt = stmt.where(
            EcoLog.ai_status == "COMPLETED",
            EcoLog.ai_confidence >= high_thresh,
        )
    elif ai_band == "REVIEW":
        stmt = stmt.where(
            EcoLog.ai_status == "COMPLETED",
            EcoLog.ai_confidence >= review_thresh,
            EcoLog.ai_confidence < high_thresh,
        )
    elif ai_band == "LOW":
        stmt = stmt.where(
            EcoLog.ai_status == "COMPLETED",
            EcoLog.ai_confidence < review_thresh,
        )

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.execute(count_stmt).scalar_one()

    sort_col = EcoLog.created_at if sort_by == "created_at" else EcoLog.ai_confidence
    if sort_order == "desc":
        stmt = stmt.order_by(sort_col.desc().nulls_last(), EcoLog.log_id.desc())
    else:
        stmt = stmt.order_by(sort_col.asc().nulls_last(), EcoLog.log_id.asc())

    rows = db.execute(stmt.limit(limit).offset(offset)).all()
    now_utc = datetime.now(timezone.utc)

    items = []
    for log_obj, full_name, username, section_name in rows:
        band = _resolve_ai_band(
            log_obj.ai_status, log_obj.ai_confidence, high_thresh, review_thresh
        )
        is_dup = _is_cross_learner_duplicate(db, log_obj)
        created_utc = (
            log_obj.created_at
            if log_obj.created_at.tzinfo
            else log_obj.created_at.replace(tzinfo=timezone.utc)
        )
        is_overdue = (
            log_obj.status == LogStatus.PENDING
            and (now_utc - created_utc) > timedelta(days=3)
        )
        items.append(
            {
                "log_id": log_obj.log_id,
                "user_id": str(log_obj.user_id),
                "submitter_name": full_name,
                "submitter_username": username,
                "section_id": log_obj.section_id,
                "section_name": section_name,
                "activity_type": log_obj.activity_type.value,
                "points_value": log_obj.points_value,
                "description": log_obj.description,
                "photo_url": f"/api/v1/logs/{log_obj.log_id}/photo",
                "activity_date": log_obj.activity_date.isoformat(),
                "status": log_obj.status.value,
                "ai_status": log_obj.ai_status,
                "ai_confidence": float(log_obj.ai_confidence)
                if log_obj.ai_confidence is not None
                else None,
                "ai_band": band,
                "is_duplicate_photo": is_dup,
                "is_overdue": is_overdue,
                "created_at": log_obj.created_at.isoformat(),
            }
        )

    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.post("/logs/{log_id}/approve")
def approve_log(
    log_id: int,
    request: Request,
    current_user: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
):
    log_obj = db.get(EcoLog, log_id)
    if not log_obj:
        raise ProblemException(
            status_code=404,
            code="LOG_NOT_FOUND",
            detail=f"Eco-log {log_id} does not exist.",
        )

    assigned_ids = get_officer_section_ids(db, current_user)
    if log_obj.section_id not in assigned_ids:
        raise ProblemException(
            status_code=403,
            code="FORBIDDEN_SECTION",
            detail="You can only verify logs from your assigned sections.",
        )

    if log_obj.user_id == current_user.user_id:
        raise ProblemException(
            status_code=403,
            code="SELF_REVIEW_FORBIDDEN",
            detail="An officer may never review their own submission (BR-07).",
        )

    res = db.execute(
        update(EcoLog)
        .where(EcoLog.log_id == log_id, EcoLog.status == LogStatus.PENDING)
        .values(
            status=LogStatus.VERIFIED,
            is_verified=1,
            reviewed_by=current_user.user_id,
            reviewed_at=datetime.now(timezone.utc),
        )
    )
    if res.rowcount == 0:
        raise ProblemException(
            status_code=409,
            code="ALREADY_REVIEWED",
            detail="This log has already been reviewed by another officer.",
        )

    db.add(
        Notification(
            user_id=log_obj.user_id,
            type="LOG_VERIFIED",
            payload={
                "title": "Eco-Log Verified!",
                "body": f"Your {log_obj.activity_type.value} log was approved (+{log_obj.points_value} pts).",
                "log_id": log_obj.log_id,
                "points_value": log_obj.points_value,
            },
        )
    )
    log_audit_event(
        db,
        action="LOG_APPROVED",
        actor_id=current_user.user_id,
        entity_type="eco_logs",
        entity_id=str(log_id),
        details={"section_id": log_obj.section_id, "points_value": log_obj.points_value},
        request=request,
    )
    db.commit()
    db.refresh(log_obj)

    return {
        "log_id": log_obj.log_id,
        "status": log_obj.status.value,
        "points_value": log_obj.points_value,
        "reviewed_by": str(log_obj.reviewed_by),
        "reviewed_at": log_obj.reviewed_at.isoformat() if log_obj.reviewed_at else None,
    }


@router.post("/logs/{log_id}/reject")
def reject_log(
    log_id: int,
    payload: RejectPayload,
    request: Request,
    current_user: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
):
    if payload.reason not in PRESET_REJECTION_REASONS:
        raise ProblemException(
            status_code=422,
            code="INVALID_REJECTION_REASON",
            detail=f"Reason must be one of: {', '.join(sorted(PRESET_REJECTION_REASONS))}",
        )

    log_obj = db.get(EcoLog, log_id)
    if not log_obj:
        raise ProblemException(
            status_code=404,
            code="LOG_NOT_FOUND",
            detail=f"Eco-log {log_id} does not exist.",
        )

    assigned_ids = get_officer_section_ids(db, current_user)
    if log_obj.section_id not in assigned_ids:
        raise ProblemException(
            status_code=403,
            code="FORBIDDEN_SECTION",
            detail="You can only review logs from your assigned sections.",
        )

    if log_obj.user_id == current_user.user_id:
        raise ProblemException(
            status_code=403,
            code="SELF_REVIEW_FORBIDDEN",
            detail="An officer may never review their own submission (BR-07).",
        )

    final_reason = (
        f"{payload.reason}: {payload.note.strip()}"[:255]
        if payload.note and payload.note.strip()
        else payload.reason
    )

    res = db.execute(
        update(EcoLog)
        .where(EcoLog.log_id == log_id, EcoLog.status == LogStatus.PENDING)
        .values(
            status=LogStatus.REJECTED,
            is_verified=0,
            reviewed_by=current_user.user_id,
            reviewed_at=datetime.now(timezone.utc),
            rejection_reason=final_reason,
        )
    )
    if res.rowcount == 0:
        raise ProblemException(
            status_code=409,
            code="ALREADY_REVIEWED",
            detail="This log has already been reviewed by another officer.",
        )

    db.add(
        Notification(
            user_id=log_obj.user_id,
            type="LOG_REJECTED",
            payload={
                "title": "Eco-Log Returned",
                "body": f"Your {log_obj.activity_type.value} log was not approved. Reason: {final_reason}",
                "log_id": log_obj.log_id,
                "reason": final_reason,
            },
        )
    )
    log_audit_event(
        db,
        action="LOG_REJECTED",
        actor_id=current_user.user_id,
        entity_type="eco_logs",
        entity_id=str(log_id),
        details={"reason": final_reason},
        request=request,
    )
    db.commit()
    db.refresh(log_obj)

    return {
        "log_id": log_obj.log_id,
        "status": log_obj.status.value,
        "rejection_reason": log_obj.rejection_reason,
        "reviewed_by": str(log_obj.reviewed_by),
        "reviewed_at": log_obj.reviewed_at.isoformat() if log_obj.reviewed_at else None,
    }


@router.post("/bulk-approve")
def bulk_approve_logs(
    payload: BulkApprovePayload,
    request: Request,
    current_user: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
):
    high_thresh, review_thresh = _get_ai_thresholds(db)
    assigned_ids = get_officer_section_ids(db, current_user)

    approved_ids: list[int] = []
    failed: list[dict] = []

    for log_id in payload.log_ids:
        try:
            with db.begin_nested():
                log_obj = db.get(EcoLog, log_id)
                if not log_obj:
                    failed.append({"log_id": log_id, "reason": "Log not found"})
                    continue

                if log_obj.section_id not in assigned_ids:
                    failed.append({"log_id": log_id, "reason": "Not assigned to section"})
                    continue

                if log_obj.user_id == current_user.user_id:
                    failed.append({"log_id": log_id, "reason": "Cannot self-review own log"})
                    continue

                band = _resolve_ai_band(
                    log_obj.ai_status, log_obj.ai_confidence, high_thresh, review_thresh
                )
                if band == "LOW":
                    failed.append(
                        {
                            "log_id": log_id,
                            "reason": "Excluded: Low AI confidence band requires individual review",
                        }
                    )
                    continue

                if _is_cross_learner_duplicate(db, log_obj):
                    failed.append(
                        {
                            "log_id": log_id,
                            "reason": "Excluded: Potential duplicate photo requires individual review",
                        }
                    )
                    continue

                res = db.execute(
                    update(EcoLog)
                    .where(EcoLog.log_id == log_id, EcoLog.status == LogStatus.PENDING)
                    .values(
                        status=LogStatus.VERIFIED,
                        is_verified=1,
                        reviewed_by=current_user.user_id,
                        reviewed_at=datetime.now(timezone.utc),
                    )
                )
                if res.rowcount == 0:
                    failed.append({"log_id": log_id, "reason": "Log already reviewed"})
                    continue

                db.add(
                    Notification(
                        user_id=log_obj.user_id,
                        type="LOG_VERIFIED",
                        payload={
                            "title": "Eco-Log Verified!",
                            "body": f"Your {log_obj.activity_type.value} log was approved (+{log_obj.points_value} pts).",
                            "log_id": log_obj.log_id,
                            "points_value": log_obj.points_value,
                        },
                    )
                )
                log_audit_event(
                    db,
                    action="LOG_BULK_APPROVED",
                    actor_id=current_user.user_id,
                    entity_type="eco_logs",
                    entity_id=str(log_id),
                    details={"section_id": log_obj.section_id},
                    request=request,
                )
                approved_ids.append(log_id)
        except Exception as exc:
            failed.append({"log_id": log_id, "reason": str(exc)})

    db.commit()
    return {
        "approved_ids": approved_ids,
        "approved_count": len(approved_ids),
        "failed": failed,
    }