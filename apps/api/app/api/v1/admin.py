from __future__ import annotations

import csv
import io
import zipfile
from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import MANILA_TZ, settings
from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import (
    get_current_admin,
    get_password_hash,
    validate_password_policy,
)
from app.models.models import (
    AuditLog,
    Certificate,
    EcoLog,
    EcoProfile,
    Endorsement,
    OfficerSection,
    RefreshToken,
    SectionGarden,
    SystemSetting,
    User,
)
from app.services.audit_service import record_audit
from app.services.pdf_service import render_certificate_pdf

router = APIRouter(prefix="/admin", tags=["Administration & Certificates"])

VALID_ROLES = {"LEARNER", "OFFICER", "ADMIN"}
VALID_RANKING_BASIS = {"TOTAL_POINTS", "PER_LEARNER"}


# ============================================================================
# Pydantic Schemas for Module 5
# ============================================================================
class SectionCreateRequest(BaseModel):
    section_name: str = Field(..., min_length=1, max_length=60)
    grade_level: int = Field(..., ge=7, le=12)
    school_year: str = Field(..., pattern=r"^\d{4}-\d{4}$")


class SectionUpdateRequest(BaseModel):
    section_name: Optional[str] = Field(None, min_length=1, max_length=60)
    grade_level: Optional[int] = Field(None, ge=7, le=12)
    school_year: Optional[str] = Field(None, pattern=r"^\d{4}-\d{4}$")
    is_active: Optional[bool] = None


class AdminUserCreateRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_.-]+$")
    full_name: str = Field(..., min_length=1, max_length=120)
    role: str = Field(...)
    temp_password: Optional[str] = Field(None, min_length=8, max_length=128)
    temporary_password: Optional[str] = Field(None, min_length=8, max_length=128)
    section_id: Optional[int] = None
    assigned_section_ids: Optional[List[int]] = None


class AdminUserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=1, max_length=120)
    role: Optional[str] = None
    section_id: Optional[int] = None
    assigned_section_ids: Optional[List[int]] = None
    is_active: Optional[bool] = None
    reset_password: Optional[str] = Field(None, min_length=8, max_length=128)


class SystemSettingsUpdateRequest(BaseModel):
    settings: Dict[str, Any]


class CertificateGenerateRequest(BaseModel):
    month: str = Field(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="YYYY-MM in Asia/Manila")
    ranking_basis: str = Field("TOTAL_POINTS", description="TOTAL_POINTS or PER_LEARNER")
    top_n: Optional[int] = Field(None, ge=1, le=10)
    reissue: bool = Field(False, description="When True, increments revision and regenerates PDF")


# ============================================================================
# Helpers: Manila Month Boundaries & Section 5.7 Monthly Ranking Algorithm
# ============================================================================
def _parse_month_bounds_utc(month_str: str) -> Tuple[date, datetime, datetime]:
    """
    Given 'YYYY-MM', returns:
      - period_month: date(YYYY, MM, 1)
      - start_utc: datetime for YYYY-MM-01 00:00:00 Asia/Manila in UTC
      - end_utc: datetime for next month 01 00:00:00 Asia/Manila in UTC
    """
    try:
        year_s, month_s = month_str.split("-")
        year, month = int(year_s), int(month_s)
        period_month = date(year, month, 1)
    except Exception:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Invalid Month Parameter",
            detail="Month must be formatted as YYYY-MM (e.g., '2026-03').",
            type_uri="https://green-campus.local/problems/invalid-month",
        )

    if month == 12:
        next_month = date(year + 1, 1, 1)
    else:
        next_month = date(year, month + 1, 1)

    start_manila = datetime.combine(period_month, time.min, tzinfo=MANILA_TZ)
    end_manila = datetime.combine(next_month, time.min, tzinfo=MANILA_TZ)
    return period_month, start_manila.astimezone(timezone.utc), end_manila.astimezone(timezone.utc)


def _get_default_top_n(db: Session) -> int:
    setting = db.get(SystemSetting, "certificates_top_n")
    if setting and isinstance(setting.setting_value, dict):
        val = setting.setting_value.get("value", 3)
        try:
            return max(1, min(10, int(val)))
        except (TypeError, ValueError):
            return 3
    return 3


def compute_monthly_section_standings(
    db: Session,
    month_str: str,
    ranking_basis: str = "TOTAL_POINTS",
    top_n: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """
    Implements SRS Section 5.7 Monthly Section Ranking & Tie-Breaking Algorithm:
      - Evaluates VERIFIED eco_logs credited in [M_start, M_end) using reviewed_at
      - Evaluates peer endorsements credited in [M_start, M_end) using created_at
      - Excludes sections with 0 points in the month
      - Supports TOTAL_POINTS or PER_LEARNER (ROUND(total_points / MAX(active_learners, 1), 2))
      - Tie-breaking order:
          1. Ranking metric DESC
          2. Distinct participating Learners (learners with >=1 verified log in M) DESC
          3. Verified log count in M DESC
          4. Earlier timestamp of reaching final monthly point total (MAX(credited_at)) ASC
          5. section_id ASC
    """
    if ranking_basis not in VALID_RANKING_BASIS:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Invalid Ranking Basis",
            detail=f"ranking_basis must be one of {sorted(VALID_RANKING_BASIS)}.",
            type_uri="https://green-campus.local/problems/invalid-ranking-basis",
        )

    _, start_utc, end_utc = _parse_month_bounds_utc(month_str)
    limit_n = top_n if top_n is not None else _get_default_top_n(db)

    sections = (
        db.execute(
            select(SectionGarden).where(SectionGarden.is_active.is_(True))
        )
        .scalars()
        .all()
    )

    standings: List[Dict[str, Any]] = []

    for sec in sections:
        # 1. Verified logs credited within [start_utc, end_utc)
        log_rows = (
            db.execute(
                select(
                    EcoLog.points_value,
                    EcoLog.user_id,
                    EcoLog.reviewed_at,
                ).where(
                    EcoLog.section_id == sec.section_id,
                    EcoLog.status == "VERIFIED",
                    EcoLog.reviewed_at >= start_utc,
                    EcoLog.reviewed_at < end_utc,
                )
            )
            .all()
        )

        # 2. Endorsements credited within [start_utc, end_utc)
        end_rows = (
            db.execute(
                select(
                    Endorsement.points_awarded,
                    Endorsement.created_at,
                ).where(
                    Endorsement.section_id == sec.section_id,
                    Endorsement.created_at >= start_utc,
                    Endorsement.created_at < end_utc,
                )
            )
            .all()
        )

        log_points = sum(int(r.points_value) for r in log_rows)
        endorsement_points = sum(int(r.points_awarded) for r in end_rows)
        total_points = log_points + endorsement_points

        # SRS FR-CERT-02 / Section 5.7: Sections with 0 points are excluded
        if total_points <= 0:
            continue

        verified_logs_count = len(log_rows)
        participating_learners = len({int(r.user_id) for r in log_rows})

        active_learners_count = int(
            db.execute(
                select(func.count(User.user_id)).where(
                    User.section_id == sec.section_id,
                    User.role == "LEARNER",
                    User.is_active.is_(True),
                )
            ).scalar_one()
            or 0
        )

        denom = max(active_learners_count, 1)
        per_learner_score = float(
            (Decimal(total_points) / Decimal(denom)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        )

        credited_timestamps: List[datetime] = []
        for r in log_rows:
            if r.reviewed_at is not None:
                credited_timestamps.append(r.reviewed_at)
        for r in end_rows:
            if r.created_at is not None:
                credited_timestamps.append(r.created_at)

        last_point_at = max(credited_timestamps) if credited_timestamps else start_utc

        ranking_metric = (
            Decimal(str(per_learner_score))
            if ranking_basis == "PER_LEARNER"
            else Decimal(total_points)
        )

        standings.append(
            {
                "section_id": sec.section_id,
                "section_name": sec.section_name,
                "grade_level": sec.grade_level,
                "school_year": sec.school_year,
                "total_points": total_points,
                "log_points": log_points,
                "endorsement_points": endorsement_points,
                "active_learners": active_learners_count,
                "per_learner_points": per_learner_score,
                "ranking_metric": float(ranking_metric),
                "participating_learners": participating_learners,
                "verified_logs_count": verified_logs_count,
                "last_point_at": last_point_at,
                "_sort_metric": ranking_metric,
            }
        )

    # Sort according to SRS Section 5.7 tie-breaking rules:
    # 1. _sort_metric DESC
    # 2. participating_learners DESC
    # 3. verified_logs_count DESC
    # 4. last_point_at ASC
    # 5. section_id ASC
    standings.sort(
        key=lambda item: (
            -item["_sort_metric"],
            -item["participating_learners"],
            -item["verified_logs_count"],
            item["last_point_at"],
            item["section_id"],
        )
    )

    top_standings = standings[:limit_n]
    for idx, item in enumerate(top_standings, start=1):
        item["placement"] = idx
        item["last_point_at"] = item["last_point_at"].isoformat()
        item.pop("_sort_metric", None)

    return top_standings


# ============================================================================
# 1. Dashboard Analytics (FR-ADM-01)
# ============================================================================
@router.get("/dashboard")
def get_admin_dashboard(
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    """
    Returns school-wide totals/KPIs, AI accuracy/override rates, and activity breakdown.
    """
    total_users = db.execute(select(func.count(User.user_id))).scalar_one() or 0
    active_learners = (
        db.execute(
            select(func.count(User.user_id)).where(
                User.role == "LEARNER", User.is_active.is_(True)
            )
        ).scalar_one()
        or 0
    )
    active_officers = (
        db.execute(
            select(func.count(User.user_id)).where(
                User.role == "OFFICER", User.is_active.is_(True)
            )
        ).scalar_one()
        or 0
    )

    total_logs = db.execute(select(func.count(EcoLog.log_id))).scalar_one() or 0
    verified_logs = (
        db.execute(
            select(func.count(EcoLog.log_id)).where(EcoLog.status == "VERIFIED")
        ).scalar_one()
        or 0
    )
    pending_logs = (
        db.execute(
            select(func.count(EcoLog.log_id)).where(EcoLog.status == "PENDING")
        ).scalar_one()
        or 0
    )
    rejected_logs = (
        db.execute(
            select(func.count(EcoLog.log_id)).where(EcoLog.status == "REJECTED")
        ).scalar_one()
        or 0
    )

    total_school_points = (
        db.execute(
            select(func.coalesce(func.sum(SectionGarden.total_points), 0))
        ).scalar_one()
        or 0
    )
    total_endorsements = (
        db.execute(select(func.count(Endorsement.endorsement_id))).scalar_one() or 0
    )

    # Activity breakdown for VERIFIED logs
    activity_rows = (
        db.execute(
            select(
                EcoLog.activity_type,
                func.count(EcoLog.log_id).label("count"),
                func.coalesce(func.sum(EcoLog.points_value), 0).label("points"),
            )
            .where(EcoLog.status == "VERIFIED")
            .group_by(EcoLog.activity_type)
        )
        .all()
    )
    activity_breakdown = {
        row.activity_type: {"count": int(row.count), "points": int(row.points)}
        for row in activity_rows
    }

    # AI pre-screening metrics (High confidence >= 0.75 approved vs rejected)
    ai_evaluated_logs = (
        db.execute(
            select(func.count(EcoLog.log_id)).where(EcoLog.ai_status == "COMPLETED")
        ).scalar_one()
        or 0
    )
    ai_high_rejected = (
        db.execute(
            select(func.count(EcoLog.log_id)).where(
                EcoLog.ai_status == "COMPLETED",
                EcoLog.ai_confidence >= Decimal("0.750"),
                EcoLog.status == "REJECTED",
            )
        ).scalar_one()
        or 0
    )

    totals_dict = {
        "total_users": int(total_users),
        "active_learners": int(active_learners),
        "active_officers": int(active_officers),
        "total_logs": int(total_logs),
        "verified_logs": int(verified_logs),
        "pending_logs": int(pending_logs),
        "rejected_logs": int(rejected_logs),
        "total_school_points": int(total_school_points),
        "total_endorsements": int(total_endorsements),
    }

    return {
        "totals": totals_dict,
        "kpis": totals_dict,
        "ai_metrics": {
            "evaluated_count": int(ai_evaluated_logs),
            "high_confidence_rejected_overrides": int(ai_high_rejected),
        },
        "activity_breakdown": activity_breakdown,
    }


# ============================================================================
# 2. Section Management (FR-ADM-02, FR-ADM-03)
# ============================================================================
@router.get("/sections")
def list_sections(
    include_inactive: bool = Query(True),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    stmt = select(SectionGarden).order_by(
        SectionGarden.grade_level.asc(), SectionGarden.section_name.asc()
    )
    if not include_inactive:
        stmt = stmt.where(SectionGarden.is_active.is_(True))

    sections = db.execute(stmt).scalars().all()
    items = [
        {
            "section_id": s.section_id,
            "section_name": s.section_name,
            "grade_level": s.grade_level,
            "school_year": s.school_year,
            "total_points": s.total_points,
            "garden_stage": s.garden_stage,
            "is_active": s.is_active,
        }
        for s in sections
    ]
    return {"items": items, "total": len(items)}


@router.post("/sections", status_code=status.HTTP_201_CREATED)
def create_section(
    payload: SectionCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    existing = db.execute(
        select(SectionGarden).where(
            SectionGarden.section_name == payload.section_name.strip(),
            SectionGarden.school_year == payload.school_year,
        )
    ).scalar_one_or_none()
    if existing:
        raise ProblemException(
            status_code=status.HTTP_409_CONFLICT,
            title="Section Already Exists",
            detail=f"Section '{payload.section_name}' already exists for school year {payload.school_year}.",
            type_uri="https://green-campus.local/problems/section-conflict",
        )

    section = SectionGarden(
        section_name=payload.section_name.strip(),
        grade_level=payload.grade_level,
        school_year=payload.school_year,
        is_active=True,
    )
    db.add(section)
    db.flush()

    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="SECTION_CREATED",
        entity_type="section_gardens",
        entity_id=str(section.section_id),
        detail={
            "section_name": section.section_name,
            "grade_level": section.grade_level,
            "school_year": section.school_year,
        },
        request=request,
    )
    db.commit()
    db.refresh(section)

    return {
        "section_id": section.section_id,
        "section_name": section.section_name,
        "grade_level": section.grade_level,
        "school_year": section.school_year,
        "total_points": section.total_points,
        "garden_stage": section.garden_stage,
        "is_active": section.is_active,
    }


@router.patch("/sections/{section_id}")
def update_section(
    section_id: int,
    payload: SectionUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    section = db.get(SectionGarden, section_id)
    if not section:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="Section Not Found",
            detail=f"Section {section_id} does not exist.",
            type_uri="https://green-campus.local/problems/section-not-found",
        )

    if payload.section_name is not None:
        section.section_name = payload.section_name.strip()
    if payload.grade_level is not None:
        section.grade_level = payload.grade_level
    if payload.school_year is not None:
        section.school_year = payload.school_year
    if payload.is_active is not None:
        section.is_active = payload.is_active

    section.updated_at = datetime.now(timezone.utc)
    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="SECTION_UPDATED",
        entity_type="section_gardens",
        entity_id=str(section.section_id),
        detail=payload.model_dump(exclude_none=True),
        request=request,
    )
    db.commit()
    db.refresh(section)

    return {
        "section_id": section.section_id,
        "section_name": section.section_name,
        "grade_level": section.grade_level,
        "school_year": section.school_year,
        "total_points": section.total_points,
        "garden_stage": section.garden_stage,
        "is_active": section.is_active,
    }


# ============================================================================
# 3. User Management & Atomic CSV Bulk Import (FR-ADM-03, FR-ADM-04)
# ============================================================================
@router.get("/users")
def list_users(
    role: Optional[str] = Query(None),
    section_id: Optional[int] = Query(None),
    q: Optional[str] = Query(None, description="Search by username or full_name"),
    search: Optional[str] = Query(None, description="Alias for q"),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    stmt = select(User).order_by(User.user_id.asc())
    if role:
        stmt = stmt.where(User.role == role)
    if section_id is not None:
        stmt = stmt.where(User.section_id == section_id)

    search_term = q if q is not None else search
    if search_term:
        pattern = f"%{search_term.strip()}%"
        stmt = stmt.where(
            or_(User.username.ilike(pattern), User.full_name.ilike(pattern))
        )

    users = db.execute(stmt).scalars().all()
    items = []
    for u in users:
        assigned_sections: List[int] = []
        if u.role == "OFFICER":
            assigned_sections = list(
                db.execute(
                    select(OfficerSection.section_id).where(
                        OfficerSection.user_id == u.user_id
                    )
                )
                .scalars()
                .all()
            )
        items.append(
            {
                "user_id": u.user_id,
                "username": u.username,
                "full_name": u.full_name,
                "role": u.role,
                "section_id": u.section_id,
                "assigned_section_ids": assigned_sections,
                "is_active": u.is_active,
                "must_change_password": u.must_change_password,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
        )
    return {"items": items, "total": len(items)}


def _provision_user_in_session(
    db: Session,
    *,
    username: str,
    full_name: str,
    role: str,
    temp_password: str,
    section_id: Optional[int],
    assigned_section_ids: Optional[List[int]],
) -> User:
    """
    Validates role/section constraints and inserts User + OfficerSection assignments
    inside the caller's transaction/savepoint.
    Note: The PostgreSQL trigger `trg_users_after_insert` automatically provisions
    the `eco_profiles` row for LEARNER and OFFICER accounts.
    """
    username_clean = username.strip()
    full_name_clean = full_name.strip()

    if role not in VALID_ROLES:
        raise ValueError(f"Invalid role '{role}'. Must be one of {sorted(VALID_ROLES)}.")

    # Enforce the same minimum-length policy that AdminUserCreateRequest applies
    # via Pydantic (`min_length=8`). CSV imports bypass Pydantic, so validate here
    # as well to keep every provisioning path consistent. Without this, a CSV row
    # with a 3-character password like "123" would silently succeed.
    if not isinstance(temp_password, str) or len(temp_password) < 8:
        raise ValueError("Temporary password must be at least 8 characters long.")

    if len(temp_password) > 128:
        raise ValueError("Temporary password must be at most 128 characters long.")

    validate_password_policy(temp_password, username_clean)

    existing = db.execute(
        select(User).where(func.lower(User.username) == username_clean.lower())
    ).scalar_one_or_none()
    if existing:
        raise ValueError(f"Username '{username_clean}' already exists.")

    if role in ("LEARNER", "OFFICER"):
        if not section_id:
            raise ValueError(f"Role '{role}' requires a valid section_id.")
        sec = db.get(SectionGarden, section_id)
        if not sec:
            raise ValueError(f"Section ID {section_id} does not exist.")
    else:
        section_id = None

    user = User(
        username=username_clean,
        password_hash=get_password_hash(temp_password),
        full_name=full_name_clean,
        role=role,
        section_id=section_id,
        is_active=True,
        must_change_password=True,
    )
    db.add(user)
    db.flush()

    # `trg_users_after_insert` creates EcoProfile in PostgreSQL; only insert if absent
    if role in ("LEARNER", "OFFICER") and db.get(EcoProfile, user.user_id) is None:
        db.add(
            EcoProfile(
                user_id=user.user_id,
                total_points=0,
                eco_rank="Eco_Seed",
                verified_log_count=0,
                endorsements_received=0,
            )
        )

    if role == "OFFICER":
        sec_ids = set(assigned_section_ids or [])
        if section_id:
            sec_ids.add(section_id)
        for sid in sorted(sec_ids):
            sec_obj = db.get(SectionGarden, sid)
            if not sec_obj:
                raise ValueError(f"Assigned officer section ID {sid} does not exist.")
            db.add(OfficerSection(user_id=user.user_id, section_id=sid))

    db.flush()
    return user


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: AdminUserCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    raw_pw = payload.temporary_password or payload.temp_password
    if not raw_pw:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Missing Temporary Password",
            detail="Either temporary_password or temp_password must be provided.",
        )

    try:
        user = _provision_user_in_session(
            db,
            username=payload.username,
            full_name=payload.full_name,
            role=payload.role,
            temp_password=raw_pw,
            section_id=payload.section_id,
            assigned_section_ids=payload.assigned_section_ids,
        )
    except ProblemException:
        db.rollback()
        raise
    except ValueError as exc:
        db.rollback()
        status_code = (
            status.HTTP_409_CONFLICT
            if "already exists" in str(exc)
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        raise ProblemException(
            status_code=status_code,
            title="User Provisioning Failed",
            detail=str(exc),
            type_uri="https://green-campus.local/problems/user-provisioning-error",
        )

    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="USER_CREATED",
        entity_type="users",
        entity_id=str(user.user_id),
        detail={
            "username": user.username,
            "role": user.role,
            "section_id": user.section_id,
        },
        request=request,
    )
    db.commit()
    db.refresh(user)

    return {
        "user_id": user.user_id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "section_id": user.section_id,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
    }


@router.patch("/users/{user_id}")
def update_user(
    user_id: int,
    payload: AdminUserUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    user = db.get(User, user_id)
    if not user:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="User Not Found",
            detail=f"User {user_id} does not exist.",
            type_uri="https://green-campus.local/problems/user-not-found",
        )

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()

    if payload.role is not None:
        if payload.role not in VALID_ROLES:
            raise ProblemException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                title="Invalid Role",
                detail=f"Role must be one of {sorted(VALID_ROLES)}.",
            )
        user.role = payload.role

    if payload.section_id is not None:
        user.section_id = payload.section_id

    if user.role == "ADMIN":
        user.section_id = None
    elif user.section_id is None:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Section Required",
            detail="Learners and Officers must have a valid section_id.",
        )

    if payload.assigned_section_ids is not None and user.role == "OFFICER":
        db.query(OfficerSection).filter(OfficerSection.user_id == user.user_id).delete()
        sec_ids = set(payload.assigned_section_ids)
        if user.section_id:
            sec_ids.add(user.section_id)
        for sid in sorted(sec_ids):
            db.add(OfficerSection(user_id=user.user_id, section_id=sid))

    if payload.is_active is not None:
        user.is_active = payload.is_active
        if not payload.is_active:
            # FR-AUTH-04: Revoke active refresh tokens on deactivation
            now_utc = datetime.now(timezone.utc)
            tokens = (
                db.execute(
                    select(RefreshToken).where(
                        RefreshToken.user_id == user.user_id,
                        RefreshToken.revoked_at.is_(None),
                    )
                )
                .scalars()
                .all()
            )
            for t in tokens:
                t.revoked_at = now_utc

    if payload.reset_password is not None:
        validate_password_policy(payload.reset_password, user.username)
        user.password_hash = get_password_hash(payload.reset_password)
        user.must_change_password = True
        user.failed_login_count = 0
        user.locked_until = None

    user.updated_at = datetime.now(timezone.utc)

    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="USER_UPDATED",
        entity_type="users",
        entity_id=str(user.user_id),
        detail={
            k: v
            for k, v in payload.model_dump(exclude_none=True).items()
            if k != "reset_password"
        },
        request=request,
    )
    db.commit()
    db.refresh(user)

    return {
        "user_id": user.user_id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "section_id": user.section_id,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
    }


