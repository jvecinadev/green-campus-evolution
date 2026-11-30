from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import MANILA_TZ
from app.core.database import get_db
from app.core.exceptions import ProblemException
from app.core.security import get_current_user, require_roles
from app.models.models import (
    EcoLog,
    EcoProfile,
    EcoRank,
    Endorsement,
    GardenStage,
    LogStatus,
    Notification,
    OfficerSection,
    SectionGarden,
    SystemSetting,
    User,
    UserRole,
)

router = APIRouter(tags=["Endorsements & Gamification"])


def _check_section_read_access(db: Session, user: User, section_id: int) -> None:
    if user.role == UserRole.ADMIN:
        return
    if user.role == UserRole.LEARNER:
        if user.section_id != section_id:
            raise ProblemException(
                status_code=403,
                code="FORBIDDEN_SECTION",
                title="Forbidden Section",
                detail="Learners may only view their own section's data.",
            )
        return
    if user.role == UserRole.OFFICER:
        assigned = db.execute(
            select(OfficerSection.section_id).where(
                OfficerSection.officer_id == user.user_id,
                OfficerSection.section_id == section_id,
            )
        ).scalar_one_or_none()
        if assigned is None:
            raise ProblemException(
                status_code=403,
                code="FORBIDDEN_SECTION",
                title="Forbidden Section",
                detail="Officers may only view data for their assigned sections.",
            )


def _get_endorsement_allowance(db: Session, user_id) -> dict:
    setting = db.get(SystemSetting, "daily_endorsement_limit")
    daily_limit = int(setting.setting_value) if setting else 5

    used_today = db.execute(
        text(
            """
            SELECT COUNT(*) FROM endorsements
            WHERE endorser_id = :uid
              AND (created_at AT TIME ZONE 'Asia/Manila')::DATE = (NOW() AT TIME ZONE 'Asia/Manila')::DATE
            """
        ),
        {"uid": user_id},
    ).scalar_one()

    remaining = max(0, daily_limit - int(used_today))
    return {
        "used_today": int(used_today),
        "daily_limit": daily_limit,
        "remaining_today": remaining,
        "display_text": f"{remaining} of {daily_limit} endorsements left today",
    }


