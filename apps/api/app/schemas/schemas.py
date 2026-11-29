from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.models import ActivityType, LogStatus, UserRole


# ==============================================================================
# AUTH & USER SCHEMAS
# ==============================================================================
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: str  # User ID stored as string per JWT RFC 7519 standard
    role: UserRole


class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=150, examples=["109876543210"])
    password: str = Field(..., min_length=6, max_length=100)
    full_name: str = Field(..., min_length=2, max_length=150, examples=["Juan Dela Cruz"])
    role: UserRole = UserRole.LEARNER
    section_id: Optional[int] = Field(default=None, examples=[1])


class UserResponse(BaseModel):
    id: int
    username: str
    full_name: str
    role: UserRole
    section_id: Optional[int]
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# ECO LOG SCHEMAS
# ==============================================================================
class EcoLogCreate(BaseModel):
    """Schema representation for creating an EcoLog."""
    activity_type: ActivityType
    description: Optional[str] = Field(default=None, max_length=280)


class EcoLogResponse(BaseModel):
    id: int
    learner_id: int
    section_id: int
    activity_type: ActivityType
    photo_path: str
    description: Optional[str]
    status: LogStatus
    points_earned: int
    is_verified: bool
    reviewed_by: Optional[int]
    reviewed_at: Optional[datetime]
    rejection_reason: Optional[str]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# OFFICER VERIFICATION SCHEMA
# ==============================================================================
class VerificationUpdate(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    reason: Optional[str] = Field(
        default=None,
        max_length=255,
        description="Required when action is REJECT",
    )

    @model_validator(mode="after")
    def validate_rejection_reason(self) -> "VerificationUpdate":
        if self.action == "REJECT" and (not self.reason or not self.reason.strip()):
            raise ValueError("A rejection reason is required when rejecting an eco log.")
        return self