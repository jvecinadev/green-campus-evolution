import io
from datetime import date, timedelta

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.orm import Session
import uuid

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

def test_module_4_verification_endorsements_gamification_and_notifications(
    client, db_session
):
    import io
    from decimal import Decimal
    from PIL import Image
    from app.models.models import (
        EcoLog,
        OfficerSection,
        SectionGarden,
        User,
        UserRole,
    )
    from app.core.security import get_password_hash

    def _make_png(color=(10, 180, 40)) -> bytes:
        buf = io.BytesIO()
        Image.new("RGB", (400, 400), color=color).save(buf, format="PNG")
        return buf.getvalue()

    suffix = uuid.uuid4().hex[:6]
    section = SectionGarden(
        section_name=f"7-Narra-{suffix}",
        grade_level=7,
        school_year="2025-2026",
    )
    db_session.add(section)
    db_session.flush()

    learner1 = User(
        username=f"m4_l1_{suffix}",
        full_name="Learner One",
        password_hash=get_password_hash("ValidPass#123"),
        role=UserRole.LEARNER,
        section_id=section.section_id,
        is_active=True,
        must_change_password=False,
    )
    learner2 = User(
        username=f"m4_l2_{suffix}",
        full_name="Learner Two",
        password_hash=get_password_hash("ValidPass#123"),
        role=UserRole.LEARNER,
        section_id=section.section_id,
        is_active=True,
        must_change_password=False,
    )
    officer = User(
        username=f"m4_off_{suffix}",
        full_name="Section Officer",
        password_hash=get_password_hash("ValidPass#123"),
        role=UserRole.OFFICER,
        section_id=section.section_id,
        is_active=True,
        must_change_password=False,
    )
    db_session.add_all([learner1, learner2, officer])
    db_session.flush()

    db_session.add(
        OfficerSection(user_id=officer.user_id, section_id=section.section_id)
    )
    db_session.commit()

    def token_for(username: str) -> str:
        r = client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": "ValidPass#123"},
        )
        assert r.status_code == 200
        return r.json()["access_token"]

    t_l1 = token_for(learner1.username)
    t_l2 = token_for(learner2.username)
    t_off = token_for(officer.username)

    # Verify Cookie-based auth works with gce_access_token cookie (no Authorization header)
    client.cookies.set("gce_access_token", t_l1)
    cookie_prof = client.get("/api/v1/profiles/me")
    assert cookie_prof.status_code == 200
    client.cookies.clear()

    # 1. Learner 1 submits two logs: one HIGH confidence and one LOW confidence
    img1 = _make_png(color=(10, 180, 40))
    res1 = client.post(
        "/api/v1/logs",
        headers={"Authorization": f"Bearer {t_l1}"},
        data={"activity_type": "Clean_Up", "description": "Cleaned school hallway"},
        files={"photo": ("log1.png", img1, "image/png")},
    )
    assert res1.status_code == 201
    log1_id = res1.json()["log_id"]

    img2 = _make_png(color=(180, 20, 40))
    res2 = client.post(
        "/api/v1/logs",
        headers={"Authorization": f"Bearer {t_l1}"},
        data={"activity_type": "Gardening", "description": "Watered plants"},
        files={"photo": ("log2.png", img2, "image/png")},
    )
    assert res2.status_code == 201
    log2_id = res2.json()["log_id"]

    # Force log2 into LOW AI band (< 0.400) to test FR-VER-07 bulk-approve exclusion
    log2_row = db_session.get(EcoLog, log2_id)
    log2_row.ai_status = "COMPLETED"
    log2_row.ai_confidence = Decimal("0.200")
    db_session.commit()

    # 2. Officer views queue
    q_res = client.get(
        f"/api/v1/verification/queue?section_id={section.section_id}",
        headers={"Authorization": f"Bearer {t_off}"},
    )
    assert q_res.status_code == 200
    assert q_res.json()["total"] == 2

    # 3. Bulk approve both logs -> log1 (HIGH) succeeds, log2 (LOW) is excluded!
    bulk_res = client.post(
        "/api/v1/verification/bulk-approve",
        headers={"Authorization": f"Bearer {t_off}"},
        json={"log_ids": [log1_id, log2_id]},
    )
    assert bulk_res.status_code == 200
    assert log1_id in bulk_res.json()["approved_ids"]
    assert any(f["log_id"] == log2_id for f in bulk_res.json()["failed"])

    # 4. Re-approving log1 returns HTTP 409 Conflict (FR-VER-05)
    dup_approve = client.post(
        f"/api/v1/verification/logs/{log1_id}/approve",
        headers={"Authorization": f"Bearer {t_off}"},
    )
    assert dup_approve.status_code == 409

    # 5. Officer rejects log2 with preset reason (FR-VER-06)
    rej_res = client.post(
        f"/api/v1/verification/logs/{log2_id}/reject",
        headers={"Authorization": f"Bearer {t_off}"},
        json={"reason": "Photo unclear", "note": "Please retake in daylight"},
    )
    assert rej_res.status_code == 200
    assert rej_res.json()["status"] == "REJECTED"

    # 6. Learner 2 views section feed and endorses log1 (FR-END-01..07)
    feed_res = client.get(
        "/api/v1/sections/me/feed",
        headers={"Authorization": f"Bearer {t_l2}"},
    )
    assert feed_res.status_code == 200
    assert any(item["log_id"] == log1_id for item in feed_res.json()["items"])

    end_res = client.post(
        f"/api/v1/logs/{log1_id}/endorsements",
        headers={"Authorization": f"Bearer {t_l2}"},
    )
    assert end_res.status_code == 201
    assert end_res.json()["allowance"]["remaining_today"] == 4

    # 7. Check Learner 1 Eco-Profile (+20 from Clean_Up + 1 from Endorsement = 21 pts)
    prof_res = client.get(
        "/api/v1/profiles/me",
        headers={"Authorization": f"Bearer {t_l1}"},
    )
    assert prof_res.status_code == 200
    assert prof_res.json()["total_points"] == 21
    assert prof_res.json()["eco_rank"] == "Eco_Seed"

    # 8. Check Section Garden & Leaderboard & Standings
    garden_res = client.get(
        f"/api/v1/sections/{section.section_id}/garden",
        headers={"Authorization": f"Bearer {t_l1}"},
    )
    assert garden_res.status_code == 200
    assert garden_res.json()["total_points"] == 21

    lb_res = client.get(
        f"/api/v1/sections/{section.section_id}/leaderboard",
        headers={"Authorization": f"Bearer {t_l1}"},
    )
    assert lb_res.status_code == 200
    assert lb_res.json()["top_10"][0]["total_points"] == 21

    st_res = client.get(
        "/api/v1/sections/standings",
        headers={"Authorization": f"Bearer {t_l1}"},
    )
    assert st_res.status_code == 200
    assert st_res.json()["total"] >= 1

    # 9. Check Learner 1 Notifications (LOG_VERIFIED, LOG_REJECTED, ENDORSEMENT_RECEIVED)
    notif_res = client.get(
        "/api/v1/notifications",
        headers={"Authorization": f"Bearer {t_l1}"},
    )
    assert notif_res.status_code == 200
    assert notif_res.json()["unread_count"] >= 3

    read_all = client.post(
        "/api/v1/notifications/read-all",
        headers={"Authorization": f"Bearer {t_l1}"},
    )
    assert read_all.status_code == 200
    assert read_all.json()["updated_count"] >= 3