@router.get("/sections/me/feed")
def get_my_section_feed(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(require_roles(UserRole.LEARNER)),
    db: Session = Depends(get_db),
):
    """
    FR-END-01:
    Displays a feed of VERIFIED eco-logs from the Learner's own section,
    excluding the Learner's own logs, ordered by most recently verified.
    """
    if current_user.section_id is None:
        raise ProblemException(
            status_code=403,
            code="NO_SECTION_ASSIGNED",
            title="No Section Assigned",
            detail="Learner is not assigned to a section.",
        )

    base_stmt = (
        select(EcoLog, User.full_name, User.username)
        .join(User, User.user_id == EcoLog.user_id)
        .where(
            EcoLog.section_id == current_user.section_id,
            EcoLog.status == LogStatus.VERIFIED,
            EcoLog.user_id != current_user.user_id,
        )
    )
    total = db.execute(
        select(func.count()).select_from(base_stmt.subquery())
    ).scalar_one()

    rows = db.execute(
        base_stmt.order_by(EcoLog.reviewed_at.desc(), EcoLog.log_id.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    items = []
    for log_obj, full_name, username in rows:
        endorse_count = db.execute(
            select(func.count(Endorsement.endorsement_id)).where(
                Endorsement.log_id == log_obj.log_id
            )
        ).scalar_one()
        endorsed_by_me = (
            db.execute(
                select(Endorsement.endorsement_id).where(
                    Endorsement.log_id == log_obj.log_id,
                    Endorsement.endorser_id == current_user.user_id,
                )
            ).scalar_one_or_none()
            is not None
        )
        items.append(
            {
                "log_id": log_obj.log_id,
                "author_id": str(log_obj.user_id),
                "author_name": full_name,
                "author_username": username,
                "section_id": log_obj.section_id,
                "activity_type": log_obj.activity_type.value,
                "points_value": log_obj.points_value,
                "description": log_obj.description,
                "photo_url": f"/api/v1/logs/{log_obj.log_id}/photo",
                "activity_date": log_obj.activity_date.isoformat(),
                "reviewed_at": log_obj.reviewed_at.isoformat()
                if log_obj.reviewed_at
                else None,
                "endorsement_count": endorse_count,
                "endorsed_by_me": endorsed_by_me,
            }
        )

    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.get("/endorsements/allowance")
def get_my_endorsement_allowance(
    current_user: User = Depends(require_roles(UserRole.LEARNER)),
    db: Session = Depends(get_db),
):
    """
    FR-END-07:
    Returns the Learner's remaining daily endorsement allowance in Asia/Manila.
    """
    return _get_endorsement_allowance(db, current_user.user_id)


@router.post("/logs/{log_id}/endorsements", status_code=status.HTTP_201_CREATED)
def endorse_log(
    log_id: int,
    current_user: User = Depends(require_roles(UserRole.LEARNER)),
    db: Session = Depends(get_db),
):
    """
    FR-END-02..06, FR-NOT-01:
    - Endorses a verified log from the Learner's own section.
    - Database triggers enforce verified status, same section, no self-endorsement,
      once-per-log uniqueness, and the 5/day Asia/Manila cap via advisory lock,
      and automatically credit +1 point to the log author and section garden.
    """
    log_obj = db.get(EcoLog, log_id)
    if not log_obj:
        raise ProblemException(
            status_code=404,
            code="LOG_NOT_FOUND",
            title="Log Not Found",
            detail=f"Eco-log {log_id} does not exist.",
        )

    endorsement = Endorsement(
        log_id=log_id,
        endorser_id=current_user.user_id,
        points_value=1,
    )
    db.add(endorsement)
    db.flush()

    db.add(
        Notification(
            user_id=log_obj.user_id,
            type="ENDORSEMENT_RECEIVED",
            title="New Peer Endorsement!",
            body=f"{current_user.full_name} endorsed your {log_obj.activity_type.value} log (+1 pt).",
            ref_log_id=log_obj.log_id,
        )
    )
    db.commit()
    db.refresh(endorsement)

    allowance = _get_endorsement_allowance(db, current_user.user_id)
    return {
        "endorsement_id": endorsement.endorsement_id,
        "log_id": endorsement.log_id,
        "endorser_id": str(endorsement.endorser_id),
        "points_value": endorsement.points_value,
        "created_at": endorsement.created_at.isoformat(),
        "allowance": allowance,
    }


@router.get("/profiles/me")
def get_my_eco_profile(
    current_user: User = Depends(require_roles(UserRole.LEARNER)),
    db: Session = Depends(get_db),
):
    """
    FR-GAM-01..04:
    Returns the Learner's total points, current Eco-Rank, next rank threshold,
    points remaining, and progress percentage.
    """
    profile = db.execute(
        select(EcoProfile).where(EcoProfile.user_id == current_user.user_id)
    ).scalar_one_or_none()

    if not profile:
        total_pts = 0
        current_rank = EcoRank.Eco_Seed.value
    else:
        total_pts = profile.total_points
        current_rank = profile.current_rank.value

    if total_pts < 50:
        next_rank: Optional[str] = EcoRank.Sprout.value
        next_threshold: Optional[int] = 50
        points_remaining = 50 - total_pts
        progress_pct = round((total_pts / 50.0) * 100.0, 1)
    elif total_pts < 150:
        next_rank = EcoRank.Forest_Guardian.value
        next_threshold = 150
        points_remaining = 150 - total_pts
        progress_pct = round(((total_pts - 50) / 100.0) * 100.0, 1)
    else:
        next_rank = None
        next_threshold = None
        points_remaining = 0
        progress_pct = 100.0

    return {
        "user_id": str(current_user.user_id),
        "full_name": current_user.full_name,
        "section_id": current_user.section_id,
        "total_points": total_pts,
        "current_rank": current_rank,
        "next_rank": next_rank,
        "next_threshold": next_threshold,
        "points_to_next_rank": points_remaining,
        "progress_percent": progress_pct,
    }


@router.get("/sections/{section_id}/garden")
def get_section_garden(
    section_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    FR-GAM-05..08:
    Returns the section's Virtual Garden stage, total points, next stage,
    points remaining, and progress percentage.
    """
    _check_section_read_access(db, current_user, section_id)

    garden = db.get(SectionGarden, section_id)
    if not garden:
        raise ProblemException(
            status_code=404,
            code="SECTION_NOT_FOUND",
            title="Section Not Found",
            detail=f"Section {section_id} does not exist.",
        )

    pts = garden.total_points
    stage = garden.garden_stage.value

    if pts < 500:
        next_stage: Optional[str] = GardenStage.Seedling_Bed.value
        next_threshold: Optional[int] = 500
        points_remaining = 500 - pts
        progress_pct = round((pts / 500.0) * 100.0, 1)
    elif pts < 1500:
        next_stage = GardenStage.Blooming_Garden.value
        next_threshold = 1500
        points_remaining = 1500 - pts
        progress_pct = round(((pts - 500) / 1000.0) * 100.0, 1)
    elif pts < 3000:
        next_stage = GardenStage.Eco_Sanctuary.value
        next_threshold = 3000
        points_remaining = 3000 - pts
        progress_pct = round(((pts - 1500) / 1500.0) * 100.0, 1)
    else:
        next_stage = None
        next_threshold = None
        points_remaining = 0
        progress_pct = 100.0

    return {
        "section_id": garden.section_id,
        "section_name": garden.section_name,
        "grade_level": garden.grade_level,
        "school_year": garden.school_year,
        "total_points": pts,
        "garden_stage": stage,
        "next_stage": next_stage,
        "next_threshold": next_threshold,
        "points_to_next_stage": points_remaining,
        "progress_percent": progress_pct,
    }


@router.get("/sections/{section_id}/leaderboard")
def get_section_leaderboard(
    section_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    FR-GAM-09:
    Displays the top 10 Learners in the section by total points and the
    requesting Learner's own position.
    """
    _check_section_read_access(db, current_user, section_id)

    garden = db.get(SectionGarden, section_id)
    if not garden:
        raise ProblemException(
            status_code=404,
            code="SECTION_NOT_FOUND",
            title="Section Not Found",
            detail=f"Section {section_id} does not exist.",
        )

    rows = db.execute(
        select(
            User.user_id,
            User.full_name,
            User.username,
            EcoProfile.total_points,
            EcoProfile.current_rank,
        )
        .join(EcoProfile, EcoProfile.user_id == User.user_id)
        .where(
            User.section_id == section_id,
            User.role == UserRole.LEARNER,
            User.is_active.is_(True),
        )
        .order_by(EcoProfile.total_points.desc(), User.full_name.asc())
    ).all()

    top_10 = []
    my_position = None

    for idx, (uid, full_name, username, total_pts, cur_rank) in enumerate(rows, start=1):
        entry = {
            "rank": idx,
            "user_id": str(uid),
            "full_name": full_name,
            "username": username,
            "total_points": total_pts,
            "current_rank": cur_rank.value,
        }
        if idx <= 10:
            top_10.append(entry)
        if uid == current_user.user_id:
            my_position = entry

    return {
        "section_id": section_id,
        "section_name": garden.section_name,
        "top_10": top_10,
        "my_position": my_position,
        "total_learners": len(rows),
    }


@router.get("/sections/standings")
def get_school_wide_section_standings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    FR-GAM-10:
    Displays a school-wide section standings board showing only section name,
    grade level, school year, Garden Stage, and total points (no Learner names).
    """
    sections = db.execute(
        select(SectionGarden)
        .where(SectionGarden.is_archived.is_(False))
        .order_by(SectionGarden.total_points.desc(), SectionGarden.section_name.asc())
    ).scalars().all()

    items = [
        {
            "rank": idx,
            "section_id": sec.section_id,
            "section_name": sec.section_name,
            "grade_level": sec.grade_level,
            "school_year": sec.school_year,
            "total_points": sec.total_points,
            "garden_stage": sec.garden_stage.value,
        }
        for idx, sec in enumerate(sections, start=1)
    ]

    return {"items": items, "total": len(items)}