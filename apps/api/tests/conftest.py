from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.models import (
    EcoProfile,
    Section,
    SectionGarden,
    User,
    UserRole,
)


@pytest.fixture(autouse=True)
def temp_upload_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Redirect file uploads to a temporary directory during tests."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", tmp_path)
    return tmp_path


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """
    Creates a real PostgreSQL session wrapped in a savepoint transaction.
    Rolls back all changes after each test so the database stays 100% clean.
    """
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """FastAPI TestClient that overrides get_db with the rollback test session."""
    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def test_section(db_session: Session) -> Section:
    """Create an isolated Section + SectionGarden for testing."""
    section = Section(name="Grade 10 - Luna (Test)", grade_level=10)
    db_session.add(section)
    db_session.flush()

    garden = SectionGarden(
        section_id=section.id,
        total_section_points=0,
        garden_stage="Barren_Plot",
    )
    db_session.add(garden)
    db_session.commit()
    return section


@pytest.fixture()
def test_learner(db_session: Session, test_section: Section) -> User:
    """Create an isolated Learner + EcoProfile for testing."""
    learner = User(
        username="99999999999",
        password_hash=get_password_hash("password123"),
        full_name="Test Learner",
        role=UserRole.LEARNER,
        section_id=test_section.id,
    )
    db_session.add(learner)
    db_session.flush()

    profile = EcoProfile(
        learner_id=learner.id,
        eco_points=0,
        eco_rank="Eco_Seed",
    )
    db_session.add(profile)
    db_session.commit()
    return learner


@pytest.fixture()
def test_officer(db_session: Session, test_section: Section) -> User:
    """Create an isolated Officer assigned to the same test_section."""
    officer = User(
        username="test_officer@school.edu.ph",
        password_hash=get_password_hash("password123"),
        full_name="Test Officer",
        role=UserRole.OFFICER,
        section_id=test_section.id,
    )
    db_session.add(officer)
    db_session.commit()
    return officer


@pytest.fixture()
def learner_headers(test_learner: User) -> dict[str, str]:
    """Authorization headers with a valid Learner JWT."""
    token = create_access_token(subject=test_learner.id, role=test_learner.role)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def officer_headers(test_officer: User) -> dict[str, str]:
    """Authorization headers with a valid Officer JWT."""
    token = create_access_token(subject=test_officer.id, role=test_officer.role)
    return {"Authorization": f"Bearer {token}"}