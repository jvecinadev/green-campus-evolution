import calendar
import csv
import io
import uuid
import zipfile
from datetime import date, datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile, status
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import (
    get_current_admin,
    get_password_hash,
    validate_password_policy,
)
from app.models.models import (
    ActivityType,
    AuditLog,
    Certificate,
    EcoLog,
    EcoProfile,
    Endorsement,
    LogStatus,
    OfficerSection,
    RefreshToken,
    SectionGarden,
    SystemSetting,
    User,
    UserRole,
)
from app.services.audit_service import record_audit
from app.services.pdf_service import generate_certificate_pdf

router = APIRouter(prefix="/admin", tags=["Administration & Certificates"])


# ==============================================================================
# REQUEST SCHEMAS
# ==============================================================================
class SectionCreatePayload(BaseModel):
    section_name: str = Field(..., min_length=1, max_length=80)
    grade_level: int = Field(..., ge=7, le=12)
    school_year: str = Field(..., pattern=r"^\d{4}-\d{4}$")


class SectionUpdatePayload(BaseModel):
    section_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    grade_level: Optional[int] = Field(default=None, ge=7, le=12)
    school_year: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{4}$")
    is_active: Optional[bool] = None


class UserCreatePayload(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    full_name: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole
    section_id: Optional[int] = None
    assigned_section_ids: list[int] = Field(default_factory=list)
    must_change_password: bool = True


class UserUpdatePayload(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    role: Optional[UserRole] = None
    section_id: Optional[int] = None
    is_active: Optional[bool] = None
    new_password: Optional[str] = Field(default=None, min_length=8, max_length=128)
    must_change_password: Optional[bool] = None


class OfficerSectionsPayload(BaseModel):
    section_ids: list[int] = Field(..., min_length=1)


class SettingsUpdatePayload(BaseModel):
    settings: dict[str, Any]


class CertificateGeneratePayload(BaseModel):
    month: str = Field(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    top_n: Optional[int] = Field(default=None, ge=1, le=10)
    ranking_basis: Optional[str] = Field(
        default=None, pattern=r"^(TOTAL_POINTS|PER_LEARNER)$"
    )
    reissue: bool = False


# ==============================================================================
# 1. SCHOOL-WIDE ANALYTICS DASHBOARD (FR-ADM-01, FR-ADM-02)
# ==============================================================================
@router.get("/dashboard")
def get_admin_dashboard(
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    verified_logs = db.execute(
        select(func.count(EcoLog.log_id)).where(EcoLog.status == LogStatus.VERIFIED)
    ).scalar_one()
    pending_logs = db.execute(
        select(func.count(EcoLog.log_id)).where(EcoLog.status == LogStatus.PENDING)
    ).scalar_one()
    rejected_logs = db.execute(
        select(func.count(EcoLog.log_id)).where(EcoLog.status == LogStatus.REJECTED)
    ).scalar_one()

    active_learners = db.execute(
        select(func.count(User.user_id)).where(
            User.role == UserRole.LEARNER, User.is_active.is_(True)
        )
    ).scalar_one()
    active_sections = db.execute(
        select(func.count(SectionGarden.section_id)).where(
            SectionGarden.is_active.is_(True)
        )
    ).scalar_one()
    total_points = db.execute(
        select(func.coalesce(func.sum(SectionGarden.total_points), 0))
    ).scalar_one()

    cat_rows = db.execute(
        select(
            EcoLog.activity_type,
            func.count(EcoLog.log_id),
            func.coalesce(func.sum(EcoLog.points_value), 0),
        )
        .where(EcoLog.status == LogStatus.VERIFIED)
        .group_by(EcoLog.activity_type)
    ).all()
    by_category = {
        act.value: {"count": 0, "points": 0} for act in ActivityType
    }
    for act, cnt, pts in cat_rows:
        by_category[act.value] = {"count": int(cnt), "points": int(pts)}

    sec_rows = db.execute(
        select(SectionGarden).order_by(
            SectionGarden.total_points.desc(), SectionGarden.section_name.asc()
        )
    ).scalars().all()
    sections_comparison = [
        {
            "section_id": s.section_id,
            "section_name": s.section_name,
            "grade_level": s.grade_level,
            "school_year": s.school_year,
            "total_points": s.total_points,
            "garden_stage": s.garden_stage.value,
            "is_active": s.is_active,
        }
        for s in sec_rows
    ]

    monthly_rows = db.execute(
        text(
            """
            SELECT
                TO_CHAR(reviewed_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM') AS month,
                COUNT(*) AS verified_logs,
                COALESCE(SUM(points_value), 0) AS log_points
            FROM eco_logs
            WHERE status = 'VERIFIED' AND reviewed_at IS NOT NULL
            GROUP BY 1
            ORDER BY 1 DESC
            LIMIT 12
            """
        )
    ).mappings().all()

    return {
        "totals": {
            "verified_logs": int(verified_logs),
            "pending_logs": int(pending_logs),
            "rejected_logs": int(rejected_logs),
            "active_learners": int(active_learners),
            "active_sections": int(active_sections),
            "total_points_awarded": int(total_points),
        },
        "activity_breakdown": by_category,
        "sections_comparison": sections_comparison,
        "monthly_series": [
            {
                "month": r["month"],
                "verified_logs": int(r["verified_logs"]),
                "log_points": int(r["log_points"]),
            }
            for r in monthly_rows
        ],
    }


# ==============================================================================
# 2. SECTIONS MANAGEMENT (FR-ADM-03)
# ==============================================================================
@router.get("/sections")
def list_sections(
    include_inactive: bool = Query(default=True),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    stmt = select(SectionGarden)
    if not include_inactive:
        stmt = stmt.where(SectionGarden.is_active.is_(True))
    sections = db.execute(
        stmt.order_by(SectionGarden.grade_level.asc(), SectionGarden.section_name.asc())
    ).scalars().all()

    items = []
    for s in sections:
        learner_count = db.execute(
            select(func.count(User.user_id)).where(
                User.section_id == s.section_id,
                User.role == UserRole.LEARNER,
                User.is_active.is_(True),
            )
        ).scalar_one()
        items.append(
            {
                "section_id": s.section_id,
                "section_name": s.section_name,
                "grade_level": s.grade_level,
                "school_year": s.school_year,
                "total_points": s.total_points,
                "garden_stage": s.garden_stage.value,
                "is_active": s.is_active,
                "active_learners": int(learner_count),
                "created_at": s.created_at.isoformat(),
            }
        )
    return {"items": items, "total": len(items)}


@router.post("/sections", status_code=status.HTTP_201_CREATED)
def create_section(
    payload: SectionCreatePayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    section = SectionGarden(
        section_name=payload.section_name.strip(),
        grade_level=payload.grade_level,
        school_year=payload.school_year.strip(),
        is_active=True,
    )
    db.add(section)
    db.flush()

    record_audit(
        db,
        action="SECTION_CREATED",
        actor_id=current_user.user_id,
        entity_type="section_gardens",
        entity_id=section.section_id,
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
        "garden_stage": section.garden_stage.value,
        "is_active": section.is_active,
    }


@router.patch("/sections/{section_id}")
def update_section(
    section_id: int,
    payload: SectionUpdatePayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    section = db.get(SectionGarden, section_id)
    if not section:
        raise ProblemException(
            status_code=404,
            code="SECTION_NOT_FOUND",
            detail=f"Section {section_id} does not exist.",
        )

    changes: dict[str, Any] = {}
    if payload.section_name is not None:
        section.section_name = payload.section_name.strip()
        changes["section_name"] = section.section_name
    if payload.grade_level is not None:
        section.grade_level = payload.grade_level
        changes["grade_level"] = section.grade_level
    if payload.school_year is not None:
        section.school_year = payload.school_year.strip()
        changes["school_year"] = section.school_year
    if payload.is_active is not None:
        section.is_active = payload.is_active
        changes["is_active"] = section.is_active

    section.updated_at = datetime.now(timezone.utc)
    record_audit(
        db,
        action="SECTION_UPDATED",
        actor_id=current_user.user_id,
        entity_type="section_gardens",
        entity_id=section.section_id,
        detail=changes,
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
        "garden_stage": section.garden_stage.value,
        "is_active": section.is_active,
    }


# ==============================================================================
# 3. USERS & ATOMIC CSV IMPORT (FR-AUTH-01, FR-AUTH-07, FR-ADM-03)
# ==============================================================================
@router.get("/users")
def list_users(
    role: Optional[UserRole] = Query(default=None),
    section_id: Optional[int] = Query(default=None),
    is_active: Optional[bool] = Query(default=None),
    q: Optional[str] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    stmt = select(User)
    if role is not None:
        stmt = stmt.where(User.role == role)
    if section_id is not None:
        stmt = stmt.where(User.section_id == section_id)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            User.username.ilike(pattern) | User.full_name.ilike(pattern)
        )

    total = db.execute(
        select(func.count()).select_from(stmt.subquery())
    ).scalar_one()

    users = db.execute(
        stmt.order_by(User.created_at.desc()).limit(limit).offset(offset)
    ).scalars().all()

    items = []
    for u in users:
        assigned = (
            db.execute(
                select(OfficerSection.section_id).where(
                    OfficerSection.user_id == u.user_id
                )
            )
            .scalars()
            .all()
            if u.role == UserRole.OFFICER
            else []
        )
        items.append(
            {
                "user_id": str(u.user_id),
                "username": u.username,
                "full_name": u.full_name,
                "role": u.role.value,
                "section_id": u.section_id,
                "assigned_section_ids": list(assigned),
                "is_active": u.is_active,
                "must_change_password": u.must_change_password,
                "last_login_at": u.last_login_at.isoformat()
                if u.last_login_at
                else None,
                "created_at": u.created_at.isoformat(),
            }
        )

    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreatePayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    validate_password_policy(payload.username, payload.password)

    if payload.role == UserRole.LEARNER and payload.section_id is None:
        raise ProblemException(
            status_code=422,
            code="SECTION_REQUIRED",
            detail="A Learner account must be assigned to a section.",
        )
    if payload.role == UserRole.ADMIN and payload.section_id is not None:
        raise ProblemException(
            status_code=422,
            code="ADMIN_NO_SECTION",
            detail="An Administrator account cannot belong to a student section.",
        )

    existing = db.scalars(
        select(User).where(func.lower(User.username) == payload.username.strip().lower())
    ).first()
    if existing:
        raise ProblemException(
            status_code=409,
            code="DUPLICATE_USERNAME",
            detail=f"Username '{payload.username}' is already taken.",
        )

    user = User(
        username=payload.username.strip(),
        full_name=payload.full_name.strip(),
        password_hash=get_password_hash(payload.password),
        role=payload.role,
        section_id=payload.section_id,
        is_active=True,
        must_change_password=payload.must_change_password,
    )
    db.add(user)
    db.flush()

    if payload.role == UserRole.OFFICER:
        sec_ids = set(payload.assigned_section_ids)
        if payload.section_id is not None:
            sec_ids.add(payload.section_id)
        for sid in sec_ids:
            db.add(OfficerSection(user_id=user.user_id, section_id=sid))

    record_audit(
        db,
        action="USER_CREATED",
        actor_id=current_user.user_id,
        entity_type="users",
        entity_id=user.user_id,
        detail={
            "username": user.username,
            "role": user.role.value,
            "section_id": user.section_id,
        },
        request=request,
    )
    db.commit()
    db.refresh(user)

    return {
        "user_id": str(user.user_id),
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role.value,
        "section_id": user.section_id,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
    }


@router.patch("/users/{user_id}")
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdatePayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user:
        raise ProblemException(
            status_code=404,
            code="USER_NOT_FOUND",
            detail=f"User {user_id} does not exist.",
        )

    now = datetime.now(timezone.utc)
    changes: dict[str, Any] = {}

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
        changes["full_name"] = user.full_name
    if payload.role is not None:
        user.role = payload.role
        changes["role"] = user.role.value
    if payload.section_id is not None:
        user.section_id = payload.section_id
        changes["section_id"] = user.section_id
    if payload.is_active is not None:
        user.is_active = payload.is_active
        changes["is_active"] = user.is_active
        if not payload.is_active:
            # FR-AUTH-04 & FR-AUTH-07: Revoke refresh tokens on deactivation
            db.execute(
                update(RefreshToken)
                .where(
                    RefreshToken.user_id == user.user_id,
                    RefreshToken.revoked_at.is_(None),
                )
                .values(revoked_at=now)
            )
    if payload.new_password is not None:
        validate_password_policy(user.username, payload.new_password)
        user.password_hash = get_password_hash(payload.new_password)
        user.must_change_password = (
            payload.must_change_password
            if payload.must_change_password is not None
            else True
        )
        changes["password_reset"] = True
        db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.user_id == user.user_id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
    elif payload.must_change_password is not None:
        user.must_change_password = payload.must_change_password
        changes["must_change_password"] = user.must_change_password

    user.updated_at = now
    record_audit(
        db,
        action="USER_UPDATED",
        actor_id=current_user.user_id,
        entity_type="users",
        entity_id=user.user_id,
        detail=changes,
        request=request,
    )
    db.commit()
    db.refresh(user)

    return {
        "user_id": str(user.user_id),
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role.value,
        "section_id": user.section_id,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
    }


@router.put("/officers/{user_id}/sections")
def assign_officer_sections(
    user_id: uuid.UUID,
    payload: OfficerSectionsPayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    officer = db.get(User, user_id)
    if not officer or officer.role != UserRole.OFFICER:
        raise ProblemException(
            status_code=404,
            code="OFFICER_NOT_FOUND",
            detail="Target user does not exist or is not an Officer.",
        )

    unique_ids = sorted(set(payload.section_ids))
    existing_sections = (
        db.execute(
            select(SectionGarden.section_id).where(
                SectionGarden.section_id.in_(unique_ids)
            )
        )
        .scalars()
        .all()
    )
    if len(existing_sections) != len(unique_ids):
        raise ProblemException(
            status_code=422,
            code="INVALID_SECTION_ID",
            detail="One or more section_ids do not exist.",
        )

    db.execute(delete(OfficerSection).where(OfficerSection.user_id == user_id))
    for sid in unique_ids:
        db.add(OfficerSection(user_id=user_id, section_id=sid))

    record_audit(
        db,
        action="OFFICER_SECTIONS_UPDATED",
        actor_id=current_user.user_id,
        entity_type="officer_sections",
        entity_id=user_id,
        detail={"section_ids": unique_ids},
        request=request,
    )
    db.commit()

    return {"user_id": str(user_id), "assigned_section_ids": unique_ids}


@router.post("/users/import", status_code=status.HTTP_201_CREATED)
async def bulk_import_users_csv(
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    FR-AUTH-01, FR-ADM-03:
    Bulk-imports users via CSV with a row-level validation report and
    NO partial import of invalid files.
    Expected columns: username, full_name, role, section_name (or section_id), temporary_password (or password)
    """
    raw_bytes = await file.read()
    try:
        text_content = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ProblemException(
            status_code=400,
            code="INVALID_CSV_ENCODING",
            detail="CSV file must be UTF-8 encoded.",
        ) from exc

    reader = csv.DictReader(io.StringIO(text_content))
    if not reader.fieldnames:
        raise ProblemException(
            status_code=422,
            code="EMPTY_CSV",
            detail="CSV file is missing headers.",
        )

    sections = db.execute(select(SectionGarden)).scalars().all()
    sec_by_name = {s.section_name.strip().lower(): s.section_id for s in sections}
    sec_by_id = {s.section_id: s.section_id for s in sections}

    existing_usernames = set(
        db.execute(select(func.lower(User.username))).scalars().all()
    )

    seen_in_file: set[str] = set()
    rows_to_insert: list[dict[str, Any]] = []
    row_errors: list[dict[str, Any]] = []

    for row_idx, row in enumerate(reader, start=2):
        username = (row.get("username") or "").strip()
        full_name = (row.get("full_name") or "").strip()
        role_str = (row.get("role") or "LEARNER").strip().upper()
        sec_name = (row.get("section_name") or "").strip()
        sec_id_raw = (row.get("section_id") or "").strip()
        temp_pw = (
            row.get("temporary_password") or row.get("password") or ""
        ).strip()

        if not username:
            row_errors.append(
                {"row": row_idx, "username": username, "error": "Missing username"}
            )
            continue

        uname_lower = username.lower()
        if uname_lower in existing_usernames or uname_lower in seen_in_file:
            row_errors.append(
                {
                    "row": row_idx,
                    "username": username,
                    "error": f"Duplicate username '{username}'",
                }
            )
            continue
        seen_in_file.add(uname_lower)

        if not full_name:
            row_errors.append(
                {"row": row_idx, "username": username, "error": "Missing full_name"}
            )
            continue

        try:
            role_enum = UserRole(role_str)
        except ValueError:
            row_errors.append(
                {
                    "row": row_idx,
                    "username": username,
                    "error": f"Invalid role '{role_str}'",
                }
            )
            continue

        try:
            validate_password_policy(username, temp_pw)
        except ProblemException as p_exc:
            row_errors.append(
                {"row": row_idx, "username": username, "error": p_exc.detail}
            )
            continue

        resolved_sec_id: Optional[int] = None
        if sec_id_raw:
            try:
                sid = int(sec_id_raw)
                resolved_sec_id = sec_by_id.get(sid)
            except ValueError:
                resolved_sec_id = None
        elif sec_name:
            resolved_sec_id = sec_by_name.get(sec_name.lower())

        if role_enum == UserRole.LEARNER and resolved_sec_id is None:
            row_errors.append(
                {
                    "row": row_idx,
                    "username": username,
                    "error": f"Unknown or missing section for Learner ('{sec_name or sec_id_raw}')",
                }
            )
            continue

        if role_enum == UserRole.ADMIN and resolved_sec_id is not None:
            row_errors.append(
                {
                    "row": row_idx,
                    "username": username,
                    "error": "ADMIN role cannot have a section",
                }
            )
            continue

        rows_to_insert.append(
            {
                "username": username,
                "full_name": full_name,
                "password_hash": get_password_hash(temp_pw),
                "role": role_enum,
                "section_id": resolved_sec_id,
            }
        )

    if row_errors:
        raise ProblemException(
            status_code=422,
            code="CSV_VALIDATION_FAILED",
            detail=f"CSV validation failed on {len(row_errors)} row(s). No users were imported.",
            extra={"row_errors": row_errors},
        )

    if not rows_to_insert:
        raise ProblemException(
            status_code=422,
            code="EMPTY_CSV_ROWS",
            detail="CSV file contains no user rows to import.",
        )

    created_usernames: list[str] = []
    for item in rows_to_insert:
        u = User(
            username=item["username"],
            full_name=item["full_name"],
            password_hash=item["password_hash"],
            role=item["role"],
            section_id=item["section_id"],
            is_active=True,
            must_change_password=True,
        )
        db.add(u)
        db.flush()
        if u.role == UserRole.OFFICER and u.section_id is not None:
            db.add(OfficerSection(user_id=u.user_id, section_id=u.section_id))
        created_usernames.append(u.username)

    record_audit(
        db,
        action="USERS_CSV_IMPORTED",
        actor_id=current_user.user_id,
        entity_type="users",
        detail={"imported_count": len(created_usernames)},
        request=request,
    )
    db.commit()

    return {
        "imported_count": len(created_usernames),
        "usernames": created_usernames,
        "row_errors": [],
    }


# ==============================================================================
# 4. SYSTEM SETTINGS & AUDIT LOG VIEWER (FR-ADM-04, FR-ADM-06)
# ==============================================================================
@router.get("/settings")
def get_system_settings(
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(SystemSetting).order_by(SystemSetting.setting_key.asc())
    ).scalars().all()
    return {
        "settings": {r.setting_key: r.setting_value for r in rows},
        "items": [
            {
                "setting_key": r.setting_key,
                "setting_value": r.setting_value,
                "updated_at": r.updated_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.patch("/settings")
def update_system_settings(
    payload: SettingsUpdatePayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    for k, v in payload.settings.items():
        setting = db.get(SystemSetting, k)
        if setting:
            setting.setting_value = v
            setting.updated_by = current_user.user_id
            setting.updated_at = now
        else:
            db.add(
                SystemSetting(
                    setting_key=k,
                    setting_value=v,
                    updated_by=current_user.user_id,
                    updated_at=now,
                )
            )

    record_audit(
        db,
        action="SYSTEM_SETTINGS_UPDATED",
        actor_id=current_user.user_id,
        entity_type="system_settings",
        detail=payload.settings,
        request=request,
    )
    db.commit()
    return get_system_settings(current_user=current_user, db=db)


@router.get("/audit")
def list_audit_logs(
    actor_id: Optional[uuid.UUID] = Query(default=None),
    action: Optional[str] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLog, User.username).outerjoin(
        User, User.user_id == AuditLog.actor_id
    )
    if actor_id is not None:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    if date_from is not None:
        stmt = stmt.where(func.date(AuditLog.created_at) >= date_from)
    if date_to is not None:
        stmt = stmt.where(func.date(AuditLog.created_at) <= date_to)

    total = db.execute(
        select(func.count()).select_from(stmt.subquery())
    ).scalar_one()

    rows = db.execute(
        stmt.order_by(AuditLog.created_at.desc(), AuditLog.audit_id.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    items = [
        {
            "audit_id": a.audit_id,
            "actor_id": str(a.actor_id) if a.actor_id else None,
            "actor_username": uname,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "detail": a.detail,
            "ip_address": str(a.ip_address) if a.ip_address else None,
            "created_at": a.created_at.isoformat(),
        }
        for a, uname in rows
    ]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


# ==============================================================================
# 5. CSV EXPORT & ENDORSEMENT COLLUSION REPORT (FR-ADM-05, FR-END-08)
# ==============================================================================
@router.get("/reports/export")
def export_report_csv(
    report_type: str = Query(default="logs", pattern="^(logs|leaderboards)$"),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    buf = io.StringIO()
    writer = csv.writer(buf)

    if report_type == "logs":
        writer.writerow(
            [
                "log_id",
                "username",
                "full_name",
                "section_name",
                "activity_type",
                "points_value",
                "activity_date",
                "status",
                "reviewed_at",
            ]
        )
        stmt = (
            select(
                EcoLog.log_id,
                User.username,
                User.full_name,
                SectionGarden.section_name,
                EcoLog.activity_type,
                EcoLog.points_value,
                EcoLog.activity_date,
                EcoLog.status,
                EcoLog.reviewed_at,
            )
            .join(User, User.user_id == EcoLog.user_id)
            .join(SectionGarden, SectionGarden.section_id == EcoLog.section_id)
        )
        if date_from:
            stmt = stmt.where(EcoLog.activity_date >= date_from)
        if date_to:
            stmt = stmt.where(EcoLog.activity_date <= date_to)
        rows = db.execute(stmt.order_by(EcoLog.log_id.desc())).all()
        for r in rows:
            writer.writerow(
                [
                    r.log_id,
                    r.username,
                    r.full_name,
                    r.section_name,
                    r.activity_type.value,
                    r.points_value,
                    r.activity_date.isoformat(),
                    r.status.value,
                    r.reviewed_at.isoformat() if r.reviewed_at else "",
                ]
            )
    else:
        writer.writerow(
            [
                "section_name",
                "grade_level",
                "school_year",
                "username",
                "full_name",
                "total_points",
                "eco_rank",
                "verified_log_count",
                "endorsements_received",
            ]
        )
        rows = db.execute(
            select(
                SectionGarden.section_name,
                SectionGarden.grade_level,
                SectionGarden.school_year,
                User.username,
                User.full_name,
                EcoProfile.total_points,
                EcoProfile.eco_rank,
                EcoProfile.verified_log_count,
                EcoProfile.endorsements_received,
            )
            .join(User, User.section_id == SectionGarden.section_id)
            .join(EcoProfile, EcoProfile.user_id == User.user_id)
            .where(User.role == UserRole.LEARNER)
            .order_by(
                SectionGarden.section_name.asc(),
                EcoProfile.total_points.desc(),
            )
        ).all()
        for r in rows:
            writer.writerow(
                [
                    r.section_name,
                    r.grade_level,
                    r.school_year,
                    r.username,
                    r.full_name,
                    r.total_points,
                    r.eco_rank.value,
                    r.verified_log_count,
                    r.endorsements_received,
                ]
            )

    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="gce_{report_type}_report.csv"'
        },
    )


@router.get("/reports/endorsement-patterns")
def get_endorsement_collusion_patterns(
    min_count: int = Query(default=3, ge=1),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    FR-END-08:
    Collusion indicator report identifying Learner pairs who endorse each other
    with abnormal frequency.
    """
    rows = db.execute(
        text(
            """
            SELECT
                e.endorser_id,
                u1.username AS endorser_username,
                u1.full_name AS endorser_name,
                e.recipient_id,
                u2.username AS recipient_username,
                u2.full_name AS recipient_name,
                s.section_name,
                COUNT(*) AS endorsement_count,
                MIN(e.endorsed_on) AS first_endorsed_on,
                MAX(e.endorsed_on) AS last_endorsed_on
            FROM endorsements e
            JOIN users u1 ON u1.user_id = e.endorser_id
            JOIN users u2 ON u2.user_id = e.recipient_id
            JOIN section_gardens s ON s.section_id = e.section_id
            GROUP BY
                e.endorser_id, u1.username, u1.full_name,
                e.recipient_id, u2.username, u2.full_name,
                s.section_name
            HAVING COUNT(*) >= :min_cnt
            ORDER BY endorsement_count DESC
            """
        ),
        {"min_cnt": min_count},
    ).mappings().all()

    items = [
        {
            "endorser_id": str(r["endorser_id"]),
            "endorser_username": r["endorser_username"],
            "endorser_name": r["endorser_name"],
            "recipient_id": str(r["recipient_id"]),
            "recipient_username": r["recipient_username"],
            "recipient_name": r["recipient_name"],
            "section_name": r["section_name"],
            "endorsement_count": int(r["endorsement_count"]),
            "first_endorsed_on": r["first_endorsed_on"].isoformat(),
            "last_endorsed_on": r["last_endorsed_on"].isoformat(),
        }
        for r in rows
    ]
    return {"items": items, "total": len(items), "min_count_threshold": min_count}


# ==============================================================================
# 6. MONTHLY RANKING & PDF CERTIFICATE GENERATOR (FR-CERT-01..10 & Section 5.7)
# ==============================================================================
def _compute_monthly_section_ranking(
    db: Session,
    month_str: str,
    top_n: int,
    ranking_basis: str,
) -> list[dict[str, Any]]:
    """
    SRS Section 5.7 & FR-CERT-01..04:
    Computes monthly section ranking in Asia/Manila time with deterministic tie-breakers:
    1. Monthly score DESC (total_points or per_learner_points)
    2. Distinct participating learners DESC
    3. Verified logs count DESC
    4. Earlier timestamp of reaching final point total (last_credit_at ASC)
    5. section_id ASC
    Excludes sections with 0 points in the period.
    """
    rows = db.execute(
        text(
            """
            WITH log_events AS (
                SELECT
                    l.section_id,
                    l.user_id AS learner_id,
                    l.points_value:: INTEGER AS pts,
                    1 AS is_log,
                    l.reviewed_at AS credited_at
                FROM eco_logs l
                WHERE l.status = 'VERIFIED'
                  AND l.reviewed_at IS NOT NULL
                  AND TO_CHAR(l.reviewed_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM') = :month_str
            ),
            endorsement_events AS (
                SELECT
                    e.section_id,
                    e.recipient_id AS learner_id,
                    e.points_awarded::INTEGER AS pts,
                    0 AS is_log,
                    e.created_at AS credited_at
                FROM endorsements e
                WHERE TO_CHAR(e.created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM') = :month_str
            ),
            all_events AS (
                SELECT * FROM log_events
                UNION ALL
                SELECT * FROM endorsement_events
            ),
            agg AS (
                SELECT
                    section_id,
                    SUM(pts) AS month_points,
                    COUNT(DISTINCT CASE WHEN is_log = 1 THEN learner_id END) AS participating_learners,
                    SUM(is_log) AS verified_logs_count,
                    MAX(credited_at) AS last_credit_at
                FROM all_events
                GROUP BY section_id
                HAVING SUM(pts) > 0
            )
            SELECT
                s.section_id,
                s.section_name,
                s.grade_level,
                s.school_year,
                s.garden_stage,
                a.month_points,
                a.participating_learners,
                a.verified_logs_count,
                a.last_credit_at,
                GREATEST(
                    (SELECT COUNT(*) FROM users u WHERE u.section_id = s.section_id AND u.role = 'LEARNER' AND u.is_active = TRUE),
                    1
                ) AS active_learner_count
            FROM agg a
            JOIN section_gardens s ON s.section_id = a.section_id
            WHERE s.is_active = TRUE
            """
        ),
        {"month_str": month_str},
    ).mappings().all()

    scored: list[dict[str, Any]] = []
    for r in rows:
        m_pts = int(r["month_points"])
        l_cnt = int(r["active_learner_count"])
        per_learner = round(m_pts / l_cnt, 2)
        primary_score = per_learner if ranking_basis == "PER_LEARNER" else m_pts
        scored.append(
            {
                "section_id": int(r["section_id"]),
                "section_name": r["section_name"],
                "grade_level": int(r["grade_level"]),
                "school_year": r["school_year"],
                "garden_stage": str(r["garden_stage"]),
                "month_points": m_pts,
                "per_learner_points": per_learner,
                "primary_score": primary_score,
                "participating_learners": int(r["participating_learners"]),
                "verified_logs_count": int(r["verified_logs_count"]),
                "last_credit_at": r["last_credit_at"],
            }
        )

    scored.sort(
        key=lambda x: (
            -x["primary_score"],
            -x["participating_learners"],
            -x["verified_logs_count"],
            x["last_credit_at"],
            x["section_id"],
        )
    )

    winners = []
    for idx, item in enumerate(scored[:top_n], start=1):
        winners.append(
            {
                "placement": idx,
                "section_id": item["section_id"],
                "section_name": item["section_name"],
                "grade_level": item["grade_level"],
                "school_year": item["school_year"],
                "garden_stage": item["garden_stage"],
                "total_points": item["month_points"],
                "per_learner_points": item["per_learner_points"],
                "ranking_basis": ranking_basis,
                "participating_learners": item["participating_learners"],
                "verified_logs_count": item["verified_logs_count"],
                "last_credit_at": item["last_credit_at"].isoformat()
                if item["last_credit_at"]
                else None,
            }
        )
    return winners


@router.get("/certificates/ranking")
def preview_monthly_certificate_ranking(
    month: str = Query(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    top_n: Optional[int] = Query(default=None, ge=1, le=10),
    ranking_basis: Optional[str] = Query(
        default=None, pattern=r"^(TOTAL_POINTS|PER_LEARNER)$"
    ),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    if top_n is None:
        s_top = db.get(SystemSetting, "certificates_top_n")
        top_n = int(str(s_top.setting_value)) if s_top else 3
    if ranking_basis is None:
        s_basis = db.get(SystemSetting, "certificate_ranking_basis")
        ranking_basis = (
            str(s_basis.setting_value).strip('"') if s_basis else "TOTAL_POINTS"
        )

    winners = _compute_monthly_section_ranking(db, month, top_n, ranking_basis)
    return {
        "month": month,
        "top_n": top_n,
        "ranking_basis": ranking_basis,
        "winners": winners,
    }


@router.post("/certificates", status_code=status.HTTP_201_CREATED)
def generate_monthly_certificates(
    payload: CertificateGeneratePayload,
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    FR-CERT-01..10:
    Generates or reissues monthly A4 Landscape PDF certificates for the top N sections.
    Idempotent when reissue=False.
    """
    year_int, month_int = map(int, payload.month.split("-"))
    period_date = date(year_int, month_int, 1)
    period_label = f"{calendar.month_name[month_int]} {year_int}"

    top_n = payload.top_n
    if top_n is None:
        s_top = db.get(SystemSetting, "certificates_top_n")
        top_n = int(str(s_top.setting_value)) if s_top else 3

    ranking_basis = payload.ranking_basis
    if ranking_basis is None:
        s_basis = db.get(SystemSetting, "certificate_ranking_basis")
        ranking_basis = (
            str(s_basis.setting_value).strip('"') if s_basis else "TOTAL_POINTS"
        )

    winners = _compute_monthly_section_ranking(
        db, payload.month, top_n, ranking_basis
    )
    if not winners:
        raise ProblemException(
            status_code=422,
            code="NO_QUALIFYING_SECTIONS",
            detail=f"No sections earned > 0 verified points during {payload.month}.",
        )

    ym_compact = f"{year_int:04d}{month_int:02d}"
    generated_certs: list[dict[str, Any]] = []

    for w in winners:
        sec_id = w["section_id"]
        existing = db.scalars(
            select(Certificate).where(
                Certificate.section_id == sec_id,
                Certificate.period_month == period_date,
            )
        ).first()

        if existing and not payload.reissue:
            # FR-CERT-09: Idempotent return of existing certificate
            generated_certs.append(
                {
                    "certificate_id": existing.certificate_id,
                    "certificate_no": existing.certificate_no,
                    "section_id": existing.section_id,
                    "section_name": w["section_name"],
                    "placement": existing.placement,
                    "total_points": existing.total_points,
                    "ranking_basis": existing.ranking_basis,
                    "revision": existing.revision,
                    "period_month": existing.period_month.isoformat(),
                    "generated_at": existing.generated_at.isoformat(),
                    "reissued": False,
                }
            )
            continue

        new_revision = (existing.revision + 1) if existing else 1
        cert_no = f"GCE-{ym_compact}-S{sec_id}-P{w['placement']}-R{new_revision}"

        rel_path = generate_certificate_pdf(
            certificate_no=cert_no,
            section_name=w["section_name"],
            grade_level=w["grade_level"],
            school_year=w["school_year"],
            period_label=period_label,
            placement=w["placement"],
            total_points=w["total_points"],
            ranking_basis=ranking_basis,
            garden_stage=w["garden_stage"],
            participating_learners=w["participating_learners"],
            verified_logs_count=w["verified_logs_count"],
            revision=new_revision,
        )

        now = datetime.now(timezone.utc)
        if existing:
            existing.placement = w["placement"]
            existing.total_points = w["total_points"]
            existing.ranking_basis = ranking_basis
            existing.revision = new_revision
            existing.certificate_no = cert_no
            existing.file_path = str(rel_path)
            existing.generated_by = current_user.user_id
            existing.generated_at = now
            cert_obj = existing
            action_name = "CERTIFICATE_REISSUED"
        else:
            cert_obj = Certificate(
                section_id=sec_id,
                period_month=period_date,
                placement=w["placement"],
                total_points=w["total_points"],
                ranking_basis=ranking_basis,
                revision=new_revision,
                certificate_no=cert_no,
                file_path=str(rel_path),
                generated_by=current_user.user_id,
                generated_at=now,
            )
            db.add(cert_obj)
            db.flush()
            action_name = "CERTIFICATE_GENERATED"

        record_audit(
            db,
            action=action_name,
            actor_id=current_user.user_id,
            entity_type="certificates",
            entity_id=cert_obj.certificate_id,
            detail={
                "certificate_no": cert_no,
                "month": payload.month,
                "section_id": sec_id,
                "placement": w["placement"],
                "revision": new_revision,
            },
            request=request,
        )

        generated_certs.append(
            {
                "certificate_id": cert_obj.certificate_id,
                "certificate_no": cert_obj.certificate_no,
                "section_id": cert_obj.section_id,
                "section_name": w["section_name"],
                "placement": cert_obj.placement,
                "total_points": cert_obj.total_points,
                "ranking_basis": cert_obj.ranking_basis,
                "revision": cert_obj.revision,
                "period_month": cert_obj.period_month.isoformat(),
                "generated_at": cert_obj.generated_at.isoformat(),
                "reissued": existing is not None,
            }
        )

    db.commit()
    return {
        "month": payload.month,
        "certificates": generated_certs,
        "count": len(generated_certs),
    }


@router.get("/certificates/{certificate_id}/download")
def download_single_certificate(
    certificate_id: int,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    cert = db.get(Certificate, certificate_id)
    if not cert:
        raise ProblemException(
            status_code=404,
            code="CERTIFICATE_NOT_FOUND",
            detail=f"Certificate {certificate_id} does not exist.",
        )

    sec = db.get(SectionGarden, cert.section_id)
    sec_slug = (
        sec.section_name.replace(" ", "-") if sec else f"Section-{cert.section_id}"
    )
    ym_str = cert.period_month.strftime("%Y-%m")
    download_name = f"GCE-Certificate-{ym_str}-{sec_slug}-Place{cert.placement}.pdf"

    full_path = settings.STORAGE_DIR / cert.file_path
    if not full_path.exists():
        raise ProblemException(
            status_code=404,
            code="CERTIFICATE_FILE_MISSING",
            detail="Certificate PDF file is missing on disk.",
        )

    return FileResponse(
        path=str(full_path),
        media_type="application/pdf",
        filename=download_name,
    )


@router.get("/certificates/download")
def download_monthly_certificates_zip(
    month: str = Query(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    FR-CERT-08:
    Downloads all generated certificates for a given month as a .zip archive.
    """
    year_int, month_int = map(int, month.split("-"))
    period_date = date(year_int, month_int, 1)

    certs = db.execute(
        select(Certificate, SectionGarden.section_name)
        .join(SectionGarden, SectionGarden.section_id == Certificate.section_id)
        .where(Certificate.period_month == period_date)
        .order_by(Certificate.placement.asc())
    ).all()

    if not certs:
        raise ProblemException(
            status_code=404,
            code="NO_CERTIFICATES_FOR_MONTH",
            detail=f"No certificates have been generated for {month}.",
        )

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for cert_obj, sec_name in certs:
            full_path = settings.STORAGE_DIR / cert_obj.file_path
            if full_path.exists():
                sec_slug = sec_name.replace(" ", "-")
                arcname = f"GCE-Certificate-{month}-{sec_slug}-Place{cert_obj.placement}.pdf"
                zf.write(full_path, arcname=arcname)

    zip_buf.seek(0)
    return StreamingResponse(
        zip_buf,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="GCE-Certificates-{month}.zip"'
        },
    )