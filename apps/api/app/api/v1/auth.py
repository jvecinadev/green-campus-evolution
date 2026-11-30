from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import (
    create_access_token,
    get_current_user,
    get_password_hash,
    verify_password,
)
from app.models.models import EcoProfile, Section, User, UserRole
from app.schemas.schemas import Token, UserCreate, UserResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=Token)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> Token:
    """
    OAuth2 compatible token login.
    Use 'username' (LRN for learners, email for staff) and 'password'.
    """
    stmt = select(User).where(User.username == form_data.username)
    user = db.scalars(stmt).first()

    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user account",
        )

    access_token = create_access_token(subject=user.id, role=user.role)
    return Token(access_token=access_token, token_type="bearer")


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
) -> User:
    """
    Register a new user. If the user is a LEARNER, automatically initializes
    their row in `eco_profiles` so the PostgreSQL gamification trigger works.
    """
    # 1. Check if username already exists
    existing_user = db.scalars(
        select(User).where(User.username == user_in.username)
    ).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username is already registered.",
        )

    # 2. Learners and Officers must belong to a valid section
    if user_in.role in (UserRole.LEARNER, UserRole.OFFICER):
        if user_in.section_id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"section_id is required for role {user_in.role.value}.",
            )
        section = db.scalars(
            select(Section).where(Section.id == user_in.section_id)
        ).first()
        if not section:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Section with id {user_in.section_id} does not exist.",
            )

    # 3. Create the User
    new_user = User(
        username=user_in.username,
        password_hash=get_password_hash(user_in.password),
        full_name=user_in.full_name,
        role=user_in.role,
        section_id=user_in.section_id,
    )
    db.add(new_user)
    db.flush()  # Generates new_user.id before committing the transaction

    # 4. Initialize EcoProfile for Learners (Required by your triggers.sql!)
    if new_user.role == UserRole.LEARNER:
        eco_profile = EcoProfile(
            learner_id=new_user.id,
            eco_points=0,
            eco_rank="Eco_Seed",
        )
        db.add(eco_profile)

    db.commit()
    db.refresh(new_user)
    return new_user


@router.get("/me", response_model=UserResponse)
def read_current_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Fetch the currently authenticated user's profile."""
    return current_user