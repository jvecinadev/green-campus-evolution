from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_learner, get_current_user
from app.models.models import (
    EcoLog,
    EcoProfile,
    Endorsement,
    Section,
    SectionGarden,
    User,
)
from app.schemas.schemas import (
    DashboardResponse,
    EcoProfileResponse,
    EndorsementResponse,
    LeaderboardResponse,
    LearnerLeaderboardEntry,
    SectionGardenBannerResponse,
    SectionLeaderboardEntry,
    UserResponse,
)

router = APIRouter(prefix="/gamification", tags=["Gamification & Leaderboard"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_my_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardResponse:
    """
    Returns the current user's profile, their individual EcoProfile (if Learner),
    and their assigned section's SectionGarden (for the Next.js GardenBanner component).
    """
    eco_profile_data: EcoProfileResponse | None = None
    section_garden_data: SectionGardenBannerResponse | None = None

    # 1. Fetch individual EcoProfile if exists
    profile = db.scalars(
        select(EcoProfile).where(EcoProfile.learner_id == current_user.id)
    ).first()
    if profile:
        eco_profile_data = EcoProfileResponse.model_validate(profile)

    # 2. Fetch Section + SectionGarden if user belongs to a section
    if current_user.section_id is not None:
        row = db.execute(
            select(Section, SectionGarden)
            .join(SectionGarden, Section.id == SectionGarden.section_id)
            .where(Section.id == current_user.section_id)
        ).first()
        if row:
            section_obj, garden_obj = row
            section_garden_data = SectionGardenBannerResponse(
                section_id=section_obj.id,
                section_name=section_obj.name,
                grade_level=section_obj.grade_level,
                total_section_points=garden_obj.total_section_points,
                garden_stage=garden_obj.garden_stage,
            )

    return DashboardResponse(
        user=UserResponse.model_validate(current_user),
        eco_profile=eco_profile_data,
        section_garden=section_garden_data,
    )


@router.get("/leaderboard", response_model=LeaderboardResponse)
def get_leaderboard(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> LeaderboardResponse:
    """
    Returns the school-wide Leaderboard:
    1. Top Sections ranked by `total_section_points` DESC.
    2. Top Learners ranked by `eco_points` DESC.
    """
    # 1. Query Top Section Gardens
    section_rows = db.execute(
        select(Section, SectionGarden)
        .join(SectionGarden, Section.id == SectionGarden.section_id)
        .order_by(SectionGarden.total_section_points.desc(), Section.id.asc())
        .limit(limit)
    ).all()

    top_sections = [
        SectionLeaderboardEntry(
            rank_position=idx + 1,
            section_id=sec.id,
            section_name=sec.name,
            grade_level=sec.grade_level,
            total_section_points=gar.total_section_points,
            garden_stage=gar.garden_stage,
        )
        for idx, (sec, gar) in enumerate(section_rows)
    ]

    # 2. Query Top Learners
    learner_rows = db.execute(
        select(User, EcoProfile, Section)
        .join(EcoProfile, User.id == EcoProfile.learner_id)
        .outerjoin(Section, User.section_id == Section.id)
        .where(User.is_active.is_(True))
        .order_by(EcoProfile.eco_points.desc(), User.id.asc())
        .limit(limit)
    ).all()

    top_learners = [
        LearnerLeaderboardEntry(
            rank_position=idx + 1,
            learner_id=usr.id,
            full_name=usr.full_name,
            section_name=sec.name if sec else None,
            eco_points=prof.eco_points,
            eco_rank=prof.eco_rank,
        )
        for idx, (usr, prof, sec) in enumerate(learner_rows)
    ]

    return LeaderboardResponse(
        top_sections=top_sections,
        top_learners=top_learners,
    )


@router.post(
    "/logs/{log_id}/endorse",
    response_model=EndorsementResponse,
    status_code=status.HTTP_201_CREATED,
)
def endorse_eco_log(
    log_id: int,
    db: Session = Depends(get_db),
    current_learner: User = Depends(get_current_learner),
) -> Endorsement:
    """
    Peer Validation: Allows a Learner to endorse a classmate's EcoLog.
    - Cannot endorse your own EcoLog.
    - Can only endorse a specific EcoLog once (enforced by DB UNIQUE constraint).
    """
    eco_log = db.scalars(select(EcoLog).where(EcoLog.id == log_id)).first()
    if not eco_log:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"EcoLog with id {log_id} not found.",
        )

    if eco_log.learner_id == current_learner.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot endorse your own eco log.",
        )

    existing = db.scalars(
        select(Endorsement).where(
            Endorsement.log_id == log_id,
            Endorsement.endorser_id == current_learner.id,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already endorsed this eco log.",
        )

    endorsement = Endorsement(
        log_id=log_id,
        endorser_id=current_learner.id,
    )
    db.add(endorsement)
    db.commit()
    db.refresh(endorsement)
    return endorsement