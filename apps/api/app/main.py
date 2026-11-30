from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1 import auth, logs, verify, gamification, notifications
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import register_exception_handlers

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="Backend API for Green Campus Evolution - SRS Compliant",
)

# Register RFC 7807 application/problem+json and PostgreSQL SQLSTATE handlers (FR-API-03 & 5.5)
register_exception_handlers(app)

# Configure CORS for Next.js Frontend (localhost:3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Modules 2 & 3 Routers

app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(logs.router, prefix=settings.API_V1_STR)
app.include_router(verify.router, prefix=settings.API_V1_STR)
app.include_router(gamification.router, prefix=settings.API_V1_STR)
app.include_router(notifications.router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["Probes"])
@app.get(f"{settings.API_V1_STR}/health", tags=["Probes"])
def liveness_probe() -> dict[str, str]:
    """Appendix A: Liveness probe."""
    return {"status": "healthy", "service": settings.PROJECT_NAME}


@app.get("/ready", tags=["Probes"])
@app.get(f"{settings.API_V1_STR}/ready", tags=["Probes"])
def readiness_probe(db: Session = Depends(get_db)) -> dict[str, str]:
    """Appendix A: Readiness probe verifying PostgreSQL connectivity."""
    db.execute(text("SELECT 1"))
    return {"status": "ready", "database": "connected"}