import uuid
from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_learner
from app.models.models import (
    ACTIVITY_POINTS_MAP,
    ActivityType,
    EcoLog,
    LogStatus,
    User,
)
from app.schemas.schemas import EcoLogResponse
from app.services.ai_service import analyze_photo

router = APIRouter(prefix="/logs", tags=["Learner Eco Logs"])

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE_BYTES = settings.MAX_FILE_SIZE_MB * 1024 * 1024  # 5 MB


@router.post(
    "",
    response_model=EcoLogResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_eco_log(
    background_tasks: BackgroundTasks,
    activity_type: ActivityType = Form(..., description="Segregation, Recycling, Gardening, or Clean_Up"),
    description: Optional[str] = Form(default=None, max_length=280),
    photo: UploadFile = File(..., description="JPG or PNG photo (Max 5MB)"),
    db: Session = Depends(get_db),
    current_learner: User = Depends(get_current_learner),
) -> EcoLog:
    """
    Submit a new EcoLog (Learner only).
    - Validates JPG/PNG format and max 5MB file size.
    - Saves image to `/uploads`.
    - Sets points automatically based on `activity_type`.
    - Triggers async AI photo analysis in the background.
    """
    if current_learner.section_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Learner must be assigned to a section to submit eco logs.",
        )

    # 1. Validate MIME type and file extension
    file_ext = Path(photo.filename or "").suffix.lower()
    if (
        photo.content_type not in ALLOWED_CONTENT_TYPES
        or file_ext not in ALLOWED_EXTENSIONS
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file type. Only JPG and PNG images are allowed.",
        )

    # 2. Read file bytes and enforce max 5MB limit
    file_bytes = await photo.read()
    if len(file_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds the {settings.MAX_FILE_SIZE_MB}MB limit.",
        )

    # 3. Generate a unique filename to prevent path traversal & overwrites
    unique_filename = f"{uuid.uuid4().hex}{file_ext}"
    disk_file_path = settings.UPLOAD_DIR / unique_filename
    disk_file_path.write_bytes(file_bytes)

    # Store clean web path matching seed.sql convention ('/uploads/filename.jpg')
    db_photo_path = f"/uploads/{unique_filename}"

    # 4. Look up points based on activity_type (Matches DB valid_points CHECK constraint)
    points_earned = ACTIVITY_POINTS_MAP[activity_type]

    # 5. Insert EcoLog into PostgreSQL with PENDING status
    new_log = EcoLog(
        learner_id=current_learner.id,
        section_id=current_learner.section_id,
        activity_type=activity_type,
        photo_path=db_photo_path,
        description=description,
        status=LogStatus.PENDING,
        points_earned=points_earned,
        is_verified=False,
    )
    db.add(new_log)
    db.commit()
    db.refresh(new_log)

    # 6. Trigger non-blocking AI analysis task
    background_tasks.add_task(analyze_photo, str(disk_file_path))

    return new_log


@router.get("/me", response_model=list[EcoLogResponse])
def get_my_eco_logs(
    db: Session = Depends(get_db),
    current_learner: User = Depends(get_current_learner),
) -> list[EcoLog]:
    """Fetch all eco logs submitted by the currently logged-in learner."""
    stmt = (
        select(EcoLog)
        .where(EcoLog.learner_id == current_learner.id)
        .order_by(EcoLog.created_at.desc())
    )
    return list(db.scalars(stmt).all())