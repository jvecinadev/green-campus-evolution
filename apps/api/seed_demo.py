"""Idempotent demo seed for Green Campus Evolution.

Run AFTER database/schema.sql and database/seed.sql:
    python seed_demo.py
    docker exec -it green_campus_api python seed_demo.py

What it creates
---------------
* 3 sections, 12 accounts (1 admin, 2 officers, 9 learners)
* ~50 eco_logs spread over the last 4 weeks, in all three states
  (VERIFIED / PENDING / REJECTED) with realistic AI metadata
* endorsements between same-section learners, capped at 4 per endorser today
  so GET /endorsements/allowance still shows headroom
* placeholder JPEGs in storage/photos so photo URLs actually resolve

Safe to re-run: users/sections/settings are upserted. Logs, endorsements and
notifications are only generated when eco_logs is empty, because
trg_eco_logs_no_delete and trg_endorsements_immutable forbid cleanup.
"""
from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import select, text

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.models import (
    EcoProfile,
    OfficerSection,
    SectionGarden,
    SystemSetting,
    User,
)

MANILA = ZoneInfo("Asia/Manila")
SCHOOL_YEAR = "2025-2026"
AI_MODEL = "gemini-3.5-flash-lite"
LEARNER_PASSWORD = "LearnerPass#123"

# Section names carry NO grade prefix: grade_level is a separate column and
# uq_section_year is (section_name, grade_level, school_year).
DEMO_SECTIONS: list[tuple[str, int]] = [
    ("Narra", 7),
    ("Molave", 8),
    ("Acacia", 9),
]

# {"value": ...} envelope — see database/seed.sql for why.
DEFAULT_SETTINGS: dict[str, dict] = {
    "daily_submission_limit": {"value": 10},
    "daily_endorsement_limit": {"value": 5},
    "backdating_days": {"value": 7},
    "certificates_top_n": {"value": 3},
    "ai_prescreening_enabled": {"value": True},
    "ai_bands": {"value": {"high_min": 0.750, "review_min": 0.400}},
}

