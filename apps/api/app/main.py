# apps/api/app/main.py
from __future__ import annotations

from fastapi import Depends, FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1 import admin, auth, gamification, logs, notifications, verify
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import register_exception_handlers

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="Green Campus Evolution — SRS-Compliant Gamified School Eco-Tracker API",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
)

# Explicit origins are required by browsers when allow_credentials=True (HttpOnly Cookies)
ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
    expose_headers=["Content-Disposition"],
)

# Register RFC 7807 + PostgreSQL SQLSTATE Exception Handlers
register_exception_handlers(app)


# ============================================================================
# Health & Readiness Probes (SRS Section 5.4)
# ============================================================================
@app.get(f"{settings.API_V1_STR}/health", tags=["System Probes"])
def health_probe():
    return {"status": "healthy", "service": settings.PROJECT_NAME}


@app.get(f"{settings.API_V1_STR}/ready", tags=["System Probes"])
def readiness_probe(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception as exc:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "detail": str(exc)},
        )


# ============================================================================
# Mount API v1 Routers (Modules 2, 3, 4, 5)
# ============================================================================
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(logs.router, prefix=settings.API_V1_STR)
app.include_router(verify.router, prefix=settings.API_V1_STR)
app.include_router(gamification.router, prefix=settings.API_V1_STR)
app.include_router(notifications.router, prefix=settings.API_V1_STR)
app.include_router(admin.router, prefix=settings.API_V1_STR)