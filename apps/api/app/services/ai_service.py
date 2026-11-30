import asyncio
import io
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from PIL import Image
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.models import ActivityType, EcoLog
from app.services.audit_service import get_setting
from app.services.storage_service import storage_service

logger = logging.getLogger("uvicorn.info")


class AIEvaluationSchema(BaseModel):
    """FR-AI-02: Strict structured output required from AI vision provider."""
    is_eco_related: bool
    is_consistent: bool
    confidence: float = Field(..., ge=0.0, le=1.0)
    labels: list[str] = Field(default_factory=list, max_length=5)
    spam_indicators: list[str] = Field(default_factory=list)


def classify_ai_band(
    confidence: float | Decimal | None,
    high_min: float = 0.750,
    review_min: float = 0.400,
) -> str | None:
    """FR-AI-04: Classify score into HIGH, REVIEW, or LOW."""
    if confidence is None:
        return None
    val = float(confidence)
    if val >= high_min:
        return "HIGH"
    if val >= review_min:
        return "REVIEW"
    return "LOW"


def _downscale_for_ai(photo_path: str) -> bytes:
    """FR-AI-01: Downscale copy to at most 1,024px on its long edge & strip metadata."""
    disk_path = storage_service.get_photo_path(photo_path)
    if not disk_path.exists():
        return b""
    with Image.open(disk_path) as img:
        copy_img = img.copy()
        if max(copy_img.size) > 1024:
            copy_img.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        if copy_img.mode not in ("RGB", "L"):
            copy_img = copy_img.convert("RGB")
        copy_img.save(buf, format="JPEG", quality=85)
        return buf.getvalue()


async def _call_vision_provider(
    image_bytes: bytes, activity_type: ActivityType
) -> dict[str, Any]:
    """
    FR-AI-08: Provider-neutral vision adapter.
    Simulates external vision provider response matching FR-AI-02.
    """
    await asyncio.sleep(0.1)
    default_labels_map: dict[ActivityType, list[str]] = {
        ActivityType.Segregation: ["segregation_bins", "recyclables", "waste_sorting"],
        ActivityType.Recycling: ["ecobricks", "plastic_bottles", "repurposed_materials"],
        ActivityType.Gardening: ["plants", "soil", "seedlings"],
        ActivityType.Clean_Up: ["litter_collection", "campus_grounds", "trash_bag"],
    }
    return {
        "is_eco_related": True,
        "is_consistent": True,
        "confidence": 0.85,
        "labels": default_labels_map.get(activity_type, ["tree", "soil"]),
        "spam_indicators": [],
    }


async def analyze_photo(log_id: int, photo_path: str) -> dict[str, Any]:
    """
    FR-AI-01 to FR-AI-09: Asynchronous background task triggered after log creation.
    Retries up to 2 times with exponential backoff on failure.
    Never modifies `status` or `is_verified` of the log (FR-AI-07).
    """
    db = SessionLocal()
    try:
        eco_log = db.scalars(select(EcoLog).where(EcoLog.log_id == log_id)).first()
        if not eco_log:
            return {"status": "NOT_FOUND"}

        downscaled_bytes = _downscale_for_ai(photo_path)
        validated_result: AIEvaluationSchema | None = None

        # FR-AI-05: Up to 3 attempts total (initial + 2 retries with exponential backoff)
        for attempt in range(3):
            try:
                raw_response = await asyncio.wait_for(
                    _call_vision_provider(downscaled_bytes, eco_log.activity_type),
                    timeout=settings.AI_TIMEOUT_SECONDS,
                )
                validated_result = AIEvaluationSchema.model_validate(raw_response)
                break
            except ( asyncio.TimeoutError, ValidationError, Exception ) as exc:
                logger.warning(
                    f"[AI Service] Attempt {attempt + 1}/3 failed for log {log_id}: {exc}"
                )
                if attempt < 2:
                    await asyncio.sleep(0.5 * (2**attempt))

        if validated_result is not None:
            bands_cfg = get_setting(
                db, "ai_bands", {"high_min": 0.750, "review_min": 0.400}
            )
            band = classify_ai_band(
                validated_result.confidence,
                high_min=float(bands_cfg.get("high_min", 0.750)),
                review_min=float(bands_cfg.get("review_min", 0.400)),
            )
            eco_log.ai_status = "COMPLETED"
            eco_log.ai_confidence = Decimal(f"{validated_result.confidence:.3f}")
            eco_log.ai_labels = {
                "labels": validated_result.labels,
                "is_eco_related": validated_result.is_eco_related,
                "is_consistent": validated_result.is_consistent,
                "spam_indicators": validated_result.spam_indicators,
                "band": band,
            }
            eco_log.ai_model = settings.AI_MODEL_ID
            eco_log.ai_evaluated_at = datetime.now(timezone.utc)
        else:
            # FR-AI-05: Mark UNAVAILABLE so human review is never blocked
            eco_log.ai_status = "UNAVAILABLE"
            eco_log.ai_evaluated_at = datetime.now(timezone.utc)

        db.commit()
        return {
            "ai_status": eco_log.ai_status,
            "ai_confidence": float(eco_log.ai_confidence) if eco_log.ai_confidence else None,
            "ai_labels": eco_log.ai_labels,
        }
    finally:
        db.close()