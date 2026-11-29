import asyncio
import logging
from typing import Any

logger = logging.getLogger("uvicorn.info")


async def analyze_photo(image_path: str) -> dict[str, Any]:
    """
    Mock async AI service that simulates analyzing an uploaded eco-activity photo.
    Triggered via FastAPI BackgroundTasks after a log is created.
    """
    logger.info(f"[AI Service] Starting background analysis for: {image_path}")
    
    # Simulate non-blocking AI inference latency
    await asyncio.sleep(2)
    
    result: dict[str, Any] = {
        "is_eco_related": True,
        "confidence": 0.85,
        "labels": ["tree", "soil"],
    }
    
    logger.info(f"[AI Service] Completed analysis for {image_path}: {result}")
    return result