import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


# ==============================================================================
# PYTHON ENUMS (Mapped 1-to-1 with PostgreSQL CREATE TYPE ... AS ENUM)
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


# Activity Points Lookup (Matches your PostgreSQL valid_points CHECK constraint)
ACTIVITY_POINTS_MAP: dict[ActivityType, int] = {
    ActivityType.Segregation: 5,
    ActivityType.Recycling: 10,
    ActivityType.Gardening: 15,
    ActivityType.Clean_Up: 20,
}


# ==============================================================================
# ORM MODELS
# ==============================================================================
class Section(Base):
    __tablename__ = "sections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    grade_level: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # Relationships
    users: Mapped[list["User"]] = relationship("User", back_populates="section")
    garden: Mapped[Optional["SectionGarden"]] = relationship(
        "SectionGarden", back_populates="section", uselist=False
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role", create_type=False),
        nullable=False,
        default=UserRole.LEARNER,
    )
    section_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("sections.id", ondelete="SET NULL"), nullable=True, index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # Relationships
    section: Mapped[Optional["Section"]] = relationship("Section", back_populates="users")
    eco_profile: Mapped[Optional["EcoProfile"]] = relationship(
        "EcoProfile", back_populates="learner", uselist=False
    )
    submitted_logs: Mapped[list["EcoLog"]] = relationship(
        "EcoLog",
        foreign_keys="[EcoLog.learner_id]",
        back_populates="learner",
    )
    reviewed_logs: Mapped[list["EcoLog"]] = relationship(
        "EcoLog",
        foreign_keys="[EcoLog.reviewed_by]",
        back_populates="reviewer",
    )


class EcoLog(Base):
    __tablename__ = "eco_logs"
    __table_args__ = (
        CheckConstraint(
            "(activity_type = 'Segregation' AND points_earned = 5) OR "
            "(activity_type = 'Recycling' AND points_earned = 10) OR "
            "(activity_type = 'Gardening' AND points_earned = 15) OR "
            "(activity_type = 'Clean_Up' AND points_earned = 20)",
            name="valid_points",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    learner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    section_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("sections.id", ondelete="CASCADE"), nullable=False, index=True
    )
    activity_type: Mapped[ActivityType] = mapped_column(
        Enum(ActivityType, name="activity_type", create_type=False),
        nullable=False,
    )
    photo_path: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    status: Mapped[LogStatus] = mapped_column(
        Enum(LogStatus, name="log_status", create_type=False),
        default=LogStatus.PENDING,
        index=True,
    )
    points_earned: Mapped[int] = mapped_column(Integer, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    reviewed_by: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    rejection_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # Relationships (Explicit foreign_keys prevents AmbiguousForeignKeysError!)
    learner: Mapped["User"] = relationship(
        "User", foreign_keys=[learner_id], back_populates="submitted_logs"
    )
    reviewer: Mapped[Optional["User"]] = relationship(
        "User", foreign_keys=[reviewed_by], back_populates="reviewed_logs"
    )
    endorsements: Mapped[list["Endorsement"]] = relationship(
        "Endorsement", back_populates="log", cascade="all, delete-orphan"
    )


class EcoProfile(Base):
    __tablename__ = "eco_profiles"

    learner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    eco_points: Mapped[int] = mapped_column(Integer, default=0)
    eco_rank: Mapped[str] = mapped_column(String(50), default="Eco_Seed")

    learner: Mapped["User"] = relationship("User", back_populates="eco_profile")


class SectionGarden(Base):
    __tablename__ = "section_gardens"

    section_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("sections.id", ondelete="CASCADE"), primary_key=True
    )
    total_section_points: Mapped[int] = mapped_column(Integer, default=0)
    garden_stage: Mapped[str] = mapped_column(String(50), default="Barren_Plot")

    section: Mapped["Section"] = relationship("Section", back_populates="garden")


class Endorsement(Base):
    __tablename__ = "endorsements"
    __table_args__ = (
        UniqueConstraint("log_id", "endorser_id", name="endorsements_log_id_endorser_id_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    log_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("eco_logs.id", ondelete="CASCADE"), nullable=False
    )
    endorser_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    log: Mapped["EcoLog"] = relationship("EcoLog", back_populates="endorsements")