@router.post("/users/import", status_code=status.HTTP_201_CREATED)
async def bulk_import_users_csv(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Any:
    """
    SRS FR-ADM-04 Atomic CSV User Import:
      - Expected columns: username, full_name, role, section_name, temporary_password (or temp_password)
        (optional column: officer_sections - semicolon-separated section names)
      - Validates ALL rows first; if ANY row fails validation, rolls back the entire
        batch and returns HTTP 422 with a row-level error list (zero partial imports).
    """
    raw_bytes = await file.read()
    try:
        csv_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Invalid CSV Encoding",
            detail="CSV file must be UTF-8 encoded.",
            type_uri="https://green-campus.local/problems/invalid-csv-encoding",
        )

    reader = csv.DictReader(io.StringIO(csv_text))
    fieldnames = set(reader.fieldnames or [])
    base_required = {"username", "full_name", "role", "section_name"}
    has_pw_col = "temporary_password" in fieldnames or "temp_password" in fieldnames

    if not fieldnames or not base_required.issubset(fieldnames) or not has_pw_col:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Missing CSV Columns",
            detail="CSV header must include: username, full_name, role, section_name, temporary_password.",
            type_uri="https://green-campus.local/problems/invalid-csv-header",
        )

    # Map section_name (case-insensitive) -> section_id
    all_sections = db.execute(select(SectionGarden)).scalars().all()
    section_map: Dict[str, int] = {
        s.section_name.strip().lower(): s.section_id for s in all_sections
    }

    rows = list(reader)
    if not rows:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Empty CSV File",
            detail="The uploaded CSV file contains no data rows.",
            type_uri="https://green-campus.local/problems/empty-csv",
        )

    errors: List[Dict[str, Any]] = []
    created_usernames: List[str] = []

    # Use a nested savepoint so we can validate and provision atomically,
    # rolling back 100% of rows if even a single row fails.
    savepoint = db.begin_nested()
    try:
        for idx, row in enumerate(rows, start=2):  # Row 1 is header
            u_name = (row.get("username") or "").strip()
            f_name = (row.get("full_name") or "").strip()
            role = (row.get("role") or "").strip().upper()
            sec_name = (row.get("section_name") or "").strip()
            temp_pw = (
                row.get("temporary_password")
                or row.get("temp_password")
                or ""
            ).strip()
            officer_secs_raw = (row.get("officer_sections") or "").strip()

            if not u_name or not f_name or not role or not temp_pw:
                errors.append(
                    {
                        "row": idx,
                        "username": u_name,
                        "error": "username, full_name, role, and temporary_password are required.",
                    }
                )
                continue

            sec_id: Optional[int] = None
            if role in ("LEARNER", "OFFICER"):
                if not sec_name:
                    errors.append(
                        {
                            "row": idx,
                            "username": u_name,
                            "error": f"section_name is required for role '{role}'.",
                        }
                    )
                    continue
                sec_id = section_map.get(sec_name.lower())
                if not sec_id:
                    errors.append(
                        {
                            "row": idx,
                            "username": u_name,
                            "error": f"Section '{sec_name}' was not found.",
                        }
                    )
                    continue

            assigned_sec_ids: List[int] = []
            if role == "OFFICER" and officer_secs_raw:
                for extra_sec in [s.strip() for s in officer_secs_raw.split(";") if s.strip()]:
                    mapped_id = section_map.get(extra_sec.lower())
                    if not mapped_id:
                        errors.append(
                            {
                                "row": idx,
                                "username": u_name,
                                "error": f"Officer assigned section '{extra_sec}' was not found.",
                            }
                        )
                    else:
                        assigned_sec_ids.append(mapped_id)

            if any(e["row"] == idx for e in errors):
                continue

            try:
                row_sp = db.begin_nested()
                _provision_user_in_session(
                    db,
                    username=u_name,
                    full_name=f_name,
                    role=role,
                    temp_password=temp_pw,
                    section_id=sec_id,
                    assigned_section_ids=assigned_sec_ids,
                )
                row_sp.commit()
                created_usernames.append(u_name)
            except ProblemException as p_exc:
                row_sp.rollback()
                errors.append(
                    {
                        "row": idx,
                        "username": u_name,
                        "error": p_exc.detail,
                    }
                )
            except Exception as exc:
                row_sp.rollback()
                errors.append(
                    {
                        "row": idx,
                        "username": u_name,
                        "error": str(exc),
                    }
                )

        if errors:
            savepoint.rollback()
        else:
            savepoint.commit()
    except Exception:
        savepoint.rollback()
        raise

    if errors:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            media_type="application/problem+json",
            content={
                "type": "https://green-campus.local/problems/csv-import-validation",
                "title": "CSV Import Validation Failed",
                "status": status.HTTP_422_UNPROCESSABLE_ENTITY,
                "detail": f"{len(errors)} row(s) failed validation. Zero users were imported.",
                "instance": str(request.url.path),
                "errors": errors,
            },
        )

    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="USERS_BULK_IMPORTED",
        entity_type="users",
        entity_id="bulk_csv",
        detail={
            "imported_count": len(created_usernames),
            "usernames": created_usernames,
        },
        request=request,
    )
    db.commit()

    return {
        "imported_count": len(created_usernames),
        "created_usernames": created_usernames,
        "errors": [],
    }


# ============================================================================
# 4. System Settings Management (FR-ADM-05)
# ============================================================================
@router.get("/settings")
def get_system_settings(
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    rows = db.execute(select(SystemSetting)).scalars().all()
    return {
        "settings": {
            r.setting_key: r.setting_value.get("value", r.setting_value)
            if isinstance(r.setting_value, dict)
            else r.setting_value
            for r in rows
        }
    }


@router.patch("/settings")
def update_system_settings(
    payload: SystemSettingsUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    now_utc = datetime.now(timezone.utc)
    updated_keys: Dict[str, Any] = {}

    for key, val in payload.settings.items():
        setting = db.get(SystemSetting, key)
        wrapped_val = val if isinstance(val, dict) and "value" in val else {"value": val}
        if setting:
            setting.setting_value = wrapped_val
            setting.updated_by = current_admin.user_id
            setting.updated_at = now_utc
        else:
            setting = SystemSetting(
                setting_key=key,
                setting_value=wrapped_val,
                updated_by=current_admin.user_id,
                updated_at=now_utc,
            )
            db.add(setting)
        updated_keys[key] = wrapped_val["value"]

    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="SYSTEM_SETTINGS_UPDATED",
        entity_type="system_settings",
        entity_id="global",
        detail=updated_keys,
        request=request,
    )
    db.commit()

    return {"settings": updated_keys}


# ============================================================================
# 5. Endorsement Collusion Report & CSV Data Exports (FR-END-08, FR-ADM-06)
# ============================================================================
@router.get("/reports/endorsement-patterns")
def get_endorsement_collusion_report(
    month: Optional[str] = Query(None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    threshold_pct: float = Query(60.0, ge=1.0, le=100.0),
    min_count: int = Query(1, ge=1),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    """
    SRS FR-END-08: Flags endorser->recipient pairs where the percentage of an
    endorser's endorsements going to a single recipient meets or exceeds threshold_pct.
    """
    stmt = select(
        Endorsement.endorser_id,
        Endorsement.recipient_id,
        func.count(Endorsement.endorsement_id).label("pair_count"),
    )
    if month:
        _, start_utc, end_utc = _parse_month_bounds_utc(month)
        stmt = stmt.where(
            Endorsement.created_at >= start_utc,
            Endorsement.created_at < end_utc,
        )

    pair_rows = (
        db.execute(stmt.group_by(Endorsement.endorser_id, Endorsement.recipient_id)).all()
    )

    totals_by_endorser: Dict[int, int] = {}
    for r in pair_rows:
        totals_by_endorser[int(r.endorser_id)] = totals_by_endorser.get(
            int(r.endorser_id), 0
        ) + int(r.pair_count)

    flagged_pairs: List[Dict[str, Any]] = []
    for r in pair_rows:
        e_id = int(r.endorser_id)
        rec_id = int(r.recipient_id)
        p_count = int(r.pair_count)
        total_given = totals_by_endorser.get(e_id, 0)
        if total_given < min_count:
            continue

        pct = round((p_count / total_given) * 100.0, 2)
        if pct >= threshold_pct:
            endorser = db.get(User, e_id)
            recipient = db.get(User, rec_id)
            flagged_pairs.append(
                {
                    "endorser_id": e_id,
                    "endorser_username": endorser.username if endorser else str(e_id),
                    "recipient_id": rec_id,
                    "recipient_username": recipient.username if recipient else str(rec_id),
                    "endorsements_to_recipient": p_count,
                    "total_endorsements_by_endorser": total_given,
                    "concentration_pct": pct,
                }
            )

    flagged_pairs.sort(key=lambda x: (-x["concentration_pct"], -x["endorsements_to_recipient"]))
    return {
        "month": month,
        "threshold_pct": threshold_pct,
        "flagged_pairs": flagged_pairs,
    }


@router.get("/reports/export")
def export_csv_report(
    report_type: str = Query("logs", description="'logs' or 'leaderboards'"),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> StreamingResponse:
    """
    SRS FR-ADM-06: Exports school eco-logs or section/learner leaderboards as a CSV file.
    """
    output = io.StringIO()
    writer = csv.writer(output)

    if report_type == "logs":
        writer.writerow(
            [
                "log_id",
                "user_id",
                "username",
                "section_id",
                "activity_type",
                "points_value",
                "status",
                "activity_date",
                "ai_status",
                "ai_confidence",
                "reviewed_by",
                "reviewed_at",
                "created_at",
            ]
        )
        rows = (
            db.execute(
                select(EcoLog, User.username)
                .join(User, User.user_id == EcoLog.user_id)
                .order_by(EcoLog.log_id.asc())
            )
            .all()
        )
        for log_obj, username in rows:
            writer.writerow(
                [
                    log_obj.log_id,
                    log_obj.user_id,
                    username,
                    log_obj.section_id,
                    log_obj.activity_type,
                    log_obj.points_value,
                    log_obj.status,
                    log_obj.activity_date.isoformat() if log_obj.activity_date else "",
                    log_obj.ai_status,
                    str(log_obj.ai_confidence) if log_obj.ai_confidence is not None else "",
                    log_obj.reviewed_by or "",
                    log_obj.reviewed_at.isoformat() if log_obj.reviewed_at else "",
                    log_obj.created_at.isoformat() if log_obj.created_at else "",
                ]
            )
        filename = "green_campus_eco_logs.csv"
    elif report_type == "leaderboards":
        writer.writerow(
            [
                "section_id",
                "section_name",
                "grade_level",
                "school_year",
                "total_points",
                "garden_stage",
                "is_active",
            ]
        )
        sections = (
            db.execute(
                select(SectionGarden).order_by(
                    SectionGarden.total_points.desc(), SectionGarden.section_id.asc()
                )
            )
            .scalars()
            .all()
        )
        for s in sections:
            writer.writerow(
                [
                    s.section_id,
                    s.section_name,
                    s.grade_level,
                    s.school_year,
                    s.total_points,
                    s.garden_stage,
                    s.is_active,
                ]
            )
        filename = "green_campus_leaderboards.csv"
    else:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Invalid Report Type",
            detail="report_type must be either 'logs' or 'leaderboards'.",
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ============================================================================
# 6. Monthly PDF Certificates (FR-CERT-01..10 & Section 5.7)
# ============================================================================
@router.get("/certificates/ranking")
@router.get("/certificates/preview")
def preview_monthly_certificates(
    month: str = Query(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    ranking_basis: str = Query("TOTAL_POINTS"),
    top_n: Optional[int] = Query(None, ge=1, le=10),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    standings = compute_monthly_section_standings(
        db=db, month_str=month, ranking_basis=ranking_basis, top_n=top_n
    )
    return {
        "month": month,
        "ranking_basis": ranking_basis,
        "top_n": top_n or _get_default_top_n(db),
        "winners": standings,
        "standings": standings,
    }


@router.post("/certificates", status_code=status.HTTP_201_CREATED)
@router.post("/certificates/generate", status_code=status.HTTP_201_CREATED)
def generate_monthly_certificates(
    payload: CertificateGenerateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    """
    SRS FR-CERT-04..10 & Section 5.7:
      - Computes top N sections for the given Manila month (excluding 0-point sections).
      - Idempotent when reissue=False: returns existing latest certificate for (section_id, period_month)
        without duplicating rows.
      - When reissue=True: increments revision (R1 -> R2, etc.) and generates a new PDF.
    """
    period_month, _, _ = _parse_month_bounds_utc(payload.month)
    standings = compute_monthly_section_standings(
        db=db,
        month_str=payload.month,
        ranking_basis=payload.ranking_basis,
        top_n=payload.top_n,
    )

    yyyymm = payload.month.replace("-", "")
    certs_dir = settings.STORAGE_DIR / "certificates" / payload.month
    certs_dir.mkdir(parents=True, exist_ok=True)

    generated_items: List[Dict[str, Any]] = []

    for item in standings:
        sec_id = item["section_id"]
        placement = item["placement"]

        existing_latest = (
            db.execute(
                select(Certificate)
                .where(
                    Certificate.section_id == sec_id,
                    Certificate.period_month == period_month,
                )
                .order_by(Certificate.revision.desc())
                .limit(1)
            )
            .scalars()
            .first()
        )

        if existing_latest and not payload.reissue:
            generated_items.append(
                {
                    "certificate_id": existing_latest.certificate_id,
                    "certificate_no": existing_latest.certificate_no,
                    "section_id": existing_latest.section_id,
                    "section_name": item["section_name"],
                    "placement": existing_latest.placement,
                    "total_points": float(existing_latest.total_points),
                    "ranking_basis": existing_latest.ranking_basis,
                    "revision": existing_latest.revision,
                    "reissued": False,
                }
            )
            continue

        next_revision = (existing_latest.revision + 1) if existing_latest else 1
        cert_no = f"GCE-{yyyymm}-S{sec_id}-P{placement}-R{next_revision}"
        rel_path = f"certificates/{payload.month}/{cert_no}.pdf"
        abs_path = settings.STORAGE_DIR / rel_path

        now_utc = datetime.now(timezone.utc)
        pdf_bytes = render_certificate_pdf(
            certificate_no=cert_no,
            section_name=item["section_name"],
            grade_level=item["grade_level"],
            school_year=item["school_year"],
            period_month=period_month,
            placement=placement,
            total_points=item["ranking_metric"],
            ranking_basis=payload.ranking_basis,
            revision=next_revision,
            issued_at=now_utc,
        )
        abs_path.write_bytes(pdf_bytes)

        cert_row = Certificate(
            section_id=sec_id,
            period_month=period_month,
            placement=placement,
            total_points=Decimal(str(item["ranking_metric"])),
            ranking_basis=payload.ranking_basis,
            revision=next_revision,
            certificate_no=cert_no,
            file_path=rel_path,
            generated_by=current_admin.user_id,
            generated_at=now_utc,
        )
        db.add(cert_row)
        db.flush()

        generated_items.append(
            {
                "certificate_id": cert_row.certificate_id,
                "certificate_no": cert_row.certificate_no,
                "section_id": cert_row.section_id,
                "section_name": item["section_name"],
                "placement": cert_row.placement,
                "total_points": float(cert_row.total_points),
                "ranking_basis": cert_row.ranking_basis,
                "revision": cert_row.revision,
                "reissued": bool(existing_latest and payload.reissue),
            }
        )

    record_audit(
        db=db,
        actor_id=current_admin.user_id,
        action="CERTIFICATES_GENERATED",
        entity_type="certificates",
        entity_id=payload.month,
        detail={
            "month": payload.month,
            "ranking_basis": payload.ranking_basis,
            "reissue": payload.reissue,
            "count": len(generated_items),
        },
        request=request,
    )
    db.commit()

    return {
        "month": payload.month,
        "ranking_basis": payload.ranking_basis,
        "certificates": generated_items,
    }


@router.get("/certificates")
def list_certificates(
    month: Optional[str] = Query(None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    stmt = (
        select(Certificate, SectionGarden.section_name)
        .join(SectionGarden, SectionGarden.section_id == Certificate.section_id)
        .order_by(
            Certificate.period_month.desc(),
            Certificate.placement.asc(),
            Certificate.revision.desc(),
        )
    )
    if month:
        period_month, _, _ = _parse_month_bounds_utc(month)
        stmt = stmt.where(Certificate.period_month == period_month)

    rows = db.execute(stmt).all()
    items = [
        {
            "certificate_id": c.certificate_id,
            "certificate_no": c.certificate_no,
            "section_id": c.section_id,
            "section_name": sec_name,
            "period_month": c.period_month.isoformat(),
            "placement": c.placement,
            "total_points": float(c.total_points),
            "ranking_basis": c.ranking_basis,
            "revision": c.revision,
            "generated_at": c.generated_at.isoformat() if c.generated_at else None,
        }
        for c, sec_name in rows
    ]
    return {"items": items, "total": len(items)}


@router.get("/certificates/download")
@router.get("/certificates/download-zip")
def download_monthly_certificates_zip(
    month: str = Query(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Response:
    """
    SRS FR-CERT-08 / FR-CERT-09: Downloads a ZIP archive containing the latest revision PDF
    certificate for each top-ranked section in the specified month.
    """
    period_month, _, _ = _parse_month_bounds_utc(month)
    certs = (
        db.execute(
            select(Certificate)
            .where(Certificate.period_month == period_month)
            .order_by(Certificate.placement.asc(), Certificate.revision.desc())
        )
        .scalars()
        .all()
    )

    # Keep latest revision per section_id
    latest_by_section: Dict[int, Certificate] = {}
    for c in certs:
        if c.section_id not in latest_by_section:
            latest_by_section[c.section_id] = c

    if not latest_by_section:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="No Certificates Found",
            detail=f"No generated certificates exist for month {month}.",
            type_uri="https://green-campus.local/problems/certificates-not-found",
        )

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for cert in latest_by_section.values():
            abs_path = settings.STORAGE_DIR / cert.file_path
            if abs_path.exists():
                zf.writestr(f"{cert.certificate_no}.pdf", abs_path.read_bytes())

    zip_buffer.seek(0)
    return Response(
        content=zip_buffer.getvalue(),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="GCE-Certificates-{month}.zip"'
        },
    )


@router.get("/certificates/{certificate_id}/download")
def download_single_certificate_pdf(
    certificate_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> FileResponse:
    cert = db.get(Certificate, certificate_id)
    if not cert:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="Certificate Not Found",
            detail=f"Certificate {certificate_id} does not exist.",
            type_uri="https://green-campus.local/problems/certificate-not-found",
        )

    abs_path = settings.STORAGE_DIR / cert.file_path
    if not abs_path.exists():
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="Certificate File Missing",
            detail=f"PDF file for certificate {cert.certificate_no} was not found on disk.",
            type_uri="https://green-campus.local/problems/certificate-file-missing",
        )

    return FileResponse(
        path=str(abs_path),
        media_type="application/pdf",
        filename=f"{cert.certificate_no}.pdf",
    )


# ============================================================================
# 7. Audit Log Viewer (FR-ADM-07)
# ============================================================================
@router.get("/audit")
@router.get("/audit-logs")
def list_audit_logs(
    action: Optional[str] = Query(None),
    actor_id: Optional[int] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
) -> Dict[str, Any]:
    count_stmt = select(func.count(AuditLog.audit_id))
    stmt = (
        select(AuditLog, User.username)
        .outerjoin(User, User.user_id == AuditLog.actor_id)
        .order_by(AuditLog.audit_id.desc())
        .limit(limit)
    )
    if action:
        count_stmt = count_stmt.where(AuditLog.action == action)
        stmt = stmt.where(AuditLog.action == action)
    if actor_id is not None:
        count_stmt = count_stmt.where(AuditLog.actor_id == actor_id)
        stmt = stmt.where(AuditLog.actor_id == actor_id)

    total_count = int(db.execute(count_stmt).scalar_one() or 0)
    rows = db.execute(stmt).all()
    items = [
        {
            "audit_id": a.audit_id,
            "actor_id": a.actor_id,
            "actor_username": username,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "detail": a.detail,
            "ip_address": str(a.ip_address) if a.ip_address else None,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a, username in rows
    ]
    return {"items": items, "total": total_count}