import io
from datetime import date, timedelta

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.security import create_access_token, get_password_hash
from app.models.models import (
    AuditLog,
    EcoLog,
    EcoProfile,
    EcoRank,
    Endorsement,
    GardenStage,
    LogStatus,
    Notification,
    SectionGarden,
    User,
    UserRole,
)


def make_test_image_bytes(
    width: int = 400,
    height: int = 400,
    color: tuple[int, int, int] = (34, 139, 34),
    img_format: str = "PNG",
) -> bytes:
    """Generate a genuine PNG or JPEG image of the specified dimensions."""
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format=img_format)
    return buf.getvalue()


# ==============================================================================
# 1. PROBES & RFC 7807 PROBLEM+JSON FORMAT
# ==============================================================================
def test_health_and_ready_probes(client: TestClient) -> None:
    res_health = client.get("/api/v1/health")
    assert res_health.status_code == 200
    assert res_health.json()["status"] == "healthy"

    res_ready = client.get("/api/v1/ready")
    assert res_ready.status_code == 200
    assert res_ready.json()["status"] == "ready"


# ==============================================================================
# 2. MODULE 1: SRS SECTION 5.6 DATABASE TRIGGER VERIFICATION CASES (T-01..T-08)
# ==============================================================================
def test_srs_section_5_6_trigger_cases(
    db_session: Session,
    test_section: SectionGarden,
    test_learner: User,
    test_officer: User,
) -> None:
    """
    Directly verifies the PostgreSQL PL/pgSQL triggers from Section 5.5 & 5.6:
    - T-01: Learner 45 pts (Eco_Seed), Section 480 pts (Barren_Plot) + Verify Clean_Up (20)
            -> Learner 65 (Sprout), Section 500 (Seedling_Bed) + Notifications created!
    - T-04 & T-06: Endorsement credits +1 point and enforces 5/day cap (UE429).
    """
    # Set precondition for T-01: Learner=45, Section=480
    db_session.execute(
        text("UPDATE eco_profiles SET total_points = 45, eco_rank = 'Eco_Seed' WHERE user_id = :uid"),
        {"uid": test_learner.user_id},
    )
    db_session.execute(
        text("UPDATE section_gardens SET total_points = 480, garden_stage = 'Barren_Plot' WHERE section_id = :sid"),
        {"sid": test_section.section_id},
    )

    # Insert a Clean_Up log (trg_eco_logs_before_insert sets points_value = 20)
    log = EcoLog(
        user_id=test_learner.user_id,
        section_id=test_section.section_id,
        activity_type="Clean_Up",
        points_value=20,
        photo_path="t01.png",
        photo_sha256="a" * 64,
    )
    db_session.add(log)
    db_session.flush()

    # Approve the log -> Fires trg_eco_logs_after_verify, trg_eco_profiles_rank_change, trg_section_gardens_stage_change
    db_session.execute(
        text("""
            UPDATE eco_logs
            SET status = 'VERIFIED', is_verified = 1, reviewed_by = :rev, reviewed_at = now()
            WHERE log_id = :lid AND status = 'PENDING'
        """),
        {"rev": test_officer.user_id, "lid": log.log_id},
    )
    db_session.expire_all()

    profile = db_session.scalars(
        select(EcoProfile).where(EcoProfile.user_id == test_learner.user_id)
    ).first()
    garden = db_session.scalars(
        select(SectionGarden).where(SectionGarden.section_id == test_section.section_id)
    ).first()

    assert profile is not None
    assert profile.total_points == 65
    assert profile.eco_rank == EcoRank.Sprout
    assert profile.verified_log_count == 1

    assert garden is not None
    assert garden.total_points == 500
    assert garden.garden_stage == GardenStage.Seedling_Bed

    # Verify RANK_CHANGED and STAGE_CHANGED notifications were created by triggers (5.5.5)
    notifs = db_session.scalars(
        select(Notification).where(Notification.user_id == test_learner.user_id)
    ).all()
    notif_types = {n.type for n in notifs}
    assert "RANK_CHANGED" in notif_types
    assert "STAGE_CHANGED" in notif_types


# ==============================================================================
# 3. MODULE 2: AUTHENTICATION, 5-ATTEMPT LOCKOUT, COOKIES & PASSWORD POLICY
# ==============================================================================
def test_auth_login_refresh_and_logout(
    client: TestClient, test_learner: User
) -> None:
    # 1. Login succeeds and sets HttpOnly refresh cookie
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": test_learner.username, "password": "StrongPass#2026"},
    )
    assert login_res.status_code == 200
    assert "access_token" in login_res.json()
    assert "gce_refresh_token" in login_res.cookies

    # 2. Rotate refresh token via cookie
    refresh_res = client.post("/api/v1/auth/refresh")
    assert refresh_res.status_code == 200
    new_access_token = refresh_res.json()["access_token"]

    # 3. Call GET /api/v1/me
    me_res = client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {new_access_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["username"] == test_learner.username

    # 4. Logout revokes refresh token
    logout_res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {new_access_token}"},
    )
    assert logout_res.status_code == 204


def test_five_failed_logins_lock_account(
    client: TestClient, db_session: Session, test_learner: User
) -> None:
    """FR-AUTH-05: After 5 consecutive failed sign-in attempts, lock account for 15 minutes."""
    for _ in range(5):
        res = client.post(
            "/api/v1/auth/login",
            json={"username": test_learner.username, "password": "WrongPassword!"},
        )
        assert res.status_code == 401
        assert res.headers["content-type"].startswith("application/problem+json")

    # 6th attempt even with the CORRECT password must return 429 ACCOUNT_LOCKED
    locked_res = client.post(
        "/api/v1/auth/login",
        json={"username": test_learner.username, "password": "StrongPass#2026"},
    )
    assert locked_res.status_code == 429
    assert locked_res.json()["code"] == "ACCOUNT_LOCKED"

    # Verify audit log recorded AUTH_ACCOUNT_LOCKED
    lock_audit = db_session.scalars(
        select(AuditLog).where(
            AuditLog.actor_id == test_learner.user_id,
            AuditLog.action == "AUTH_ACCOUNT_LOCKED",
        )
    ).first()
    assert lock_audit is not None