DEMO_USERS: list[dict] = [
    {
        "username": "admin",
        "full_name": "YES-O System Adviser",
        "password": "AdminPass#123",
        "role": "ADMIN",
        "section": None,
        "must_change_password": False,
    },
    {
        "username": "officer_narra",
        "full_name": "Andrea Reyes (Narra Officer)",
        "password": "OfficerPass#123",
        "role": "OFFICER",
        "section": "Narra",
        "must_change_password": False,
    },
    {
        "username": "officer_acacia",
        "full_name": "Ben Ocampo (Acacia Officer)",
        "password": "OfficerPass#123",
        "role": "OFFICER",
        "section": "Acacia",
        "must_change_password": False,
    },
    # ---- Narra (grade 7) ------------------------------------------------
    {"username": "learner_juan", "full_name": "Juan Dela Cruz", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Narra", "must_change_password": False},
    {"username": "learner_maria", "full_name": "Maria Santos", "password": "TempPass#123",
     "role": "LEARNER", "section": "Narra", "must_change_password": True},
    {"username": "learner_andres", "full_name": "Andres Bonifacio", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Narra", "must_change_password": False},
    {"username": "learner_gabriela", "full_name": "Gabriela Silang", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Narra", "must_change_password": False},
    # ---- Molave (grade 8, same officer as Narra) ------------------------
    {"username": "learner_jose", "full_name": "Jose Rizal", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Molave", "must_change_password": False},
    {"username": "learner_apolinario", "full_name": "Apolinario Mabini", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Molave", "must_change_password": False},
    {"username": "learner_melchora", "full_name": "Melchora Aquino", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Molave", "must_change_password": False},
    # ---- Acacia (grade 9, separate officer) -----------------------------
    {"username": "learner_lapu", "full_name": "Lapu-Lapu", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Acacia", "must_change_password": False},
    {"username": "learner_isabel", "full_name": "Isabel Enriquez", "password": LEARNER_PASSWORD,
     "role": "LEARNER", "section": "Acacia", "must_change_password": False},
]

# (officer username, section name) — an officer verifies only assigned sections.
OFFICER_ASSIGNMENTS: list[tuple[str, str]] = [
    ("officer_narra", "Narra"),
    ("officer_narra", "Molave"),
    ("officer_acacia", "Acacia"),
]

ACTIVITY_POINTS = {"Segregation": 5, "Recycling": 10, "Gardening": 15, "Clean_Up": 20}

DESCRIPTIONS: dict[str, list[str]] = {
    "Segregation": [
        "Sorted plastics and paper from the canteen waste bins.",
        "Separated biodegradable waste for the compost pit.",
        "Cleaned the segregation station near the covered court.",
    ],
    "Recycling": [
        "Made a pencil holder from discarded PET bottles.",
        "Collected old newspapers for the recycling drive.",
        "Built a bin out of reused cardboard for the classroom.",
    ],
    "Gardening": [
        "Planted tomatoes in the Gulayan sa Paaralan garden bed.",
        "Watered and weeded the vegetable plots after class.",
        "Repotted seedlings for the school nursery.",
    ],
    "Clean_Up": [
        "Led a clean-up drive along the school quadrangle.",
        "Swept and gathered litter around the gym area.",
        "Cleared leaves and debris from the drainage canal.",
    ],
}

REJECTION_REASONS = [
    "Photo unclear",
    "Not an eco-activity",
    "Does not match the activity type",
    "Duplicate or reused photo",
]

# 1x1 white PNG, used only if Pillow is unavailable.
_MINIMAL_PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4"
    "890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082"
)


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
def _write_placeholder_photo(path: Path, activity: str, outcome: str) -> None:
    """Create a real image file so GET /logs/{id}/photo/file does not 404."""
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        from PIL import Image, ImageDraw

        colours = {
            "Segregation": (33, 150, 83),
            "Recycling": (32, 110, 170),
            "Gardening": (90, 160, 60),
            "Clean_Up": (200, 140, 40),
        }
        img = Image.new("RGB", (800, 600), colours.get(activity, (60, 120, 90)))
        draw = ImageDraw.Draw(img)
        draw.rectangle([40, 40, 760, 560], outline=(255, 255, 255), width=6)
        draw.text((70, 270), f"{activity}  [{outcome}]", fill=(255, 255, 255))
        draw.text((70, 310), "seeded demo photo", fill=(235, 235, 235))
        img.save(path, "JPEG", quality=80)
    except Exception:
        path.write_bytes(_MINIMAL_PNG)


def _seed_logs_and_endorsements(db, learner_map, officer_by_section, rng) -> dict:
    """Insert logs, move them through the real trigger path, then endorse."""
    photos_dir = Path(settings.STORAGE_DIR) / "photos"

    insert_log = text("""
        INSERT INTO eco_logs (
            user_id, section_id, activity_type, points_value, description,
            photo_path, photo_sha256, activity_date,
            ai_status, ai_confidence, ai_model, ai_labels, ai_evaluated_at
        ) VALUES (
            :user_id, :section_id, CAST(:activity_type AS activity_type),
            :points_value, :description,
            :photo_path, encode(gen_random_bytes(32), 'hex'), :activity_date,
            'COMPLETED', :ai_confidence, :ai_model,
            CAST(:ai_labels AS jsonb), now()
        )
        RETURNING log_id
    """)

    mark_verified = text("""
        UPDATE eco_logs
           SET status = 'VERIFIED', is_verified = 1,
               reviewed_by = :reviewed_by, reviewed_at = :reviewed_at
         WHERE log_id = :log_id
    """)

    mark_rejected = text("""
        UPDATE eco_logs
           SET status = 'REJECTED', is_verified = 0,
               reviewed_by = :reviewed_by, reviewed_at = :reviewed_at,
               rejection_reason = :reason
         WHERE log_id = :log_id
    """)

    insert_endorsement = text("""
        INSERT INTO endorsements (log_id, endorser_id, recipient_id, section_id)
        VALUES (:log_id, :endorser_id, :recipient_id, :section_id)
    """)

    today = datetime.now(MANILA).date()
    verified: list[dict] = []
    counts = {"VERIFIED": 0, "PENDING": 0, "REJECTED": 0, "endorsements": 0}

    for username, info in learner_map.items():
        section_id = info["section_id"]
        officer_id = officer_by_section.get(section_id)
        if officer_id is None:
            continue

        for idx in range(rng.randint(4, 7)):
            activity = rng.choice(list(ACTIVITY_POINTS))
            roll = rng.random()
            if roll < 0.62:
                outcome = "VERIFIED"
            elif roll < 0.84:
                outcome = "PENDING"
            else:
                outcome = "REJECTED"

            # Some PENDING logs older than 3 days -> exercises FR-VER-08 is_overdue.
            if outcome == "PENDING" and rng.random() < 0.6:
                days_ago = rng.randint(5, 12)
            else:
                days_ago = rng.randint(1, 27)

            if outcome == "VERIFIED":
                confidence = round(rng.uniform(0.760, 0.990), 3)
            elif outcome == "REJECTED":
                confidence = round(rng.uniform(0.150, 0.600), 3)
            else:
                confidence = round(rng.uniform(0.300, 0.950), 3)

            activity_date = today - timedelta(days=days_ago)
            photo_name = f"seed_{username}_{idx + 1:02d}.jpg"
            _write_placeholder_photo(photos_dir / photo_name, activity, outcome)

            labels = {
                "provider": "gemini",
                "labels": [activity.lower(), "school grounds", "outdoor"],
                "is_eco_related": outcome != "REJECTED",
                "is_consistent": outcome == "VERIFIED",
                "spam_indicators": [] if outcome != "REJECTED" else ["not_an_eco_activity"],
            }

            log_id = db.execute(insert_log, {
                "user_id": info["user_id"],
                "section_id": section_id,
                "activity_type": activity,
                "points_value": ACTIVITY_POINTS[activity],
                "description": rng.choice(DESCRIPTIONS[activity]),
                "photo_path": photo_name,
                "activity_date": activity_date,
                "ai_confidence": confidence,
                "ai_model": AI_MODEL,
                "ai_labels": json.dumps(labels),
            }).scalar_one()

            if outcome == "VERIFIED":
                db.execute(mark_verified, {
                    "log_id": log_id,
                    "reviewed_by": officer_id,
                    "reviewed_at": datetime.now(timezone.utc) - timedelta(days=days_ago, hours=2),
                })
                verified.append({
                    "log_id": log_id,
                    "author_id": info["user_id"],
                    "section_id": section_id,
                })
            elif outcome == "REJECTED":
                db.execute(mark_rejected, {
                    "log_id": log_id,
                    "reviewed_by": officer_id,
                    "reviewed_at": datetime.now(timezone.utc) - timedelta(days=days_ago, hours=2),
                    "reason": rng.choice(REJECTION_REASONS),
                })

            counts[outcome] += 1

    # Endorsements: same section, not own log, one per (endorser, log).
    # Cap at 4 today so GET /endorsements/allowance still shows headroom
    # (the trigger hard-stops at 5 with UE429).
    for username, info in learner_map.items():
        section_id = info["section_id"]
        pool = [
            v for v in verified
            if v["section_id"] == section_id and v["author_id"] != info["user_id"]
        ]
        rng.shuffle(pool)
        for entry in pool[: rng.randint(2, 4)]:
            db.execute(insert_endorsement, {
                "log_id": entry["log_id"],
                "endorser_id": info["user_id"],
                "recipient_id": entry["author_id"],
                "section_id": section_id,
            })
            counts["endorsements"] += 1

    return counts


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------
def seed_demo_data() -> None:
    db = SessionLocal()
    try:
        # ---- 1. Configurable settings (FR-ADM-04) --------------------------
        for key, value in DEFAULT_SETTINGS.items():
            setting = db.get(SystemSetting, key)
            if setting is None:
                db.add(SystemSetting(setting_key=key, setting_value=value))
            else:
                setting.setting_value = value
        db.flush()

        # ---- 2. Section gardens -------------------------------------------
        section_ids: dict[str, int] = {}
        for name, grade in DEMO_SECTIONS:
            section = db.execute(
                select(SectionGarden).where(
                    SectionGarden.section_name == name,
                    SectionGarden.grade_level == grade,   # name alone is not unique
                    SectionGarden.school_year == SCHOOL_YEAR,
                )
            ).scalar_one_or_none()

            if section is None:
                section = SectionGarden(
                    section_name=name,
                    grade_level=grade,
                    school_year=SCHOOL_YEAR,
                    is_active=True,
                )
                db.add(section)
                db.flush()
            else:
                section.is_active = True

            section_ids[name] = section.section_id

        # ---- 3. Accounts ---------------------------------------------------
        user_ids: dict[str, object] = {}
        learner_map: dict[str, dict] = {}

        for spec in DEMO_USERS:
            section_key = spec["section"]
            target_section_id = section_ids[section_key] if section_key else None

            user = db.execute(
                select(User).where(User.username == spec["username"])
            ).scalar_one_or_none()

            if user is None:
                user = User(
                    username=spec["username"],
                    full_name=spec["full_name"],
                    password_hash=get_password_hash(spec["password"]),
                    role=spec["role"],
                    section_id=target_section_id,
                    is_active=True,
                    must_change_password=spec["must_change_password"],
                )
                db.add(user)
                db.flush()
            else:
                user.full_name = spec["full_name"]
                user.password_hash = get_password_hash(spec["password"])
                user.role = spec["role"]
                user.section_id = target_section_id
                user.is_active = True
                user.failed_login_count = 0
                user.locked_until = None
                user.must_change_password = spec["must_change_password"]
                db.flush()

            user_ids[spec["username"]] = user.user_id

            # trg_users_after_insert provisions eco_profiles for LEARNER only.
            if user.role == "LEARNER":
                if db.get(EcoProfile, user.user_id) is None:
                    db.add(EcoProfile(user_id=user.user_id))
                    db.flush()
                learner_map[spec["username"]] = {
                    "user_id": user.user_id,
                    "section_id": target_section_id,
                }

        # ---- 4. Officer -> section assignments -----------------------------
        for username, section_name in OFFICER_ASSIGNMENTS:
            officer_id = user_ids[username]
            section_id = section_ids[section_name]
            exists = db.execute(
                select(OfficerSection).where(
                    OfficerSection.user_id == officer_id,
                    OfficerSection.section_id == section_id,
                )
            ).scalar_one_or_none()
            if exists is None:
                db.add(OfficerSection(user_id=officer_id, section_id=section_id))
        db.flush()

        officer_by_section: dict[int, object] = {}
        for username, section_name in OFFICER_ASSIGNMENTS:
            officer_by_section.setdefault(section_ids[section_name], user_ids[username])

        # ---- 5. Logs + endorsements (only on a clean eco_logs table) -------
        existing_logs = db.execute(text("SELECT count(*) FROM eco_logs")).scalar_one()
        log_counts = None
        if existing_logs == 0:
            log_counts = _seed_logs_and_endorsements(
                db, learner_map, officer_by_section, random.Random(20260501)
            )

        db.commit()

        # ---- 6. Report -----------------------------------------------------
        print("Demo data seeded successfully.")
        print("=" * 78)
        print("SECTIONS")
        for name, grade in DEMO_SECTIONS:
            print(f"  section_id={section_ids[name]:<4} {name} (Grade {grade}, SY {SCHOOL_YEAR})")

        print()
        print("ACCOUNTS")
        print(f"  {'Username':<22}{'Password':<18}{'Role':<10}Section")
        print(f"  {'-' * 22}{'-' * 18}{'-' * 10}{'-' * 12}")
        for spec in DEMO_USERS:
            pwd = spec["password"] + ("  (must change)" if spec["must_change_password"] else "")
            print(f"  {spec['username']:<22}{pwd:<18}{spec['role']:<10}{spec['section'] or '-'}")

        print("=" * 78)
        if log_counts:
            print("ACTIVITY DATA")
            print(f"  eco_logs VERIFIED : {log_counts['VERIFIED']}")
            print(f"  eco_logs PENDING  : {log_counts['PENDING']}")
            print(f"  eco_logs REJECTED : {log_counts['REJECTED']}")
            print(f"  endorsements      : {log_counts['endorsements']}")
        else:
            print("ACTIVITY DATA")
            print(f"  skipped — eco_logs already holds {existing_logs} row(s).")
            print("  Drop and recreate the database to regenerate demo activity.")
        print("=" * 78)
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_data()