from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_officer
from app.models.models import EcoLog, LogStatus, User, UserRole
from app.schemas.schemas import EcoLogResponse, VerificationUpdate

router = APIRouter(prefix="/verify", tags=["Officer Verification"])


@router.get("/pending", response_model=list[EcoLogResponse])
def get_pending_logs(
    db: Session = Depends(get_db),
    current_officer: User = Depends(get_current_officer),
) -> list[EcoLog]:
    """
    Get all PENDING eco logs for review.
    - OFFICER: Sees only PENDING logs from their assigned section_id.
    - ADMIN: Sees all PENDING logs across all sections.
    """
    stmt = select(EcoLog).where(EcoLog.status == LogStatus.PENDING)

    if current_officer.role == UserRole.OFFICER:
        stmt = stmt.where(EcoLog.section_id == current_officer.section_id)

    stmt = stmt.order_by(EcoLog.created_at.asc())
    return list(db.scalars(stmt).all())


@router.patch("/{log_id}", response_model=EcoLogResponse)
def verify_eco_log(
    log_id: int,
    verification: VerificationUpdate,
    db: Session = Depends(get_db),
    current_officer: User = Depends(get_current_officer),
) -> EcoLog:
    """
    Approve or Reject a pending eco log.
    - Setting `is_verified = True` fires the PostgreSQL `trigger_eco_log_verified`
      trigger, automatically updating `eco_profiles` and `section_gardens`.
    """
    stmt = select(EcoLog).where(EcoLog.id == log_id)
    eco_log = db.scalars(stmt).first()

    if not eco_log:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"EcoLog with id {log_id} not found.",
        )

    # Ensure Officers can only review logs from their own section
    if (
        current_officer.role == UserRole.OFFICER
        and eco_log.section_id != current_officer.section_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only verify eco logs belonging to your assigned section.",
        )

    # Prevent re-verifying an already processed log
    if eco_log.status != LogStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"EcoLog is already {eco_log.status.value} and cannot be modified.",
        )

    if verification.action == "APPROVE":
        eco_log.is_verified = True
        eco_log.status = LogStatus.VERIFIED
        eco_log.rejection_reason = None
    else:  # REJECT
        eco_log.is_verified = False
        eco_log.status = LogStatus.REJECTED
        eco_log.rejection_reason = verification.reason

    eco_log.reviewed_by = current_officer.id
    eco_log.reviewed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(eco_log)
    return eco_log