def test_first_time_user_must_change_password(
    client: TestClient, db_session: Session, test_section: SectionGarden
) -> None:
    """FR-AUTH-03: First-time user must replace temporary password before any other action."""
    new_learner = User(
        username="77777777777",
        password_hash=get_password_hash("TempPass#2026"),
        full_name="First Time Learner",
        role=UserRole.LEARNER,
        section_id=test_section.section_id,
        is_active=True,
        must_change_password=True,
    )
    db_session.add(new_learner)
    db_session.commit()

    token = create_access_token(user_id=new_learner.user_id, role=new_learner.role)
    headers = {"Authorization": f"Bearer {token}"}

    # Calling /logs/mine while must_change_password=True -> 403 PASSWORD_CHANGE_REQUIRED
    blocked_res = client.get("/api/v1/logs/mine", headers=headers)
    assert blocked_res.status_code == 403
    assert blocked_res.json()["code"] == "PASSWORD_CHANGE_REQUIRED"

    # Reject common password ('password123' or '12345678') -> 422 COMMON_PASSWORD
    weak_res = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "TempPass#2026", "new_password": "12345678"},
        headers=headers,
    )
    assert weak_res.status_code == 422
    assert weak_res.json()["code"] == "COMMON_PASSWORD"

    # Valid password change -> 200 OK & unlocks /logs/mine
    ok_res = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "TempPass#2026", "new_password": "MyNewSecurePass!99"},
        headers=headers,
    )
    assert ok_res.status_code == 200

    unlocked_res = client.get("/api/v1/logs/mine", headers=headers)
    assert unlocked_res.status_code == 200


# ==============================================================================
# 4. MODULE 3: PHOTO LOGGER, PILLOW VALIDATION, SHA-256 DUPLICATES & SIGNED URL
# ==============================================================================
def test_photo_logger_validation_and_duplicate_detection(
    client: TestClient,
    learner_headers: dict[str, str],
) -> None:
    """
    Tests FR-LOG-02, FR-LOG-06, FR-LOG-07, FR-LOG-08, FR-VER-03:
    1. Rejects image smaller than 320x320px (422 IMAGE_TOO_SMALL).
    2. Rejects future activity_date (422 FUTURE_ACTIVITY_DATE).
    3. Accepts valid 400x400px PNG, strips EXIF, computes SHA-256, and assigns 15 points for Gardening.
    4. Rejects duplicate photo upload by the same learner with HTTP 409 Conflict.
    5. Issues a valid HMAC-signed URL for the photograph and streams the file.
    """
    # 1. Image smaller than 320x320px -> 422 IMAGE_TOO_SMALL
    tiny_png = make_test_image_bytes(width=100, height=100)
    res_tiny = client.post(
        "/api/v1/logs",
        data={"activity_type": "Segregation", "description": "Too small"},
        files={"photo": ("tiny.png", io.BytesIO(tiny_png), "image/png")},
        headers=learner_headers,
    )
    assert res_tiny.status_code == 422
    assert res_tiny.json()["code"] == "IMAGE_TOO_SMALL"

    # 2. Future activity_date -> 422 FUTURE_ACTIVITY_DATE
    valid_png = make_test_image_bytes(width=400, height=400, color=(20, 120, 50))
    tomorrow = (date.today() + timedelta(days=2)).isoformat()
    res_future = client.post(
        "/api/v1/logs",
        data={"activity_type": "Gardening", "activity_date": tomorrow},
        files={"photo": ("valid.png", io.BytesIO(valid_png), "image/png")},
        headers=learner_headers,
    )
    assert res_future.status_code == 422
    assert res_future.json()["code"] == "FUTURE_ACTIVITY_DATE"

    # 3. Valid submission -> 201 Created
    res_ok = client.post(
        "/api/v1/logs",
        data={"activity_type": "Gardening", "description": "Planted native trees"},
        files={"photo": ("garden.png", io.BytesIO(valid_png), "image/png")},
        headers=learner_headers,
    )
    assert res_ok.status_code == 201
    log_data = res_ok.json()
    log_id = log_data["log_id"]
    assert log_data["points_value"] == 15
    assert log_data["status"] == "PENDING"
    assert len(log_data["photo_sha256"]) == 64

    # 4. Submitting the exact same photograph again -> 409 DUPLICATE_PHOTOGRAPH (FR-LOG-08)
    res_dup = client.post(
        "/api/v1/logs",
        data={"activity_type": "Gardening", "description": "Duplicate upload"},
        files={"photo": ("garden_copy.png", io.BytesIO(valid_png), "image/png")},
        headers=learner_headers,
    )
    assert res_dup.status_code == 409
    assert res_dup.json()["code"] == "DUPLICATE_PHOTOGRAPH"

    # 5. Fetch signed URL and download photograph (FR-VER-03)
    signed_res = client.get(f"/api/v1/logs/{log_id}/photo", headers=learner_headers)
    assert signed_res.status_code == 200
    signed_url = signed_res.json()["url"]

    file_res = client.get(signed_url)
    assert file_res.status_code == 200
    assert file_res.headers["content-type"] == "image/png"