from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Green Campus Evolution API"
    API_V1_STR: str = "/api/v1"

    # Database
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5434/green_campus"

    # JWT Security
    JWT_SECRET_KEY: str = "super-secret-dev-key-change-in-production-987654321"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # File Uploads
    UPLOAD_DIR: Path = Path("uploads")
    MAX_FILE_SIZE_MB: int = 5

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()

# Ensure the uploads directory always exists when the app boots
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)