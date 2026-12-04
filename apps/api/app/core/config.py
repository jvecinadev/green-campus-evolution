from pathlib import Path
from zoneinfo import ZoneInfo
from pydantic_settings import BaseSettings, SettingsConfigDict

MANILA_TZ = ZoneInfo("Asia/Manila")


class Settings(BaseSettings):
    PROJECT_NAME: str = "Green Campus Evolution API"
    API_V1_STR: str = "/api/v1"

    # Database (Uses port 5434 on Windows host, overridden to db:5432 inside Docker)
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5434/green_campus"

    # JWT & Cookie Security (FR-AUTH-04)
    JWT_SECRET_KEY: str = "super-secret-dev-key-change-in-production-987654321"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    COOKIE_SECURE: bool = False  # Set True in HTTPS production

    # Lockout Policy (FR-AUTH-05)
    MAX_FAILED_LOGIN_ATTEMPTS: int = 5
    LOCKOUT_DURATION_MINUTES: int = 15

    # Storage & Upload Constraints (C-2, FR-LOG-06, FR-LOG-07, 4.8.5)
    STORAGE_DIR: Path = Path("storage")
    UPLOAD_DIR: Path = Path("uploads")  # Legacy static mount fallback
    MAX_FILE_SIZE_BYTES: int = 5 * 1048576  # 5 MiB (5,242,880 bytes)
    SIGNED_URL_EXPIRE_SECONDS: int = 900  # 15 minutes for short-lived photo URLs

    # AI Provider Configuration (FR-AI-08, FR-AI-09)
    AI_PROVIDER: str = "stub"          # "stub" | "gemini" | "groq" | "none"
    AI_API_KEY: str = ""
    AI_MODEL_ID: str = ""              # required when AI_PROVIDER is gemini/groq
    AI_BASE_URL: str = ""              # optional override for OpenAI-compatible endpoints
    AI_TIMEOUT_SECONDS: float = 30.0
    AI_MAX_IMAGE_BYTES: int = 4 * 1024 * 1024

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()

# Ensure private storage directories exist on boot
(settings.STORAGE_DIR / "photos").mkdir(parents=True, exist_ok=True)
(settings.STORAGE_DIR / "certificates").mkdir(parents=True, exist_ok=True)
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)