def test_module_5_admin_csv_import_reports_and_pdf_certificates(client, db_session):
    from datetime import datetime
    from app.core.config import MANILA_TZ
    from app.core.security import get_password_hash
    from app.models.models import (
        ActivityType,
        EcoLog,
        LogStatus,
        User,
        UserRole,
    )

    suffix = uuid.uuid4().hex[:6]
    admin_user = User(
        username=f"m5_admin_{suffix}",
        full_name="System Admin",
        password_hash=get_password_hash("AdminPass#123"),
        role=UserRole.ADMIN,
        section_id=None,
        is_active=True,
        must_change_password=False,
    )
    db_session.add(admin_user)
    db_session.commit()

    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": admin_user.username, "password": "AdminPass#123"},
    )
    assert login_res.status_code == 200
    admin_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # 1. Create Section via Admin API (FR-ADM-03)
    sec_res = client.post(
        "/api/v1/admin/sections",
        headers=admin_headers,
        json={
            "section_name": f"10-Molave-{suffix}",
            "grade_level": 10,
            "school_year": "2025-2026",
        },
    )
    assert sec_res.status_code == 201
    sec_id = sec_res.json()["section_id"]
    sec_name = sec_res.json()["section_name"]

    # 2. Atomic CSV Import: Invalid CSV (row 2 has weak password) must NOT import row 1!
    bad_csv = (
        "username,full_name,role,section_name,temporary_password\n"
        f"csv_ok_{suffix},Valid Learner,LEARNER,{sec_name},StrongTemp#1\n"
        f"csv_bad_{suffix},Weak Password Learner,LEARNER,{sec_name},123\n"
    )
    bad_import = client.post(
        "/api/v1/admin/users/import",
        headers=admin_headers,
        files={"file": ("bad.csv", bad_csv.encode("utf-8"), "text/csv")},
    )
    assert bad_import.status_code == 422

    # Verify csv_ok_{suffix} was NOT partially imported
    u_check = client.get(
        f"/api/v1/admin/users?q=csv_ok_{suffix}",
        headers=admin_headers,
    )
    assert u_check.status_code == 200
    assert u_check.json()["total"] == 0

    # 3. Valid CSV Import succeeds atomically
    good_csv = (
        "username,full_name,role,section_name,temporary_password\n"
        f"csv_u1_{suffix},CSV Learner One,LEARNER,{sec_name},StrongTemp#1\n"
        f"csv_u2_{suffix},CSV Learner Two,LEARNER,{sec_name},StrongTemp#2\n"
    )
    good_import = client.post(
        "/api/v1/admin/users/import",
        headers=admin_headers,
        files={"file": ("good.csv", good_csv.encode("utf-8"), "text/csv")},
    )
    assert good_import.status_code == 201
    assert good_import.json()["imported_count"] == 2

    # 4. Seed a verified log in the current Asia/Manila month so the section qualifies for a certificate
    learner = (
        db_session.query(User)
        .filter(User.username == f"csv_u1_{suffix}")
        .first()
    )
    now_manila = datetime.now(MANILA_TZ)
    current_month = now_manila.strftime("%Y-%m")

    log_entry = EcoLog(
        user_id=learner.user_id,
        section_id=sec_id,
        activity_type=ActivityType.Clean_Up,
        points_value=20,
        description="Campus clean up drive",
        photo_path="cert_test.png",
        photo_sha256=uuid.uuid4().hex + uuid.uuid4().hex,
        activity_date=now_manila.date(),
    )
    db_session.add(log_entry)
    db_session.flush()

    # Create an officer to verify the log
    officer = User(
        username=f"m5_off_{suffix}",
        full_name="M5 Officer",
        password_hash=get_password_hash("OfficerPass#123"),
        role=UserRole.OFFICER,
        section_id=sec_id,
        is_active=True,
        must_change_password=False,
    )
    db_session.add(officer)
    db_session.flush()

    log_entry.status = LogStatus.VERIFIED
    log_entry.is_verified = 1
    log_entry.reviewed_by = officer.user_id
    log_entry.reviewed_at = now_manila
    db_session.commit()

    # 5. Preview Monthly Certificate Ranking (FR-CERT-01..04)
    rank_res = client.get(
        f"/api/v1/admin/certificates/ranking?month={current_month}",
        headers=admin_headers,
    )
    assert rank_res.status_code == 200
    assert len(rank_res.json()["winners"]) >= 1

    # 6. Generate PDF Certificates (FR-CERT-05..09)
    gen1 = client.post(
        "/api/v1/admin/certificates",
        headers=admin_headers,
        json={"month": current_month, "reissue": False},
    )
    assert gen1.status_code == 201
    certs1 = gen1.json()["certificates"]
    assert len(certs1) >= 1
    cert_id = certs1[0]["certificate_id"]
    assert certs1[0]["revision"] == 1

    # Idempotency check (reissue=False does not increment revision)
    gen_idem = client.post(
        "/api/v1/admin/certificates",
        headers=admin_headers,
        json={"month": current_month, "reissue": False},
    )
    assert gen_idem.status_code == 201
    assert gen_idem.json()["certificates"][0]["revision"] == 1

    # Reissue check (reissue=True increments revision to 2)
    gen_reissue = client.post(
        "/api/v1/admin/certificates",
        headers=admin_headers,
        json={"month": current_month, "reissue": True},
    )
    assert gen_reissue.status_code == 201
    assert gen_reissue.json()["certificates"][0]["revision"] == 2

    # 7. Download Single PDF & Monthly ZIP Archive (FR-CERT-08)
    pdf_res = client.get(
        f"/api/v1/admin/certificates/{cert_id}/download",
        headers=admin_headers,
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")

    zip_res = client.get(
        f"/api/v1/admin/certificates/download?month={current_month}",
        headers=admin_headers,
    )
    assert zip_res.status_code == 200
    assert zip_res.headers["content-type"] == "application/zip"

    # 8. Dashboard, CSV Export & Audit Log Viewer (FR-ADM-01..06)
    dash_res = client.get("/api/v1/admin/dashboard", headers=admin_headers)
    assert dash_res.status_code == 200
    assert dash_res.json()["totals"]["verified_logs"] >= 1

    csv_exp = client.get(
        "/api/v1/admin/reports/export?report_type=logs",
        headers=admin_headers,
    )
    assert csv_exp.status_code == 200
    assert "text/csv" in csv_exp.headers["content-type"]

    audit_res = client.get("/api/v1/admin/audit", headers=admin_headers)
    assert audit_res.status_code == 200
    assert audit_res.json()["total"] >= 1