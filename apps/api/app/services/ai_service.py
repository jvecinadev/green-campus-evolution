"""AI pre-screening adapter (FR-AI-01 .. FR-AI-09).

Advisory only: this module never changes eco_logs.status or is_verified.
"""

from __future__ import annotations

import asyncio
import base64
import io
import json
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

import httpx
from PIL import Image
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.models import ActivityType, EcoLog
from app.services.audit_service import get_setting
from app.services.storage_service import storage_service

logger = logging.getLogger(__name__)

MAX_AI_IMAGE_EDGE = 1024
MAX_AI_ATTEMPTS = 3
RETRY_BACKOFF_SECONDS = 0.5


class AIEvaluationSchema(BaseModel):
    """FR-AI-02: strict structured output expected from a vision provider."""

    is_eco_related: bool
    is_consistent: bool
    confidence: float = Field(..., ge=0.0, le=1.0)
    labels: list[str] = Field(default_factory=list, max_length=5)
    spam_indicators: list[str] = Field(default_factory=list)


class AIProviderNotConfigured(RuntimeError):
    """No provider configured; mark UNAVAILABLE and let humans review."""


class AITransientError(RuntimeError):
    """Timeout, rate limit, or provider 5xx. Safe to retry."""


class AIPermanentError(RuntimeError):
    """Bad credentials, unknown model, or malformed request. Do not retry."""


def classify_ai_band(
    confidence: float | Decimal | None,
    high_min: float = 0.750,
    review_min: float = 0.400,
) -> str | None:
    """FR-AI-04: classify a score into HIGH, REVIEW, or LOW."""
    if confidence is None:
        return None
    value = float(confidence)
    if value >= high_min:
        return "HIGH"
    if value >= review_min:
        return "REVIEW"
    return "LOW"


def _downscale_for_ai(photo_path: str) -> bytes:
    """FR-AI-01: downscale to <= 1024px long edge and re-encode (drops EXIF)."""
    disk_path = storage_service.get_photo_path(photo_path)
    if not disk_path.exists():
        logger.warning("AI pre-screen: photo missing at %s", photo_path)
        return b""

    try:
        with Image.open(disk_path) as img:
            img.load()
            copy_img = img.copy()
    except (OSError, ValueError):
        logger.warning("AI pre-screen: unreadable image at %s", photo_path)
        return b""

    if max(copy_img.size) > MAX_AI_IMAGE_EDGE:
        copy_img.thumbnail(
            (MAX_AI_IMAGE_EDGE, MAX_AI_IMAGE_EDGE), Image.Resampling.LANCZOS
        )
    if copy_img.mode not in ("RGB", "L"):
        copy_img = copy_img.convert("RGB")

    buffer = io.BytesIO()
    copy_img.save(buffer, format="JPEG", quality=85)
    return buffer.getvalue()


ACTIVITY_HINTS: dict[ActivityType, str] = {
    ActivityType.Segregation: "waste segregation (separating recyclable, biodegradable, residual waste)",
    ActivityType.Recycling: "recycling or upcycling (ecobricks, reused containers, repurposed materials)",
    ActivityType.Gardening: "gardening (planting, seedlings, soil preparation, plant care)",
    ActivityType.Clean_Up: "campus clean-up (collecting litter, filling trash bags, clearing grounds)",
}

SYSTEM_PROMPT = """You are an advisory pre-screening assistant for a school eco-tracker.
Analyse the single attached photograph together with the claimed activity type.

Rules:
- Judge only what is visible in the photograph.
- is_eco_related: true only when the image depicts an environmental or eco activity.
- is_consistent: true only when the image plausibly matches the claimed activity type.
- confidence: 0.0-1.0, your certainty in this assessment.
- labels: up to 5 short lowercase visual labels, each under 40 characters.
- spam_indicators: short lowercase reasons when the image looks reused, stock,
  a screenshot, or unrelated to the claim; otherwise an empty list.
Return JSON only, matching the required schema exactly."""


def _user_prompt(activity_type: ActivityType) -> str:
    hint = ACTIVITY_HINTS.get(activity_type, activity_type.value.replace("_", " "))
    return f"Claimed activity type: {activity_type.value} — {hint}."


_GEMINI_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "is_eco_related": {"type": "BOOLEAN"},
        "is_consistent": {"type": "BOOLEAN"},
        "confidence": {"type": "NUMBER"},
        "labels": {"type": "ARRAY", "items": {"type": "STRING"}},
        "spam_indicators": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": [
        "is_eco_related",
        "is_consistent",
        "confidence",
        "labels",
        "spam_indicators",
    ],
}


