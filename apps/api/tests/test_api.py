import io
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import EcoProfile, Section, SectionGarden, User

# Minimal valid 1x1 pixel PNG file in bytes
FAKE_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
    b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_health_check(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_login_success_and_failure(client: TestClient, test_learner: User) -> None:
    # 1. Valid login
    res_ok = client.post(
        "/api/v1/auth/login",
        data={"username": test_learner.username, "password": "password123"},
    )
    assert res_ok.status_code == 200
    assert "access_token" in res_ok.json()

    # 2. Invalid password
    res_fail = client.post(
        "/api/v1/auth/login",
        data={"username": test_learner.username, "password": "wrongpassword"},
    )
    assert res_fail.status_code == 401


def test_role_based_access_control(
    client: TestClient,
    learner_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    # Learner cannot access Officer verification queue
    res_learner = client.get("/api/v1/verify/pending", headers=learner_headers)
    assert res_learner.status_code == 403

    # Officer cannot access Learner log submission endpoint
    res_officer = client.get("/api/v1/logs/me", headers=officer_headers)
    assert res_officer.status_code == 403


def test_create_eco_log_rejects_invalid_file_type(
    client: TestClient,
    learner_headers: dict[str, str],
) -> None:
    files = {"photo": ("malicious.txt", io.BytesIO(b"not an image"), "text/plain")}
    data = {"activity_type": "Segregation", "description": "Testing invalid file"}

    response = client.post(
        "/api/v1/logs",
        data=data,
        files=files,
        headers=learner_headers,
    )
    assert response.status_code == 400
    assert "Only JPG and PNG" in response.json()["detail"]


def test_end_to_end_log_submission_and_postgres_trigger(
    client: TestClient,
    db_session: Session,
    test_learner: User,
    test_section: Section,
    learner_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    """
    Full integration test:
    1. Learner uploads a 'Clean_Up' log (20 points).
    2. Officer sees it in '/verify/pending'.
    3. Officer approves it via 'PATCH /verify/{log_id}'.
    4. Verifies PostgreSQL trigger automatically added 20 points to
        BOTH `eco_profiles` and `section_gardens`!
    """
    # 1. Learner submits EcoLog
    files = {"photo": ("cleanup.png", io.BytesIO(FAKE_PNG_BYTES), "image/png")}
    data = {
        "activity_type": "Clean_Up",
        "description": "Cleaned the campus courtyard.",
    }
    create_res = client.post(
        "/api/v1/logs",
        data=data,
        files=files,
        headers=learner_headers,
    )
    assert create_res.status_code == 201
    log_data = create_res.json()
    log_id = log_data["id"]
    assert log_data["points_earned"] == 20
    assert log_data["status"] == "PENDING"
    assert log_data["is_verified"] is False

    # 2. Officer checks pending queue
    pending_res = client.get("/api/v1/verify/pending", headers=officer_headers)
    assert pending_res.status_code == 200
    pending_ids = [item["id"] for item in pending_res.json()]
    assert log_id in pending_ids

    # 3. Officer approves the log
    verify_res = client.patch(
        f"/api/v1/verify/{log_id}",
        json={"action": "APPROVE"},
        headers=officer_headers,
    )
    assert verify_res.status_code == 200
    verified_data = verify_res.json()
    assert verified_data["status"] == "VERIFIED"
    assert verified_data["is_verified"] is True

    # 4. Verify the PostgreSQL Trigger updated eco_profiles & section_gardens!
    db_session.expire_all()  # Force SQLAlchemy to re-fetch fresh values from Postgres

    profile = db_session.scalars(
        select(EcoProfile).where(EcoProfile.learner_id == test_learner.id)
    ).first()
    garden = db_session.scalars(
        select(SectionGarden).where(SectionGarden.section_id == test_section.id)
    ).first()

    assert profile is not None
    assert profile.eco_points == 20  # Proves trigger_eco_log_verified fired!
    assert garden is not None
    assert garden.total_section_points == 20


def test_officer_reject_requires_reason(
    client: TestClient,
    learner_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    # Create a pending log first
    files = {"photo": ("recycle.png", io.BytesIO(FAKE_PNG_BYTES), "image/png")}
    create_res = client.post(
        "/api/v1/logs",
        data={"activity_type": "Recycling", "description": "Recycled bottles"},
        files=files,
        headers=learner_headers,
    )
    log_id = create_res.json()["id"]

    # Attempt to REJECT without a reason -> Should fail with 422 Unprocessable Entity
    bad_reject = client.patch(
        f"/api/v1/verify/{log_id}",
        json={"action": "REJECT"},
        headers=officer_headers,
    )
    assert bad_reject.status_code == 422

    # REJECT with a valid reason -> Should succeed with 200 OK
    good_reject = client.patch(
        f"/api/v1/verify/{log_id}",
        json={"action": "REJECT", "reason": "Photo is blurry, please retake."},
        headers=officer_headers,
    )
    assert good_reject.status_code == 200
    assert good_reject.json()["status"] == "REJECTED"
    assert good_reject.json()["rejection_reason"] == "Photo is blurry, please retake."

def test_gamification_dashboard_leaderboard_and_endorsements(
    client: TestClient,
    db_session: Session,
    test_section: Section,
    test_learner: User,
    learner_headers: dict[str, str],
) -> None:
    # 1. Check Learner Dashboard (EcoProfile + SectionGarden banner)
    dash_res = client.get("/api/v1/gamification/dashboard", headers=learner_headers)
    assert dash_res.status_code == 200
    dash_data = dash_res.json()
    assert dash_data["eco_profile"]["eco_points"] == 0
    assert dash_data["eco_profile"]["eco_rank"] == "Eco_Seed"
    assert dash_data["section_garden"]["section_id"] == test_section.id
    assert dash_data["section_garden"]["garden_stage"] == "Barren_Plot"

    # 2. Check Leaderboard
    lb_res = client.get("/api/v1/gamification/leaderboard", headers=learner_headers)
    assert lb_res.status_code == 200
    assert "top_sections" in lb_res.json()
    assert "top_learners" in lb_res.json()

    # 3. Test Peer Endorsement rules
    # Learner creates a log
    files = {"photo": ("garden.png", io.BytesIO(FAKE_PNG_BYTES), "image/png")}
    create_res = client.post(
        "/api/v1/logs",
        data={"activity_type": "Gardening", "description": "Planted ferns"},
        files=files,
        headers=learner_headers,
    )
    log_id = create_res.json()["id"]

    # Rule A: Cannot endorse own log (400 Bad Request)
    self_endorse = client.post(
        f"/api/v1/gamification/logs/{log_id}/endorse",
        headers=learner_headers,
    )
    assert self_endorse.status_code == 400

    # Register a second classmate in the same section to endorse the log
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "username": "88888888888",
            "password": "password123",
            "full_name": "Classmate Endorser",
            "role": "LEARNER",
            "section_id": test_section.id,
        },
    )
    assert reg_res.status_code == 201
    login_res = client.post(
        "/api/v1/auth/login",
        data={"username": "88888888888", "password": "password123"},
    )
    classmate_token = login_res.json()["access_token"]
    classmate_headers = {"Authorization": f"Bearer {classmate_token}"}

    # Classmate endorses the log -> 201 Created
    endorse_ok = client.post(
        f"/api/v1/gamification/logs/{log_id}/endorse",
        headers=classmate_headers,
    )
    assert endorse_ok.status_code == 201

    # Rule B: Classmate tries to endorse the same log twice -> 409 Conflict
    endorse_dup = client.post(
        f"/api/v1/gamification/logs/{log_id}/endorse",
        headers=classmate_headers,
    )
    assert endorse_dup.status_code == 409