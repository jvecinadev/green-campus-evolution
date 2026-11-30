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
    OfficerSection,
    SectionGarden,
    User,
    UserRole,
)
from app.services.storage_service import storage_service


@pytest.fixture(autouse=True)
def temp_storage_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Redirect private photo/certificate storage to a clean temp folder per test."""
    monkeypatch.setattr(settings, "STORAGE_DIR", tmp_path)
    monkeypatch.setattr(storage_service, "base_dir", tmp_path)
    (tmp_path / "photos").mkdir(parents=True, exist_ok=True)
    (tmp_path / "certificates").mkdir(parents=True, exist_ok=True)
    return tmp_path


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """
    Wraps each test in a PostgreSQL transaction with savepoints.
    Tests real PostgreSQL ENUMs, constraints, and triggers, then rolls back cleanly.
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
    """FastAPI TestClient using the transactional db_session."""
    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def test_section(db_session: Session) -> SectionGarden:
    """Create an isolated SectionGarden row (Section 5.4.1)."""
    section = SectionGarden(
        section_name="Grade 10 - Luna (Test)",
        grade_level=10,
        school_year="2025-2026",
    )
    db_session.add(section)
    db_session.commit()
    db_session.refresh(section)
    return section


@pytest.fixture()
def test_learner(db_session: Session, test_section: SectionGarden) -> User:
    """
    Create an active Learner with must_change_password=False.
    Note: trg_users_after_insert automatically creates their eco_profiles row!
    """
    learner = User(
        username="99999999999",
        password_hash=get_password_hash("StrongPass#2026"),
        full_name="Test Learner",
        role=UserRole.LEARNER,
        section_id=test_section.section_id,
        is_active=True,
        must_change_password=False,
    )
    db_session.add(learner)
    db_session.commit()
    db_session.refresh(learner)
    return learner


@pytest.fixture()
def test_officer(db_session: Session, test_section: SectionGarden) -> User:
    """Create an active Officer assigned to test_section via officer_sections."""
    officer = User(
        username="test_officer@school.edu.ph",
        password_hash=get_password_hash("StrongPass#2026"),
        full_name="Test Officer",
        role=UserRole.OFFICER,
        section_id=None,
        is_active=True,
        must_change_password=False,
    )
    db_session.add(officer)
    db_session.flush()

    assignment = OfficerSection(
        user_id=officer.user_id,
        section_id=test_section.section_id,
    )
    db_session.add(assignment)
    db_session.commit()
    db_session.refresh(officer)
    return officer


@pytest.fixture()
def learner_headers(test_learner: User) -> dict[str, str]:
    token = create_access_token(user_id=test_learner.user_id, role=test_learner.role)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def officer_headers(test_officer: User) -> dict[str, str]:
    token = create_access_token(user_id=test_officer.user_id, role=test_officer.role)
    return {"Authorization": f"Bearer {token}"}