def _require_api_key(provider: str) -> str:
    key = (settings.AI_API_KEY or "").strip()
    if not key:
        raise AIProviderNotConfigured(f"{provider} selected but AI_API_KEY is empty")
    return key


def _require_model_id(provider: str) -> str:
    model = (settings.AI_MODEL_ID or "").strip()
    if not model:
        raise AIPermanentError(f"AI_MODEL_ID must be set for the {provider} provider")
    return model


def _extract_json_object(text: str) -> dict[str, Any]:
    """Parse a JSON object from model output, tolerating surrounding prose."""
    cleaned = (text or "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise AITransientError("provider returned non-JSON content")
    try:
        parsed = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise AITransientError("provider returned malformed JSON") from exc
    if not isinstance(parsed, dict):
        raise AITransientError("provider returned JSON that is not an object")
    return parsed


def _raise_for_status(provider: str, response: httpx.Response) -> None:
    status_code = response.status_code
    if status_code == 429 or status_code >= 500:
        raise AITransientError(f"{provider} HTTP {status_code}")
    if status_code >= 400:
        raise AIPermanentError(
            f"{provider} HTTP {status_code}: {response.text[:300]}"
        )


async def _call_gemini(
    client: httpx.AsyncClient,
    image_bytes: bytes,
    activity_type: ActivityType,
) -> dict[str, Any]:
    api_key = _require_api_key("Gemini")
    model = _require_model_id("Gemini")
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": _user_prompt(activity_type)},
                    {
                        "inlineData": {
                            "mimeType": "image/jpeg",
                            "data": base64.b64encode(image_bytes).decode("ascii"),
                        }
                    },
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
            "responseSchema": _GEMINI_RESPONSE_SCHEMA,
        },
    }

    response = await client.post(
        url, json=payload, headers={"x-goog-api-key": api_key}
    )
    _raise_for_status("Gemini", response)

    try:
        data = response.json()
        parts = data["candidates"][0]["content"]["parts"]
        text = "".join(
            part.get("text", "") for part in parts if isinstance(part, dict)
        )
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise AITransientError("Gemini returned an unexpected payload") from exc

    if not text.strip():
        raise AITransientError("Gemini returned empty content")
    return _extract_json_object(text)


async def _call_openai_compatible(
    client: httpx.AsyncClient,
    image_bytes: bytes,
    activity_type: ActivityType,
    provider: str,
    default_base_url: str,
) -> dict[str, Any]:
    api_key = _require_api_key(provider)
    model = _require_model_id(provider)
    base_url = (settings.AI_BASE_URL or default_base_url).rstrip("/")
    data_uri = "data:image/jpeg;base64," + base64.b64encode(image_bytes).decode("ascii")

    payload = {
        "model": model,
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": _user_prompt(activity_type)},
                    {"type": "image_url", "image_url": {"url": data_uri}},
                ],
            },
        ],
    }

    response = await client.post(
        f"{base_url}/chat/completions",
        json=payload,
        headers={"Authorization": f"Bearer {api_key}"},
    )
    _raise_for_status(provider, response)

    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise AITransientError(f"{provider} returned an unexpected payload") from exc

    if not isinstance(content, str) or not content.strip():
        raise AITransientError(f"{provider} returned empty content")
    return _extract_json_object(content)


async def _call_stub(
    image_bytes: bytes,
    activity_type: ActivityType,
) -> dict[str, Any]:
    """Offline deterministic stand-in. Never presented as a real model result."""
    await asyncio.sleep(0)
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


async def _call_vision_provider(
    image_bytes: bytes,
    activity_type: ActivityType,
) -> dict[str, Any]:
    """FR-AI-08: provider-neutral adapter returning the FR-AI-02 shape."""
    provider = (settings.AI_PROVIDER or "").strip().lower()

    if provider in {"", "none", "disabled"}:
        raise AIProviderNotConfigured("AI_PROVIDER is not configured")
    if provider == "stub":
        return await _call_stub(image_bytes, activity_type)
    if not image_bytes:
        raise AIPermanentError("no image data available for pre-screening")

    timeout = httpx.Timeout(
        settings.AI_TIMEOUT_SECONDS,
        connect=min(10.0, settings.AI_TIMEOUT_SECONDS),
    )
    limits = httpx.Limits(max_connections=10, max_keepalive_connections=5)

    async with httpx.AsyncClient(timeout=timeout, limits=limits) as client:
        if provider == "gemini":
            return await _call_gemini(client, image_bytes, activity_type)
        if provider == "groq":
            return await _call_openai_compatible(
                client,
                image_bytes,
                activity_type,
                "Groq",
                "https://api.groq.com/openai/v1",
            )
        raise AIProviderNotConfigured(f"Unsupported AI_PROVIDER={provider!r}")


