import enum
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    CHAR,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


# ==============================================================================
# 5.3 ENUMERATED TYPES
# ==============================================================================
class UserRole(str, enum.Enum):
    LEARNER = "LEARNER"
    OFFICER = "OFFICER"
    ADMIN = "ADMIN"


class ActivityType(str, enum.Enum):
    Segregation = "Segregation"
    Recycling = "Recycling"
    Gardening = "Gardening"
    Clean_Up = "Clean_Up"


class LogStatus(str, enum.Enum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class EcoRank(str, enum.Enum):
    Eco_Seed = "Eco_Seed"
    Sprout = "Sprout"
    Forest_Guardian = "Forest_Guardian"


class GardenStage(str, enum.Enum):
    Barren_Plot = "Barren_Plot"
    Seedling_Bed = "Seedling_Bed"
    Blooming_Garden = "Blooming_Garden"
    Eco_Sanctuary = "Eco_Sanctuary"


ACTIVITY_POINTS_MAP: dict[ActivityType, int] = {
    ActivityType.Segregation: 5,
    ActivityType.Recycling: 10,
    ActivityType.Gardening: 15,
    ActivityType.Clean_Up: 20,
}

PRESET_REJECTION_REASONS: set[str] = {
    "Photo unclear",
    "Not an eco-activity",
    "Does not match the activity type",
    "Duplicate or reused photo",
    "Inappropriate content",
    "Other",
}


# ==============================================================================
# 5.4 TABLE DEFINITIONS
# ==============================================================================
class SectionGarden(Base):
    __tablename__ = "section_gardens"

    section_id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    section_name: Mapped[str] = mapped_column(String(80), nullable=False)
    grade_level: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    school_year: Mapped[str] = mapped_column(String(9), nullable=False)
    total_points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    garden_stage: Mapped[GardenStage] = mapped_column(
        Enum(GardenStage, name="garden_stage_t", create_type=False),
        nullable=False,
        default=GardenStage.Barren_Plot,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    learners: Mapped[list["User"]] = relationship("User", back_populates="section")


class OfficerSection(Base):
    __tablename__ = "officer_sections"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        primary_key=True,
    )
    section_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("section_gardens.section_id", ondelete="CASCADE"),
        primary_key=True,
    )


class User(Base):
    __tablename__ = "users"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    username: Mapped[str] = mapped_column(String(64), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role", create_type=False),
        nullable=False,
    )
    section_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("section_gardens.section_id", ondelete="RESTRICT"),
        nullable=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    failed_login_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0
    )
    locked_until: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_login_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    section: Mapped[Optional["SectionGarden"]] = relationship(
        "SectionGarden", back_populates="learners"
    )
    eco_profile: Mapped[Optional["EcoProfile"]] = relationship(
        "EcoProfile", back_populates="user", uselist=False
    )
    officer_assignments: Mapped[list["OfficerSection"]] = relationship(
        "OfficerSection", cascade="all, delete-orphan"
    )


class EcoProfile(Base):
    __tablename__ = "eco_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        primary_key=True,
    )
    total_points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    eco_rank: Mapped[EcoRank] = mapped_column(
        Enum(EcoRank, name="eco_rank_t", create_type=False),
        nullable=False,
        default=EcoRank.Eco_Seed,
    )
    verified_log_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    endorsements_received: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped["User"] = relationship("User", back_populates="eco_profile")


class EcoLog(Base):
    __tablename__ = "eco_logs"

    log_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="RESTRICT"),
        nullable=False,
    )
    section_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("section_gardens.section_id"),
        nullable=False,
    )
    activity_type: Mapped[ActivityType] = mapped_column(
        Enum(ActivityType, name="activity_type", create_type=False),
        nullable=False,
    )
    points_value: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    photo_path: Mapped[str] = mapped_column(String(255), nullable=False)
    photo_sha256: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    activity_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[LogStatus] = mapped_column(
        Enum(LogStatus, name="log_status", create_type=False),
        nullable=False,
        default=LogStatus.PENDING,
    )
    is_verified: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    ai_status: Mapped[str] = mapped_column(
        String(12), nullable=False, default="PENDING"
    )
    ai_confidence: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(4, 3), nullable=True
    )
    ai_labels: Mapped[Optional[dict[str, Any] | list[Any]]] = mapped_column(
        JSONB, nullable=True
    )
    ai_model: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    ai_evaluated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=True
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    rejection_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    author: Mapped["User"] = relationship("User", foreign_keys=[user_id])
    reviewer: Mapped[Optional["User"]] = relationship("User", foreign_keys=[reviewed_by])
    section: Mapped["SectionGarden"] = relationship("SectionGarden")


class Endorsement(Base):
    __tablename__ = "endorsements"

    endorsement_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    log_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("eco_logs.log_id", ondelete="RESTRICT"), nullable=False
    )
    endorser_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="RESTRICT"),
        nullable=False,
    )
    recipient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="RESTRICT"),
        nullable=False,
    )
    section_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("section_gardens.section_id"), nullable=False
    )
    points_awarded: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    endorsed_on: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Notification(Base):
    __tablename__ = "notifications"

    notification_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Certificate(Base):
    __tablename__ = "certificates"

    certificate_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    section_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("section_gardens.section_id"), nullable=False
    )
    period_month: Mapped[date] = mapped_column(Date, nullable=False)
    placement: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    total_points: Mapped[int] = mapped_column(Integer, nullable=False)
    ranking_basis: Mapped[str] = mapped_column(
        String(20), nullable=False, default="TOTAL_POINTS"
    )
    revision: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    certificate_no: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    file_path: Mapped[str] = mapped_column(String(255), nullable=False)
    generated_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=False
    )
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    audit_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    actor_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="SET NULL"),
        nullable=True,
    )
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    entity_type: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    entity_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    detail: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(INET, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    token_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class SystemSetting(Base):
    __tablename__ = "system_settings"

    setting_key: Mapped[str] = mapped_column(String(60), primary_key=True)
    setting_value: Mapped[Any] = mapped_column(JSONB, nullable=False)
    updated_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="SET NULL"),
        nullable=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )