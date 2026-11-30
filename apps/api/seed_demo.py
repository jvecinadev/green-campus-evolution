# apps/api/seed_demo.py
from __future__ import annotations

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.models import (
    EcoProfile,
    OfficerSection,
    SectionGarden,
    SystemSetting,
    User,
)


def seed_demo_data() -> None:
    db = SessionLocal()
    try:
        # 1. Default System Settings (SRS Section 5.2)
        default_settings = {
            "daily_submission_limit": {"value": 10},
            "daily_endorsement_limit": {"value": 5},
            "backdating_days": {"value": 7},
            "certificates_top_n": {"value": 3},
            "ai_prescreening_enabled": {"value": True},
        }
        for key, val in default_settings.items():
            if db.get(SystemSetting, key) is None:
                db.add(SystemSetting(setting_key=key, setting_value=val))
        db.flush()

        # 2. Demo Sections (School Year 2025-2026)
        demo_sections = [
            ("7-Narra", 7, "2025-2026"),
            ("8-Molave", 8, "2025-2026"),
            ("9-Acacia", 9, "2025-2026"),
        ]
        section_ids: dict[str, int] = {}
        for name, grade, sy in demo_sections:
            sec = db.execute(
                select(SectionGarden).where(
                    SectionGarden.section_name == name,
                    SectionGarden.school_year == sy,
                )
            ).scalar_one_or_none()
            if not sec:
                sec = SectionGarden(
                    section_name=name,
                    grade_level=grade,
                    school_year=sy,
                    is_active=True,
                )
                db.add(sec)
                db.flush()
            section_ids[name] = sec.section_id

        # 3. Demo Users (Admin, Officer, Active Learner, First-Login Learner)
        users_to_seed = [
            {
                "username": "admin",
                "full_name": "YES-O System Adviser",
                "password": "AdminPass#123",
                "role": "ADMIN",
                "section_id": None,
                "must_change_password": False,
            },
            {
                "username": "officer_narra",
                "full_name": "Andrea Reyes (Eco-Officer)",
                "password": "OfficerPass#123",
                "role": "OFFICER",
                "section_id": section_ids["7-Narra"],
                "must_change_password": False,
            },
            {
                "username": "learner_juan",
                "full_name": "Juan Dela Cruz",
                "password": "LearnerPass#123",
                "role": "LEARNER",
                "section_id": section_ids["7-Narra"],
                "must_change_password": False,
            },
            {
                "username": "learner_maria",
                "full_name": "Maria Santos (First Login)",
                "password": "TempPass#123",
                "role": "LEARNER",
                "section_id": section_ids["7-Narra"],
                "must_change_password": True,
            },
        ]

        officer_user_id = None
        for u_data in users_to_seed:
            user = db.execute(
                select(User).where(User.username == u_data["username"])
            ).scalar_one_or_none()

            if not user:
                user = User(
                    username=u_data["username"],
                    full_name=u_data["full_name"],
                    password_hash=get_password_hash(u_data["password"]),
                    role=u_data["role"],
                    section_id=u_data["section_id"],
                    is_active=True,
                    must_change_password=u_data["must_change_password"],
                )
                db.add(user)
                db.flush()
            else:
                user.password_hash = get_password_hash(u_data["password"])
                user.is_active = True
                user.failed_login_count = 0
                user.locked_until = None
                user.must_change_password = u_data["must_change_password"]
                db.flush()

            if user.role in ("LEARNER", "OFFICER") and db.get(EcoProfile, user.user_id) is None:
                db.add(EcoProfile(user_id=user.user_id))

            if user.username == "officer_narra":
                officer_user_id = user.user_id

        # 4. Assign officer_narra to verify both 7-Narra and 8-Molave
        if officer_user_id:
            for sec_name in ("7-Narra", "8-Molave"):
                sid = section_ids[sec_name]
                exists = db.execute(
                    select(OfficerSection).where(
                        OfficerSection.user_id == officer_user_id,
                        OfficerSection.section_id == sid,
                    )
                ).scalar_one_or_none()
                if not exists:
                    db.add(OfficerSection(user_id=officer_user_id, section_id=sid))

        db.commit()
        print("Demo data seeded successfully!")
        print("------------------------------------------------------------")
        print("Admin Account        : admin          / AdminPass#123")
        print("Officer Account      : officer_narra  / OfficerPass#123")
        print("Active Learner       : learner_juan   / LearnerPass#123")
        print("First-Login Learner  : learner_maria  / TempPass#123")
        print("------------------------------------------------------------")
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_data()