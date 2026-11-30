import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.models import (
    PRESET_REJECTION_REASONS,
    ActivityType,
    EcoRank,
    GardenStage,
    LogStatus,
    UserRole,
)


# ==============================================================================
# AUTHENTICATION & USER SCHEMAS (Section 4.1)
# ==============================================================================
class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 900  # 15 minutes in seconds (FR-AUTH-04)
    must_change_password: bool = False
    role: UserRole


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class MeResponse(BaseModel):
    user_id: uuid.UUID
    username: str
    full_name: str
    role: UserRole
    section_id: Optional[int] = None
    section_name: Optional[str] = None
    assigned_section_ids: list[int] = Field(default_factory=list)
    is_active: bool
    must_change_password: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# ECO LOG & VERIFICATION SCHEMAS (Sections 4.2 & 4.3)
# ==============================================================================
class EcoLogResponse(BaseModel):
    log_id: int
    user_id: uuid.UUID
    learner_name: Optional[str] = None
    section_id: int
    section_name: Optional[str] = None
    activity_type: ActivityType
    points_value: int
    description: Optional[str] = None
    photo_path: str
    photo_sha256: str
    activity_date: date
    status: LogStatus
    is_verified: int
    ai_status: str
    ai_confidence: Optional[Decimal] = None
    ai_band: Optional[str] = None
    ai_labels: Optional[Any] = None
    ai_model: Optional[str] = None
    ai_evaluated_at: Optional[datetime] = None
    is_duplicate_photo: bool = False
    is_overdue: bool = False
    endorsement_count: int = 0
    reviewed_by: Optional[uuid.UUID] = None
    reviewed_at: Optional[datetime] = None
    rejection_reason: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedLogsResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[EcoLogResponse]


class SignedPhotoUrlResponse(BaseModel):
    log_id: int
    url: str
    expires_at: datetime


class RejectLogRequest(BaseModel):
    reason: str = Field(
        ...,
        description="Preset reason from FR-VER-06",
    )
    note: Optional[str] = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def validate_reason(self) -> "RejectLogRequest":
        if self.reason not in PRESET_REJECTION_REASONS:
            allowed = ", ".join(sorted(PRESET_REJECTION_REASONS))
            raise ValueError(f"Reason must be one of the preset values: {allowed}")
        if self.reason == "Other" and (not self.note or not self.note.strip()):
            raise ValueError("A note is required when selecting 'Other' as the reason.")
        return self


class VerificationUpdate(BaseModel):
    """Legacy/unified PATCH schema compatibility."""
    action: Literal["APPROVE", "REJECT"]
    reason: Optional[str] = Field(default=None, max_length=255)


class BulkApproveRequest(BaseModel):
    log_ids: list[int] = Field(..., min_length=1, max_length=100)
    confirm: bool = True


class BulkApproveItemResult(BaseModel):
    log_id: int
    status: Literal["APPROVED", "SKIPPED", "ERROR"]
    detail: str


class BulkApproveResponse(BaseModel):
    approved_count: int
    failed_count: int
    results: list[BulkApproveItemResult]


# ==============================================================================
# ENDORSEMENT & GAMIFICATION SCHEMAS (Sections 4.4 & 4.5)
# ==============================================================================
class EndorsementResponse(BaseModel):
    endorsement_id: int
    log_id: int
    endorser_id: uuid.UUID
    recipient_id: uuid.UUID
    section_id: int
    points_awarded: int
    endorsed_on: date
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EndorsementAllowanceResponse(BaseModel):
    daily_limit: int = 5
    used_today: int
    remaining_today: int
    display_text: str


class FeedLogItem(BaseModel):
    log_id: int
    author_id: uuid.UUID
    author_name: str
    section_id: int
    activity_type: ActivityType
    points_value: int
    description: Optional[str] = None
    activity_date: date
    reviewed_at: Optional[datetime] = None
    endorsement_count: int
    endorsed_by_me: bool


class PaginatedFeedResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[FeedLogItem]


class ProfileMeResponse(BaseModel):
    user_id: uuid.UUID
    full_name: str
    section_id: Optional[int] = None
    total_points: int
    eco_rank: EcoRank
    next_rank: Optional[EcoRank] = None
    points_to_next_rank: int
    progress_percent: float
    verified_log_count: int
    endorsements_received: int


class SectionGardenProgressResponse(BaseModel):
    section_id: int
    section_name: str
    grade_level: int
    school_year: str
    total_points: int
    garden_stage: GardenStage
    next_stage: Optional[GardenStage] = None
    points_to_next_stage: int
    progress_percent: float


class SectionLeaderboardItem(BaseModel):
    position: int
    user_id: uuid.UUID
    full_name: str
    total_points: int
    eco_rank: EcoRank


class SectionLeaderboardResponse(BaseModel):
    section_id: int
    section_name: str
    top_learners: list[SectionLeaderboardItem]
    caller_position: Optional[int] = None
    caller_points: Optional[int] = None


class SectionStandingItem(BaseModel):
    position: int
    section_id: int
    section_name: str
    grade_level: int
    school_year: str
    total_points: int
    garden_stage: GardenStage


class PaginatedStandingsResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[SectionStandingItem]


# ==============================================================================
# NOTIFICATIONS SCHEMAS (Section 4.7)
# ==============================================================================
class NotificationItem(BaseModel):
    notification_id: int
    type: str
    payload: dict[str, Any]
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedNotificationsResponse(BaseModel):
    total: int
    unread_count: int
    limit: int
    offset: int
    items: list[NotificationItem]


# ==============================================================================
# ADMIN & CERTIFICATES SCHEMAS (Section 4.6)
# ==============================================================================
class SectionCreateRequest(BaseModel):
    section_name: str = Field(..., min_length=2, max_length=80)
    grade_level: int = Field(..., ge=7, le=12)
    school_year: str = Field(default="2025-2026", pattern=r"^[0-9]{4}-[0-9]{4}$")


class SectionUpdateRequest(BaseModel):
    section_name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    grade_level: Optional[int] = Field(default=None, ge=7, le=12)
    is_active: Optional[bool] = None


class AdminUserCreateRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=120)
    role: UserRole
    section_id: Optional[int] = None
    temporary_password: str = Field(default="WelcomeGCE2025!", min_length=8)


class AdminUserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    section_id: Optional[int] = None
    is_active: Optional[bool] = None
    reset_temporary_password: Optional[str] = Field(default=None, min_length=8)


class OfficerSectionsAssignRequest(BaseModel):
    section_ids: list[int]


class SystemSettingsPayload(BaseModel):
    ai_bands: Optional[dict[str, float]] = None
    daily_submission_limit: Optional[int] = Field(default=None, ge=1, le=100)
    backdating_days: Optional[int] = Field(default=None, ge=0, le=30)
    certificates_top_n: Optional[int] = Field(default=None, ge=1, le=10)


class CertificateGenerateRequest(BaseModel):
    month: str = Field(..., pattern=r"^[0-9]{4}-[0-9]{2}$", examples=["2026-04"])
    ranking_basis: Literal["TOTAL_POINTS", "PER_LEARNER"] = "TOTAL_POINTS"
    reissue: bool = False