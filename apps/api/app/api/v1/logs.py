from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import MANILA_TZ, settings
from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import (
    create_signed_photo_params,
    get_current_learner,
    get_current_user,
    get_officer_section_ids,
    verify_signed_photo_params,
)
from app.models.models import (
    ACTIVITY_POINTS_MAP,
    ActivityType,
    EcoLog,
    Endorsement,
    LogStatus,
    SectionGarden,
    User,
    UserRole,
)
from app.schemas.schemas import (
    EcoLogResponse,
    PaginatedLogsResponse,
    SignedPhotoUrlResponse,
)
from app.services.ai_service import analyze_photo, classify_ai_band
from app.services.audit_service import get_setting
from app.services.storage_service import storage_service, validate_and_sanitize_photo

router = APIRouter(prefix="/logs", tags=["Learner Photo Logger"])


def serialize_eco_log(db: Session, log: EcoLog) -> EcoLogResponse:
    """Enrich EcoLog ORM row with AI band, duplicate flag, and endorsement count."""
    bands_cfg = get_setting(db, "ai_bands", {"high_min": 0.750, "review_min": 0.400})
    ai_band = classify_ai_band(
        log.ai_confidence,
        high_min=float(bands_cfg.get("high_min", 0.750)),
        review_min=float(bands_cfg.get("review_min", 0.400)),
    )

    # FR-LOG-08: Flag if another learner has a non-rejected log with the same SHA-256
    dup_count = db.scalar(
        select(func.count(EcoLog.log_id)).where(
            EcoLog.photo_sha256 == log.photo_sha256,
            EcoLog.user_id != log.user_id,
            EcoLog.status != LogStatus.REJECTED,
        )
    ) or 0

    endorsement_count = db.scalar(
        select(func.count(Endorsement.endorsement_id)).where(
            Endorsement.log_id == log.log_id
        )
    ) or 0

    now_utc = datetime.now(timezone.utc)
    is_overdue = (
        log.status == LogStatus.PENDING
        and (now_utc - log.created_at) > timedelta(days=3)
    )

    author = db.scalars(select(User).where(User.user_id == log.user_id)).first()
    section = db.scalars(
        select(SectionGarden).where(SectionGarden.section_id == log.section_id)
    ).first()

    return EcoLogResponse(
        log_id=log.log_id,
        user_id=log.user_id,
        learner_name=author.full_name if author else None,
        section_id=log.section_id,
        section_name=section.section_name if section else None,
        activity_type=log.activity_type,
        points_value=log.points_value,
        description=log.description,
        photo_path=log.photo_path,
        photo_sha256=log.photo_sha256,
        activity_date=log.activity_date,
        status=log.status,
        is_verified=log.is_verified,
        ai_status=log.ai_status,
        ai_confidence=log.ai_confidence,
        ai_band=ai_band,
        ai_labels=log.ai_labels,
        ai_model=log.ai_model,
        ai_evaluated_at=log.ai_evaluated_at,
        is_duplicate_photo=dup_count > 0,
        is_overdue=is_overdue,
        endorsement_count=endorsement_count,
        reviewed_by=log.reviewed_by,
        reviewed_at=log.reviewed_at,
        rejection_reason=log.rejection_reason,
        created_at=log.created_at,
    )


def _assert_log_scope(db: Session, log: EcoLog, caller: User) -> None:
    """Enforce Section 3.3 & Section 4 scope rules for viewing a log or its photo."""
    if caller.role == UserRole.ADMIN:
        return
    if caller.role == UserRole.OFFICER:
        allowed_sections = get_officer_section_ids(db, caller)
        if log.section_id not in allowed_sections:
            raise ProblemException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to logs outside your assigned sections.",
                code="FORBIDDEN",
            )
        return
    # Learner: can view own logs OR verified logs belonging to their own section
    if log.user_id == caller.user_id:
        return
    if log.section_id == caller.section_id and log.status == LogStatus.VERIFIED:
        return
    raise ProblemException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to view this eco-log.",
        code="FORBIDDEN",
    )