def _clamp_unit_float(value: Any, default: float) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return default
    if not 0.0 <= parsed <= 1.0:
        return default
    return parsed


def _ai_bands(db) -> dict[str, float]:
    stored = get_setting(db, "ai_bands", {"high_min": 0.750, "review_min": 0.400})
    if isinstance(stored, dict) and isinstance(stored.get("value"), dict):
        stored = stored["value"]
    if not isinstance(stored, dict):
        stored = {}

    high_min = _clamp_unit_float(stored.get("high_min"), 0.750)
    review_min = _clamp_unit_float(stored.get("review_min"), 0.400)
    if review_min > high_min:
        review_min, high_min = high_min, review_min
    return {"high_min": high_min, "review_min": review_min}


async def analyze_photo(log_id: int, photo_path: str) -> dict[str, Any]:
    """FR-AI-01..FR-AI-09: background pre-screening, advisory only."""
    db = SessionLocal()
    try:
        eco_log = db.scalars(select(EcoLog).where(EcoLog.log_id == log_id)).first()
        if eco_log is None:
            return {"status": "NOT_FOUND"}

        downscaled = _downscale_for_ai(photo_path)
        result: AIEvaluationSchema | None = None
        failure_reason = "not attempted"

        if not downscaled:
            failure_reason = "photo unavailable on disk"
        elif len(downscaled) > settings.AI_MAX_IMAGE_BYTES:
            failure_reason = "downscaled image exceeds AI_MAX_IMAGE_BYTES"
        else:
            for attempt in range(1, MAX_AI_ATTEMPTS + 1):
                try:
                    raw_response = await asyncio.wait_for(
                        _call_vision_provider(downscaled, eco_log.activity_type),
                        timeout=settings.AI_TIMEOUT_SECONDS + 5.0,
                    )
                    result = AIEvaluationSchema.model_validate(raw_response)
                    break
                except (AIProviderNotConfigured, AIPermanentError) as exc:
                    failure_reason = f"{type(exc).__name__}: {exc}"
                    logger.warning(
                        "[AI] log=%s not retryable: %s", log_id, failure_reason
                    )
                    break
                except (
                    AITransientError,
                    asyncio.TimeoutError,
                    ValidationError,
                    httpx.HTTPError,
                ) as exc:
                    failure_reason = f"{type(exc).__name__}: {exc}"
                    logger.warning(
                        "[AI] log=%s attempt %d/%d failed: %s",
                        log_id,
                        attempt,
                        MAX_AI_ATTEMPTS,
                        failure_reason,
                    )
                    if attempt < MAX_AI_ATTEMPTS:
                        await asyncio.sleep(
                            RETRY_BACKOFF_SECONDS * (2 ** (attempt - 1))
                        )
                except Exception:
                    # Background task: never let an unexpected bug crash the worker.
                    logger.exception("[AI] unexpected error on log=%s", log_id)
                    failure_reason = "unexpected error"
                    break

        now = datetime.now(timezone.utc)

        if result is not None:
            bands = _ai_bands(db)
            band = classify_ai_band(
                result.confidence,
                high_min=bands["high_min"],
                review_min=bands["review_min"],
            )
            provider = (settings.AI_PROVIDER or "").strip().lower()
            eco_log.ai_status = "COMPLETED"
            eco_log.ai_confidence = Decimal(f"{result.confidence:.3f}")
            eco_log.ai_labels = {
                "provider": provider,
                "labels": result.labels,
                "is_eco_related": result.is_eco_related,
                "is_consistent": result.is_consistent,
                "spam_indicators": result.spam_indicators,
                "band": band,
            }
            eco_log.ai_model = (settings.AI_MODEL_ID or provider).strip() or None
            eco_log.ai_evaluated_at = now
        else:
            # FR-AI-05: never block human review when AI is unavailable.
            eco_log.ai_status = "UNAVAILABLE"
            eco_log.ai_labels = {"error": failure_reason[:500]}
            eco_log.ai_evaluated_at = now

        # FR-AI-07: status / is_verified are never touched here.
        db.commit()
        return {
            "ai_status": eco_log.ai_status,
            "ai_confidence": (
                float(eco_log.ai_confidence) if eco_log.ai_confidence is not None else None
            ),
            "band": (eco_log.ai_labels or {}).get("band"),
        }
    finally:
        db.close()