@router.post(
    "",
    response_model=EcoLogResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_eco_log(
    background_tasks: BackgroundTasks,
    activity_type: ActivityType = Form(...),
    activity_date: Optional[date] = Form(default=None),
    description: Optional[str] = Form(default=None, max_length=280),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_learner: User = Depends(get_current_learner),
) -> EcoLogResponse:
    """
    FR-LOG-01 to FR-LOG-11:
    Submit an eco-log with a photograph (multipart/form-data).
    """
    if current_learner.section_id is None:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Learner is not assigned to an active section.",
            code="MISSING_SECTION",
        )

    # 1. Validate activity_date in Asia/Manila timezone (FR-LOG-02)
    today_manila = datetime.now(MANILA_TZ).date()
    effective_date = activity_date or today_manila
    backdating_days = int(get_setting(db, "backdating_days", 7))

    if effective_date > today_manila:
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Activity date cannot be in the future.",
            code="FUTURE_ACTIVITY_DATE",
        )
    if effective_date < (today_manila - timedelta(days=backdating_days)):
        raise ProblemException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Activity date cannot be older than {backdating_days} days.",
            code="EXPIRED_ACTIVITY_DATE",
        )

    # 2. Enforce daily submission cap in Asia/Manila (FR-LOG-10)
    daily_limit = int(get_setting(db, "daily_submission_limit", 10))
    start_of_day_manila = datetime(
        today_manila.year, today_manila.month, today_manila.day, tzinfo=MANILA_TZ
    )
    end_of_day_manila = start_of_day_manila + timedelta(days=1)

    submitted_today = db.scalar(
        select(func.count(EcoLog.log_id)).where(
            EcoLog.user_id == current_learner.user_id,
            EcoLog.created_at >= start_of_day_manila,
            EcoLog.created_at < end_of_day_manila,
        )
    ) or 0

    if submitted_today >= daily_limit:
        raise ProblemException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily submission limit of {daily_limit} eco-logs reached.",
            code="DAILY_SUBMISSION_LIMIT_REACHED",
        )

    # 3. Validate, strip EXIF, downscale to <=1920px, and compute SHA-256 (FR-LOG-06, FR-LOG-07)
    raw_bytes = await photo.read()
    sanitized_bytes, ext, sha256_hex = validate_and_sanitize_photo(raw_bytes)

    # 4. Check duplicate SHA-256 for the same learner on non-rejected logs (FR-LOG-08)
    existing_same_user = db.scalars(
        select(EcoLog).where(
            EcoLog.user_id == current_learner.user_id,
            EcoLog.photo_sha256 == sha256_hex,
            EcoLog.status != LogStatus.REJECTED,
        )
    ).first()
    if existing_same_user:
        raise ProblemException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted an active or verified eco-log with this photograph.",
            code="DUPLICATE_PHOTOGRAPH",
        )

    # 5. Store sanitized photo in private storage outside public web root (FR-LOG-07)
    stored_filename = storage_service.store_photo(sanitized_bytes, ext)

    # 6. Persist log (trg_eco_logs_before_insert enforces section_id, points_value, status='PENDING')
    new_log = EcoLog(
        user_id=current_learner.user_id,
        section_id=current_learner.section_id,
        activity_type=activity_type,
        points_value=ACTIVITY_POINTS_MAP[activity_type],
        description=description,
        photo_path=stored_filename,
        photo_sha256=sha256_hex,
        activity_date=effective_date,
        status=LogStatus.PENDING,
        is_verified=0,
        ai_status="PENDING",
    )
    db.add(new_log)
    db.commit()
    db.refresh(new_log)

    # 7. Trigger asynchronous AI pre-screening (FR-LOG-11)
    background_tasks.add_task(analyze_photo, new_log.log_id, stored_filename)

    return serialize_eco_log(db, new_log)


@router.get("/mine", response_model=PaginatedLogsResponse)
@router.get("/me", response_model=PaginatedLogsResponse, include_in_schema=False)
def list_my_logs(
    status_filter: Optional[LogStatus] = Query(default=None, alias="status"),
    activity_type: Optional[ActivityType] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_learner: User = Depends(get_current_learner),
) -> PaginatedLogsResponse:
    """FR-LOG-12 & Appendix A: GET /api/v1/logs/mine with filters and pagination."""
    base_stmt = select(EcoLog).where(EcoLog.user_id == current_learner.user_id)

    if status_filter is not None:
        base_stmt = base_stmt.where(EcoLog.status == status_filter)
    if activity_type is not None:
        base_stmt = base_stmt.where(EcoLog.activity_type == activity_type)
    if date_from is not None:
        base_stmt = base_stmt.where(EcoLog.activity_date >= date_from)
    if date_to is not None:
        base_stmt = base_stmt.where(EcoLog.activity_date <= date_to)

    total = db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0
    rows = db.scalars(
        base_stmt.order_by(EcoLog.created_at.desc()).limit(limit).offset(offset)
    ).all()

    return PaginatedLogsResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=[serialize_eco_log(db, r) for r in rows],
    )


@router.get("/{log_id}", response_model=EcoLogResponse)
def get_log_detail(
    log_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> EcoLogResponse:
    """Appendix A: GET /api/v1/logs/{id} - Log detail within caller's scope."""
    log = db.scalars(select(EcoLog).where(EcoLog.log_id == log_id)).first()
    if not log:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Eco-log {log_id} not found.",
            code="NOT_FOUND",
        )
    _assert_log_scope(db, log, current_user)
    return serialize_eco_log(db, log)


@router.get("/{log_id}/photo", response_model=SignedPhotoUrlResponse)
def get_log_photo_signed_url(
    log_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SignedPhotoUrlResponse:
    """
    Appendix A & FR-VER-03: GET /api/v1/logs/{id}/photo
    Returns a short-lived, HMAC-signed URL for the photograph within caller's scope.
    """
    log = db.scalars(select(EcoLog).where(EcoLog.log_id == log_id)).first()
    if not log:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Eco-log {log_id} not found.",
            code="NOT_FOUND",
        )
    _assert_log_scope(db, log, current_user)

    expires, sig = create_signed_photo_params(log.log_id)
    expires_at = datetime.fromtimestamp(expires, tz=timezone.utc)
    url = f"{settings.API_V1_STR}/logs/{log.log_id}/photo/file?expires={expires}&sig={sig}"
    return SignedPhotoUrlResponse(log_id=log.log_id, url=url, expires_at=expires_at)


@router.get("/{log_id}/photo/file", include_in_schema=False)
def download_signed_photo_file(
    log_id: int,
    expires: int = Query(...),
    sig: str = Query(...),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Serves the private photograph file when a valid signed URL is requested."""
    if not verify_signed_photo_params(log_id, expires, sig):
        raise ProblemException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Signed photograph URL is invalid or has expired.",
            code="INVALID_SIGNED_URL",
        )
    log = db.scalars(select(EcoLog).where(EcoLog.log_id == log_id)).first()
    if not log:
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Eco-log not found.",
            code="NOT_FOUND",
        )
    disk_path = storage_service.get_photo_path(log.photo_path)
    if not disk_path.exists():
        raise ProblemException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Photograph file not found on storage volume.",
            code="FILE_NOT_FOUND",
        )
    media_type = "image/png" if disk_path.suffix.lower() == ".png" else "image/jpeg"
    return FileResponse(path=disk_path, media_type=media_type)